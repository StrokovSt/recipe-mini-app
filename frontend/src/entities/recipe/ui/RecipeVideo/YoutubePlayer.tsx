import { Dialog, DialogBackdrop, DialogPanel } from "@headlessui/react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import ForwardIcon from "@/shared/assets/icons/icon-forward.svg?react";
import SpinnerIcon from "@/shared/assets/spinner.svg?react";
import { IconButton } from "@/shared/ui/Buttons";

import styles from "./YoutubePlayer.module.scss";

const LOAD_TIMEOUT = 12_000;

interface PlayerProps {
    id: string;
    shorts?: boolean;
    onClose: () => void;
}

// Окно всегда на странице: так оно плавно появляется и гаснет, как фото на весь экран.
// Сам плеер есть только в открытом окне и каждый раз начинает загрузку заново
export function YoutubePlayer({ isOpen, ...player }: PlayerProps & { isOpen: boolean }) {
    const { t } = useTranslation("recipe");

    return (
        <Dialog open={isOpen} onClose={player.onClose} aria-label={t("playVideo")} className={styles.root}>
            <DialogBackdrop transition className={styles.backdrop} />
            <DialogPanel transition className={styles.panel}>
                <Player key={player.id} {...player} />
            </DialogPanel>
        </Dialog>
    );
}

function Player({ id, shorts, onClose }: PlayerProps) {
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
<>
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
        </>
    );
}
