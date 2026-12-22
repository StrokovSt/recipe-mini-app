import i18next from "i18next";

import { ApiError } from "@/shared/api";
import { getErrorMessage } from "@/shared/lib/errors";
import { showToast } from "@/shared/ui/Toast";

import { finishLoading, startLoading } from "./loaderStore";

interface RunOptions {
    // Что именно не вышло, например «Не удалось удалить». Понятную причину от сервера показываем вместо него
    errorText?: string;
    // Подпись под котиком для долгих действий
    label?: string;
}

// Действие, подтверждённое в окне или шторке: их закрываем сразу, а ждём уже с котиком.
// action завершается, когда список обновлён, поэтому после котика виден готовый результат.
// Не вышло — уведомление. «Повторить» предлагаем, только если повтор может помочь
export async function runWithLoader(action: () => Promise<unknown>, options: RunOptions = {}): Promise<void> {
    const task = startLoading({ delay: 0, label: options.label });

    try {
        await action();
    }
    catch (error) {
        const isRejected = error instanceof ApiError && error.status < 500;

        showToast({
            text: getErrorMessage(isRejected ? error.code : undefined, options.errorText),
            action: isRejected ? undefined : {
                label: i18next.t("loadError.retry"),
                onClick: () => void runWithLoader(action, options),
            },
        });
    }
    finally {
        finishLoading(task);
    }
}
