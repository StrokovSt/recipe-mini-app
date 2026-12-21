import { Dialog, DialogPanel } from "@headlessui/react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import ForwardIcon from "@/shared/assets/icons/icon-forward.svg?react";
import SpinnerIcon from "@/shared/assets/spinner.svg?react";
import { IconButton } from "@/shared/ui/Buttons";

import styles from "./YoutubePlayer.module.scss";

const LOAD_TIMEOUT = 12_000;

export function YoutubePlayer({ id, shorts, onClose }: { id: string; shorts?: boolean; onClose: () => void }) {
    const { t } = useTranslation(["recipe", "common"]);
    const [attempt, setAttempt] = useState(0);
    const [state, setState] = useState<"loading" | "loaded" | "timeout">("loading");

    useEffect(() => {
        if (state !== "loading") return;
        const timer = window.setTimeout(() => setState("timeout"), LOAD_TIMEOUT);
        return () => window.clearTimeout(timer);
    }, [attempt, state]);

    const retry = () => {
        setState("loading");
        setAttempt(previous => previous + 1);
    };

    // load относится к документу iframe, а не к самому видео. Даже после него оставляем
    // доступ к оригиналу и повторной загрузке на случай блокировки или запрета встраивания.
    return (
        <Dialog open onClose={onClose} aria-label={t("playVideo")} className={styles.dialog}>
            <DialogPanel className={styles.panel}>
                <div className={styles.tools}>
                    <a href={`https://www.youtube.com/watch?v=${id}`} target="_blank" rel="noopener noreferrer"
                        aria-label={`${t("source")}: YouTube`}>
                        YouTube <ForwardIcon aria-hidden />
                    </a>
                    <button type="button" onClick={retry}>{t("common:loadError.retry")}</button>
                    <IconButton round icon="close" type="button" aria-label={t("common:close")} onClick={onClose} />
                </div>
                {state === "timeout" ? (
                    <p className={styles.status} role="alert">{t("common:loadError.title")} · YouTube</p>
                ) : (
                    <div className={styles.stage} data-shorts={shorts}>
                        {state === "loading" && (
                            <p className={styles.status} role="status">
                                <SpinnerIcon aria-hidden /> {t("common:loading")}
                            </p>
                        )}
                        <iframe
                            key={attempt}
                            src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0&origin=${encodeURIComponent(window.location.origin)}`}
                            title={t("playVideo")}
                            referrerPolicy="strict-origin-when-cross-origin"
                            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                            allowFullScreen
                            onLoad={() => setState("loaded")}
                            onError={() => setState("timeout")}
                        />
                    </div>
                )}
            </DialogPanel>
        </Dialog>
    );
}
