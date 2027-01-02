import { type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query";
import i18next from "i18next";
import { useEffect, useRef } from "react";

import { type CreateImportDto, ErrorCode, type ParsedRecipe, type RecipeImport, type RecipeImportSummary } from "@recipe/common";

import { AppRoute } from "@/app/router";
import { buildRoute } from "@/app/router/routes";
import { DRAFT_KEYS, draftApi } from "@/entities/draft";
import { IMPORT_KEYS, IMPORT_WAIT_SECONDS, importApi } from "@/entities/import";
import { USER_KEYS } from "@/entities/user";
import { ApiError } from "@/shared/api";
import { fileToBase64 } from "@/shared/lib/file";
import { resizeImage } from "@/shared/lib/image";
import { showToast } from "@/shared/ui/Toast";

import type { ImportInput } from "./importInput";
import type { RecipeDraftState } from "./types";

// Что распознаём: ссылку, текст или фото
export type ImportSource = ImportInput | { file: File };

// Итог: черновик на сервере; рецепт, который по этой ссылке уже сохранили; распознанный рецепт, если черновик сохранить не вышло;
// или ничего — результат уже забрала другая вкладка или устройство, черновик есть в списке
export type ImportResult = { draftId: string } | { recipeId: string } | { parsed: ParsedRecipe } | { elsewhere: true };

const IMPORT_KEY = ["recipe-import"] as const;

// Фото для распознавания: длинная сторона до 2048 px, этого ИИ хватает
const RECOGNITION_SIZE = { maxSide: 2048, quality: 0.85 };

// Сколько раз подряд можно потерять связь, пока ждём результат (телефон уснул, сменилась сеть)
const MAX_NETWORK_ERRORS = 5;
const NETWORK_RETRY_MS = 3000;

// Импорты, которые ждёт эта вкладка. Фоновая проверка (syncFinishedImports) их не трогает, иначе черновика будет два
const activeImports = new Set<string>();
// Импорты, которые фоновая проверка уже забирает
const syncingImports = new Set<string>();

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const toImportDto = async (source: ImportSource): Promise<CreateImportDto> => {
    if (!("file" in source)) return source;

    const image = await resizeImage(source.file, RECOGNITION_SIZE);
    return { base64: await fileToBase64(image), mimeType: image.type };
};

// Ждём конца распознавания. Сервер сам держит запрос до 25 секунд, поэтому запросов немного
async function waitForImport(id: string): Promise<RecipeImport> {
    let networkErrors = 0;

    for (;;) {
        try {
            const current = await importApi.get(id, IMPORT_WAIT_SECONDS);
            if (current.status !== "pending") return current;
            networkErrors = 0;
        }
        catch (error) {
            if (error instanceof ApiError || ++networkErrors >= MAX_NETWORK_ERRORS) throw error;
            await sleep(NETWORK_RETRY_MS);
        }
    }
}

// Готовый импорт → черновик. Его собирает сервер, и только один раз: две вкладки, другое устройство
// или бот получат тот же черновик (claimed: false). Не вышло — открываем форму с распознанным рецептом
async function claimImport(item: RecipeImport): Promise<{ result: ImportResult; claimed: boolean }> {
    try {
        const { claimed, draftId } = await importApi.toDraft(item.id);
        return { result: draftId ? { draftId } : { elsewhere: true }, claimed };
    }
    catch {
        if (!item.result) throw new Error("Импорт без результата");
        // Закрываем импорт, иначе фоновая проверка соберёт из него второй черновик
        const { claimed } = await importApi.claim(item.id);
        return { result: claimed ? { parsed: item.result } : { elsewhere: true }, claimed };
    }
}

const refreshLists = (queryClient: QueryClient) => {
    // Вместе со списками меняется остаток распознаваний на месяц
    queryClient.invalidateQueries({ queryKey: USER_KEYS.me });
    queryClient.invalidateQueries({ queryKey: DRAFT_KEYS.lists() });
    queryClient.invalidateQueries({ queryKey: IMPORT_KEYS.lists() });
};

// Распознавание идёт на сервере: ставим импорт, ждём результат и сразу сохраняем его в черновик.
// Закрыли вкладку или перезагрузили страницу — импорт остаётся на сервере, его подхватит syncFinishedImports
async function importRecipe(source: ImportSource, queryClient: QueryClient, onCreated?: (id: string) => void): Promise<ImportResult> {
    // Рецепт по этой ссылке уже есть — распознавать незачем. Не удалось узнать — распознаём как обычно
    const known = "url" in source ? await draftApi.openLink(source.url).catch(() => null) : null;
    if (known) {
        refreshLists(queryClient);
        return known;
    }

    const created = await importApi.create(await toImportDto(source));
    activeImports.add(created.id);
    onCreated?.(created.id);
    queryClient.invalidateQueries({ queryKey: IMPORT_KEYS.lists() });

    try {
        const finished = await waitForImport(created.id);

        if (finished.status === "failed") {
            // Ошибку человек увидит здесь же, в списке на /add она уже не нужна.
            // Убираем её сами: пока список обновится с сервера, под полем мелькала бы вторая карточка с той же ошибкой
            await importApi.claim(finished.id).catch(() => {});
            await queryClient.cancelQueries({ queryKey: IMPORT_KEYS.lists() });
            queryClient.setQueryData<RecipeImportSummary[]>(IMPORT_KEYS.lists(), (items) => items?.filter(({ id }) => id !== finished.id));
            throw new ApiError(422, { code: finished.errorCode ?? ErrorCode.PARSE_FAILED, message: i18next.t("recipeForm:import.failed") });
        }

        return (await claimImport(finished)).result;
    }
    finally {
        activeImports.delete(created.id);
        refreshLists(queryClient);
    }
}

// Куда открыть результат: в черновик, в сохранённый рецепт, в форму с распознанным рецептом или в список черновиков
export const getImportRoute = (result: ImportResult): { to: string; state?: RecipeDraftState } => {
    if ("draftId" in result) return { to: buildRoute.draft(result.draftId), state: { isImported: true } };
    if ("recipeId" in result) return { to: buildRoute.recipe(result.recipeId) };
    if ("parsed" in result) return { to: AppRoute.CreateRecipe, state: { parsed: result.parsed } };
    return { to: AppRoute.Drafts };
};

const showDoneToast = (result: ImportResult) =>
    showToast({
        text: i18next.t("recipeForm:import.done"),
        action: { label: i18next.t("recipeForm:import.open"), ...getImportRoute(result) },
    });

// Распознавание не зависит от страницы: с неё можно уйти, рецепт всё равно ляжет в черновики.
// Пока страница открыта, результат открывает она сама (onSuccess в mutate), ушли — сообщаем уведомлением
export function useImportRecipe(onCreated?: (id: string) => void) {
    const queryClient = useQueryClient();
    const isPageOpenRef = useRef(true);

    // Effect: только так узнать, что страницу закрыли, пока рецепт распознаётся
    useEffect(() => {
        isPageOpenRef.current = true;
        return () => {
            isPageOpenRef.current = false;
        };
    }, []);

    return useMutation({
        mutationKey: IMPORT_KEY,
        mutationFn: (source: ImportSource) => importRecipe(source, queryClient, onCreated),
        onSuccess: (result) => {
            if (!isPageOpenRef.current) showDoneToast(result);
        },
        onError: () => {
            // Последнее распознавание могли потратить в боте или на другом устройстве
            queryClient.invalidateQueries({ queryKey: USER_KEYS.me });
            if (!isPageOpenRef.current) showToast({ text: i18next.t("recipeForm:import.failed") });
        },
    });
}

// Импорты, которые закончились без этой вкладки (её перезагрузили, начали на другом устройстве):
// готовые сразу становятся черновиками, с ошибкой остаются в списке на /add
export async function syncFinishedImports(items: { id: string; status: string }[], queryClient: QueryClient) {
    const ready = items.filter((item) => item.status === "done" && !activeImports.has(item.id) && !syncingImports.has(item.id));
    if (ready.length === 0) return;

    for (const item of ready) {
        syncingImports.add(item.id);
        try {
            const { result, claimed } = await claimImport(await importApi.get(item.id));
            if (claimed) showDoneToast(result);
        }
        catch {
            // Не вышло сейчас — попробуем при следующем обновлении списка
        }
        finally {
            syncingImports.delete(item.id);
        }
    }

    refreshLists(queryClient);
}
