import { useQueryClient } from "@tanstack/react-query";
import i18next from "i18next";
import { useEffect, useRef, useState } from "react";
import type { UseFormReturn } from "react-hook-form";

import { RECIPE_LIMITS } from "@recipe/common";

import { AppRoute } from "@/app/router";
import { buildRoute } from "@/app/router/routes";
import { clearPendingSave, DRAFT_KEYS, draftApi, setPendingSave } from "@/entities/draft";
import { ApiError } from "@/shared/api";
import { createId } from "@/shared/lib/id";
import { showToast } from "@/shared/ui/Toast";

import type { RecipeFormValues } from "./schema";
import type { RecipeDraftData, RecipeFormDraft, RecipeFormSource } from "./types";

// Сохраняем через секунду после последней правки
const AUTOSAVE_DELAY = 1000;
// Не вышло — пробуем снова сами, каждый раз ждём вдвое дольше
const RETRY_DELAY = 3000;
const MAX_RETRY_DELAY = 60_000;

export type DraftStatus = "idle" | "saving" | "saved" | "error";

interface DraftAutosaveOptions {
    form: UseFormReturn<RecipeFormValues>;
    // Без черновика (редактирование готового рецепта) автосохранение выключено
    draft?: RecipeFormDraft;
    source?: RecipeFormSource;
}

// Повтор поможет, если нет связи или сервер временно не отвечает. Неверные данные он отклонит снова
const isTemporary = (error: unknown) =>
    !(error instanceof ApiError) || error.status >= 500 || error.status === 408 || error.status === 429;

// Адрес пустой формы → адрес её черновика: после перезагрузки откроется он, а не новая пустая форма.
// Меняем только параметр и мимо роутера. С другим путём роутер принял бы «Назад» из шторки за уход со страницы
const showDraftUrl = (id: string) => {
    if (window.location.pathname === AppRoute.CreateRecipe) window.history.replaceState(window.history.state, "", buildRoute.ownDraft(id));
};

