import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { IMPORT_LIMITS } from "@recipe/common";

import { holdDraft } from "@/entities/draft";
import { ApiError } from "@/shared/api";
import { getErrorMessage } from "@/shared/lib/errors";
import { sayGoodbye } from "@/shared/ui/Cat";
import { useLoader } from "@/shared/ui/GlobalLoader";

import { getImportRoute, type ImportSource, useImportRecipe } from "./useImportRecipe";

// Обе точки входа открывают один и тот же черновик. С главной можно вернуться к списку.
export function useImportDraft({ inline = false } = {}) {
    const { t } = useTranslation(["recipeForm", "common"]);
    const navigate = useNavigate();
    const [inputError, setInputError] = useState("");
    const [opening, setOpening] = useState(false);
    const [importId, setImportId] = useState<string>();
    const { mutate, isPending, error, reset } = useImportRecipe(setImportId);
    const isParsing = isPending || opening;
    useLoader(isParsing && !inline, { label: t("import.loading"), delay: 0, handOff: true });

    const queryClient = useQueryClient();
    const [isLeaving, setIsLeaving] = useState(false);
    const isOpenRef = useRef(true);
    useEffect(() => {
        isOpenRef.current = true;
        return () => {
            isOpenRef.current = false;
        };
    }, []);

    const resetErrors = () => {
        setInputError("");
        reset();
    };

    const startImport = (source: ImportSource) => {
        if (isParsing) return;
        resetErrors();
        if ("url" in source && !/^https?:\/\/\S+\.\S+$/i.test(source.url)) {
            setInputError(t("common:imageInput.invalidUrl"));
            return;
        }
        if ("text" in source && source.text.length < IMPORT_LIMITS.textMin) {
            setInputError(t("import.tooShort"));
            return;
        }
        if ("text" in source && source.text.length > IMPORT_LIMITS.textMax) {
            setInputError(t("validation.tooLong", { max: IMPORT_LIMITS.textMax }));
            return;
        }

        setImportId(undefined);
        mutate(source, {
            async onSuccess(result) {
                const { to, state } = getImportRoute(result);
                setOpening(true);
                // Котик захлопывает книжку на своём месте, и от хлопка сразу открывается готовый черновик
                if (inline) {
                    if ("draftId" in result) await holdDraft(queryClient, result.draftId);
                    setIsLeaving(true);
                    await sayGoodbye();
                    if (!isOpenRef.current) return;
                }
                navigate(to, { state: "file" in source && state ? { ...state, sourceImage: source.file } : state });
            },
        });
    };

    const errorMessage = error
        ? getErrorMessage(error instanceof ApiError ? error.code : undefined, error.message)
        : null;

    return { startImport, isParsing, isLeaving, inputError, errorMessage, resetErrors, activeId: isParsing ? importId : undefined };
}
