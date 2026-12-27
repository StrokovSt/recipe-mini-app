import { zodResolver } from "@hookform/resolvers/zod";
import { useIsMutating, useQueryClient } from "@tanstack/react-query";
import clsx from "clsx";
import { type BaseSyntheticEvent, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { type FieldErrors, FormProvider, type Resolver, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { useBlocker, useNavigate } from "react-router-dom";

import { AppRoute } from "@/app/router";
import { buildRoute } from "@/app/router/routes";
import { DRAFT_KEYS } from "@/entities/draft";
import { useCreateRecipe } from "@/entities/recipe";
import { ApiError } from "@/shared/api";
import ResetIcon from "@/shared/assets/icons/icon-reset.svg?react";
import { getAnimations } from "@/shared/lib/animations";
import { getErrorMessage } from "@/shared/lib/errors";
import { useGoBack } from "@/shared/lib/hooks";
import { useLayoutMode } from "@/shared/lib/layout";
import { IconButton } from "@/shared/ui/Buttons";
import { runWithLoader, useLoader } from "@/shared/ui/GlobalLoader";
import { Modal } from "@/shared/ui/Modal";
import { PageFooter } from "@/shared/ui/PageFooter";
import { PageHeader } from "@/shared/ui/PageHeader";
import { PageTitle } from "@/shared/ui/PageTitle";
import { useIsPageCovered } from "@/shared/ui/PageWrapper";
import { showToast } from "@/shared/ui/Toast";

import { toMedia } from "../model/cover";
import { flushPending, type PendingInput, PendingInputContext } from "../model/pendingInput";
import { dropEmptyRows, EMPTY_FORM_VALUES, isEmptyIngredient, type RecipeFormValues, recipeSchema } from "../model/schema";
import type { RecipeFormProps } from "../model/types";
import { useDraftAutosave } from "../model/useDraftAutosave";
import { useEditorScreen } from "../model/useEditorScreen";
import { useUndoToast } from "../model/useUndoToast";
import LeaveSheet, { type LeaveAction } from "./LeaveSheet/LeaveSheet";
import { RecipeEditor } from "./RecipeEditor";
import { SaveBar } from "./SaveBar/SaveBar";
import { SectionTabs } from "./SectionTabs/SectionTabs";

import styles from "./RecipeForm.module.scss";

const RecipeForm = (props: RecipeFormProps) => {
    const { t } = useTranslation(["recipeForm", "common"]);
    const {
        title,
        subtitle,
        defaultValues,
        submitLabel = t("common:save"),
        onSubmit: onSubmitProp,
        isPending: isPendingProp,
        source,
        draft,
    } = props;
    const mode = useLayoutMode();
    const phone = mode === "phone";
    const isDesktop = mode === "desktop" || mode === "wide";
    const navigate = useNavigate();
    const goBack = useGoBack(AppRoute.Home);
    const [initial] = useState(() => {
        const values = { ...EMPTY_FORM_VALUES, ...defaultValues };
        const groups = values.ingredients.length ? values.ingredients : EMPTY_FORM_VALUES.ingredients;
        return {
            ...values,
            // Новые ингредиенты вводят в отдельное поле, пустые строки старых черновиков не нужны
            ingredients: groups.map(group => ({ ...group, items: group.items.filter(item => !isEmptyIngredient(item)) })),
        };
    });
    const methods = useForm<RecipeFormValues>({
        resolver: zodResolver(recipeSchema) as Resolver<RecipeFormValues>,
        // Фокус сразу открыл бы клавиатуру и сбил прокрутку, к ошибке ведём сами
        shouldFocusError: false,
        defaultValues: initial,
    });

    const { handleSubmit, formState: { submitCount, isDirty } } = methods;
    const formId = useId();
    const [pending] = useState<PendingInput>(() => new Set());
    const formRef = useRef<HTMLFormElement>(null);
    const { section, view, open: openScreen, canGoBack, back: closeScreen, leave: leaveEditor } = useEditorScreen();
    const open: typeof openScreen = (screen, isInstant) => {
        flushPending(pending);
        openScreen(screen, isInstant);
    };
    const heading = view === "edit" ? title : t(`editor.${view}`);
    const back = canGoBack ? closeScreen : goBack;
    const uploads = useIsMutating({ mutationKey: ["recipe", "uploadMedia"] });
    useLayoutEffect(() => {
        formRef.current?.closest("main")?.scrollTo({ top: 0 });
    }, [view, section]);

    // Не сохранилось из-за ошибок: прокручиваем к самой верхней, как по якорю
    useEffect(() => {
        if (submitCount === 0) return;

        const invalid = formRef.current?.querySelector('[aria-invalid="true"], [role="alert"]');
        invalid?.scrollIntoView({ behavior: getAnimations() ? "smooth" : "auto", block: "center" });
    }, [submitCount]);

    const queryClient = useQueryClient();
    const autosave = useDraftAutosave({ form: methods, draft, source });

    // На телефоне состояние черновика видно в шапке под названием. Пока ничего не меняли, там подпись страницы
    const status = phone && (isDirty || autosave.status === "error") && autosave.status !== "idle" ? autosave.status : null;

    const { mutate: createRecipe, isPending: isSaving } = useCreateRecipe();
    const isPending = isPendingProp ?? isSaving;
    // «Отменить изменения»: форма как при открытии страницы. Передумали — правки возвращаются из уведомления
    const showUndo = useUndoToast();
    const reset = () => {
        flushPending(pending);
        const values = structuredClone(methods.getValues());
        methods.reset();
        showUndo(t("editor.resetDone"), () => methods.reset(values, { keepDefaultValues: true }));
    };
    // Пока грузится фото, отменять рано: оно придёт уже после отмены
    const canReset = isDirty && !uploads && !isPending;

    // Пока рецепт сохраняется — котик
    useLoader(isPending);
    // На телефоне и планшете шапка и кнопки формы лежат вне страницы, поэтому прячутся под котика отдельно
    const isCovered = useIsPageCovered();
    // Рецепт не сохранился (лимит рецептов, нет сети): объясняем в окне. Текст отдельно от isOpen,
    // чтобы он не сменился, пока окно закрывается
    const [saveError, setSaveError] = useState({ isOpen: false, message: "" });
    const showSaveError = (error: unknown) =>
        setSaveError({ isOpen: true, message: getErrorMessage(error instanceof ApiError ? error.code : undefined) });

    // Уход с изменённой формы (или из только что импортированного черновика) спрашиваем в шторке.
    // Не спрашиваем, когда рецепт сохраняется или пользователь уже выбрал действие в шторке
    const isLeavingRef = useRef(false);
    // Черновик удаляется: шторку уже закрыли, ждём с котиком
    const [isDiscarding, setIsDiscarding] = useState(false);
    // Рецепт сохранён, уходим совсем. Отдельно от isLeavingRef: он сбросится вместе с isPending раньше,
    // чем история вернётся на нужную запись
    const isSavedRef = useRef(false);
    const blocker = useBlocker(({ currentLocation, nextLocation }) =>
        (isDirty || pending.size > 0 || !!draft?.isImported) && !isLeavingRef.current && !isSavedRef.current && currentLocation.pathname !== nextLocation.pathname
    );

    // Сохранение не удалось: снова спрашиваем при уходе
    useEffect(() => {
        if (!isPending) isLeavingRef.current = false;
    }, [isPending]);

    const leave = () => {
        isLeavingRef.current = true;
        blocker.proceed?.();
    };

    const stay = () => blocker.reset?.();

    const finish = (go: () => void) => {
        isSavedRef.current = true;
        leaveEditor(go);
    };

    const leaveActions: LeaveAction[] = draft
        ? [
            {
                label: t("leave.draft.keep"),
                variant: "primary",
                onClick: () => {
                    flushPending(pending);
                    leave();
                },
            },
            {
                label: t("leave.draft.delete"),
                variant: "danger",
                onClick: () => {
                    isLeavingRef.current = true;
                    setIsDiscarding(true);
                    void runWithLoader(async () => {
                        await autosave.discard();
                        leave();
                    });
                },
            },
            { label: t("leave.draft.continue"), onClick: stay },
        ]
        : [
            {
                label: t("leave.edit.save"),
                variant: "primary",
                onClick: () => {
                    stay();
                    submit();
                },
            },
            { label: t("leave.edit.discard"), variant: "danger", onClick: leave },
            { label: t("common:cancel"), onClick: stay },
        ];

    const handleSave = async (formValues: RecipeFormValues) => {
        if (uploads || isPending || isLeavingRef.current) return;
        const values = dropEmptyRows(formValues);
        isLeavingRef.current = true;

        if (onSubmitProp) {
            onSubmitProp(values, { leave: finish, onError: showSaveError });
            return;
        }

        const draftId = await autosave.pause();

        createRecipe(
            {
                title: values.title,
                description: values.description?.trim() || null,
                categoryId: values.categoryId,
                ingredients: values.ingredients,
                steps: values.steps,
                prepTime: values.prepTime ?? null,
                cookTime: values.cookTime ?? null,
                servings: values.servings ?? null,
                calories: values.calories ?? null,
                protein: values.protein ?? null,
                fat: values.fat ?? null,
                carbs: values.carbs ?? null,
                tags: values.tagIds,
                source: source?.source ?? "other",
                sourceUrl: source?.sourceUrl ?? "",
                hideSourceVideo: values.hideSourceVideo,
                media: toMedia(values.cover, values.video),
                draftId,
            },
            {
                onSuccess: (recipe) => {
                    if (draftId) queryClient.invalidateQueries({ queryKey: DRAFT_KEYS.lists() });
                    // На главную, а не в рецепт: его страница похожа на форму, и казалось бы, что ничего не произошло.
                    // Вместо формы в истории: её черновика уже нет
                    finish(() => {
                        navigate(AppRoute.Home, { replace: true });
                        showToast({
                            text: t("added", { title: recipe.title }),
                            action: { label: t("import.open"), to: buildRoute.recipe(recipe.id) },
                        });
                    });
                },
                onError: (error) => {
                    isLeavingRef.current = false;
                    autosave.resume();
                    showSaveError(error);
                },
            }
        );
    };

    const handleInvalid = (errors: FieldErrors<RecipeFormValues>) => {
        const inMain = Object.keys(errors).some(name => name !== "ingredients" && name !== "steps");
        const failed = inMain ? "main" : errors.ingredients ? "ingredients" : "steps";
        // Очень широкий экран: «Основное» и так на виду, вкладку рядом не переключаем
        open({ view: "edit", section: inMain && mode === "wide" ? section : failed }, true);
    };

    const save = handleSubmit(handleSave, handleInvalid);
    const submit = (event?: BaseSyntheticEvent) => {
        flushPending(pending);
        return save(event);
    };

    const saveBar = (
        <SaveBar
            formId={formId}
            status={autosave.status}
            pending={isPending || uploads > 0}
            submitLabel={submitLabel}
            floating={phone}
            canReset={canReset}
            onReset={!phone && view === "edit" ? reset : undefined}
            onPreview={mode !== "tablet" && view === "edit" ? () => open({ section, view: "preview" }) : undefined}
            onEdit={isDesktop && canGoBack ? () => open({ section, view: "edit" }) : undefined}
        />
    );

    return (
        <FormProvider {...methods}>
            {isDesktop ? (
                <PageTitle title={heading}>{saveBar}</PageTitle>
            ) : (
                <PageHeader className={styles.header} actions={mode === "tablet" && saveBar} isHidden={isCovered}>
                    <div className={styles.heading}>
                        <h1 className={styles.title}>{heading}</h1>
                        {(status || subtitle) && (
                            <p role="status" className={clsx(styles.subtitle, status === "error" && styles.error)}>
                                {status ? t(`draftStatus.${status}`) : subtitle}
                            </p>
                        )}
                    </div>
                    {phone && view === "edit" && (
                        <IconButton
                            round
                            className={styles.reset}
                            type="button"
                            aria-label={t("editor.reset")}
                            disabled={!canReset}
                            onClick={reset}
                        >
                            <ResetIcon />
                        </IconButton>
                    )}
                    <IconButton
                        icon="back"
                        round
                        className={styles.back}
                        type="button"
                        aria-label={t("common:back")}
                        onClick={back}
                    />
                    {phone && view === "edit" && <SectionTabs active={section} onSelect={id => open({ section: id, view: "edit" })} />}
                </PageHeader>
            )}
            {phone && <PageFooter isHidden={isCovered}>{saveBar}</PageFooter>}

            <form id={formId} ref={formRef} className={styles.form} noValidate onSubmit={uploads ? event => event.preventDefault() : submit}>
                <PendingInputContext value={pending}>
                    <RecipeEditor
                        isNew={!!props.draft}
                        mode={mode}
                        section={section}
                        view={view}
                        open={open}
                        onBack={closeScreen}
                        sourceUrl={source?.sourceUrl}
                        sourceImage={props.sourceImage ?? source?.sourceImage}
                    />
                </PendingInputContext>
            </form>

            <LeaveSheet
                isOpen={blocker.state === "blocked" && !isDiscarding}
                onClose={stay}
                title={draft ? t("leave.draft.title") : t("leave.edit.title")}
                text={draft ? t("leave.draft.text") : t("leave.edit.text")}
                actions={leaveActions}
            />

            <Modal
                isOpen={saveError.isOpen}
                onClose={() => setSaveError((prev) => ({ ...prev, isOpen: false }))}
                title={t("saveError")}
            >
                <p>{saveError.message}</p>
            </Modal>
        </FormProvider>
    );
};

export default RecipeForm;