// Автосохранение формы в черновик. Первое изменение создаёт черновик, дальше он обновляется.
// Запросы идут строго по очереди. id черновика придумываем сами: если ответ потерялся,
// повтор обновит тот же черновик, а не создаст второй
export function useDraftAutosave({ form, draft, source }: DraftAutosaveOptions) {
    const queryClient = useQueryClient();
    const [status, setStatus] = useState<DraftStatus>(draft?.id ? "saved" : "idle");

    const [initialId] = useState(() => draft?.id ?? createId());
    const draftIdRef = useRef(initialId);
    // Есть ли черновик на сервере. sent — запрос на создание ушёл, но ответа могло и не быть
    const serverStateRef = useRef<"none" | "sent" | "created">(draft?.id ? "created" : "none");
    const queueRef = useRef<Promise<void>>(Promise.resolve());
    const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
    const retryDelayRef = useRef(RETRY_DELAY);
    const hasChangesRef = useRef(false);
    const isPausedRef = useRef(false);
    const isFailedRef = useRef(false);
    const isOpenRef = useRef(true);

    const send = async (title: string, data: RecipeDraftData) => {
        if (!draft) return;

        if (serverStateRef.current === "created") {
            try {
                await draftApi.update(draftIdRef.current, { title, data });
                return;
            }
            catch (error) {
                // Черновик удалили на другом устройстве, а здесь его ещё правят: создаём заново
                if (!(error instanceof ApiError && error.status === 404)) throw error;
            }
        }

        serverStateRef.current = "sent";
        const { id } = await draftApi.create({ id: draftIdRef.current, title, origin: draft.origin, source: source?.source, data });
        draftIdRef.current = id;
        serverStateRef.current = "created";
        if (isOpenRef.current) showDraftUrl(id);
    };

    const saveNow = async () => {
        if (!draft || isPausedRef.current || !hasChangesRef.current) return;
        hasChangesRef.current = false;

        const values = form.getValues();
        const data: RecipeDraftData = { values, sourceUrl: source?.sourceUrl ?? "", sourceImage: source?.sourceImage };
        // Слишком длинное название сервер не примет. Полностью оно остаётся в данных формы, ошибку покажет сохранение
        const title = values.title.trim().slice(0, RECIPE_LIMITS.title);

        setStatus("saving");

        try {
            await send(title, data);

            isFailedRef.current = false;
            retryDelayRef.current = RETRY_DELAY;
            clearPendingSave(draftIdRef.current);
            setStatus(hasChangesRef.current ? "saving" : "saved");
            queryClient.invalidateQueries({ queryKey: DRAFT_KEYS.lists() });
        }
        catch (error) {
            // Правки не сохранены: их заберёт следующая попытка
            hasChangesRef.current = true;
            setStatus("error");

            // Форму уже закрыли, статус в ней не виден
            if (!isOpenRef.current && !isFailedRef.current) showToast({ text: i18next.t("recipeForm:draftStatus.error") });
            isFailedRef.current = true;

            if (isTemporary(error)) {
                clearTimeout(timerRef.current);
                timerRef.current = setTimeout(save, retryDelayRef.current);
                retryDelayRef.current = Math.min(retryDelayRef.current * 2, MAX_RETRY_DELAY);
            }
            else clearPendingSave(draftIdRef.current);
        }
    };

    const save = () => {
        clearTimeout(timerRef.current);
        queueRef.current = queueRef.current.then(saveNow);
        return queueRef.current;
    };

    // Подписка один раз: форма и черновик для страницы не меняются.
    // При уходе со страницы и сворачивании приложения досохраняем последние правки
    useEffect(() => {
        if (!draft) return;
        isOpenRef.current = true;

        const subscription = form.watch(() => {
            hasChangesRef.current = true;
            clearTimeout(timerRef.current);
            timerRef.current = setTimeout(save, AUTOSAVE_DELAY);
        });

        const handleVisibilityChange = () => {
            if (document.visibilityState === "hidden") save();
        };

        // Последняя попытка не удалась: с закрытием вкладки правки пропали бы, браузер переспросит
        const handleBeforeUnload = (event: BeforeUnloadEvent) => {
            if (isFailedRef.current && hasChangesRef.current && !isPausedRef.current) event.preventDefault();
        };

        // «Назад» внутри формы ведёт на запись, сделанную до создания черновика: в её адресе черновика ещё нет
        const handlePopState = () => {
            if (serverStateRef.current === "created") showDraftUrl(draftIdRef.current);
        };

        document.addEventListener("visibilitychange", handleVisibilityChange);
        window.addEventListener("popstate", handlePopState);
        window.addEventListener("online", save);
        window.addEventListener("beforeunload", handleBeforeUnload);

        return () => {
            isOpenRef.current = false;
            subscription.unsubscribe();
            document.removeEventListener("visibilitychange", handleVisibilityChange);
            window.removeEventListener("popstate", handlePopState);
            window.removeEventListener("online", save);
            window.removeEventListener("beforeunload", handleBeforeUnload);

            if (isPausedRef.current) return;

            // Начали новый рецепт и всё отменили: пустой черновик в списке не нужен
            if (!draft.id && draft.origin === "manual" && serverStateRef.current !== "none" && !form.formState.isDirty) {
                void discard();
                return;
            }

            // Черновик могут открыть снова раньше, чем он досохранится: тогда он сначала дождётся этой записи
            const id = draftIdRef.current;
            const flush = () => save().then(() => !hasChangesRef.current);
            setPendingSave(id, flush);
            void flush().then((isSaved) => isSaved && clearPendingSave(id));
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Перед сохранением рецепта: дожидаемся очереди и отдаём id черновика. Бэкенд удалит черновик, а рецепту даст его id
    const pause = async () => {
        clearTimeout(timerRef.current);
        isPausedRef.current = true;
        await queueRef.current;
        clearTimeout(timerRef.current);
        return draft && draftIdRef.current;
    };

    // «Удалить черновик» при уходе: больше не сохраняем и удаляем то, что успело сохраниться
    const discard = async () => {
        const draftId = await pause();
        if (!draftId || serverStateRef.current === "none") return;

        try {
            await draftApi.delete(draftId);
            queryClient.invalidateQueries({ queryKey: DRAFT_KEYS.lists() });
        }
        catch {
            // Не удалился — останется в списке черновиков, удалить можно там
        }
    };

    // Рецепт не сохранился: снова сохраняем правки в черновик
    const resume = () => {
        isPausedRef.current = false;
        void save();
    };

    return { status, pause, resume, discard };
}
