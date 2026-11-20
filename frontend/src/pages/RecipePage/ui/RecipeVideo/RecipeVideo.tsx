import clsx from "clsx";
import { m, type TargetAndTransition } from "motion/react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import PlayIcon from "@/shared/assets/icons/icon-play.svg?react";
import { TRANSITION_BASE } from "@/shared/config/animation";
import { useCloseOnBack } from "@/shared/lib/hooks";
import { IconButton } from "@/shared/ui/Buttons";

import styles from "./RecipeVideo.module.scss";

interface RecipeVideoProps {
    // Файл видео. Для ролика YouTube не нужен
    url?: string;
    // Ролик YouTube: открывается встроенный плеер YouTube, а не наш
    youtubeId?: string;
    // Заставка; без неё в превью первый кадр видео (у YouTube — его превью)
    poster?: string;
    className?: string;
}

// preview — превью в обложке, open — видео поверх всей страницы, closing — гаснет перед возвратом в превью
type Phase = "preview" | "open" | "closing";

const PHASE_ANIMATION: Record<Phase, TargetAndTransition> = {
    preview: { opacity: 1, scale: 1, transition: { duration: 0 } },
    open: { opacity: [0, 1], scale: [0.96, 1], transition: TRANSITION_BASE },
    closing: { opacity: 0, scale: 0.96, transition: TRANSITION_BASE },
};

// Превью видео с кнопкой ▶. По тапу это же видео плавно разворачивается поверх всей страницы
// и играет со звуком, сверху справа наш крестик. Закрывается крестиком и системной «Назад».
// Видео не пересоздаётся: play() вызывается прямо в обработчике тапа, иначе iOS не даст звук.
// Ролик YouTube так же разворачивается, но внутри плеер YouTube: он создаётся при открытии и убирается после закрытия,
// поэтому звук не играет в фоне. В России без VPN YouTube не открывается — остаётся ссылка на оригинал в плашке
export function RecipeVideo(props: RecipeVideoProps) {
    const { url, youtubeId, className } = props;
    const poster = props.poster ?? (youtubeId && `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`);
    const { t } = useTranslation(["recipe", "common"]);
    const videoRef = useRef<HTMLVideoElement>(null);
    const [phase, setPhase] = useState<Phase>("preview");
    const isOpen = phase !== "preview";

    const close = useCloseOnBack(phase === "open", () => setPhase("closing"));

    const open = () => {
        setPhase("open");
        void videoRef.current?.play().catch(() => undefined);
    };

    // Погасло — возвращаем в обложку уже на заставке, а не на случайном кадре
    const animationCompleteHandler = () => {
        if (phase !== "closing") return;

        setPhase("preview");
        const video = videoRef.current;
        if (!video) return;

        video.pause();
        if (poster) video.load();
        else video.currentTime = 0;
    };

    return (
        <div className={clsx(styles.player, className)}>
            {poster && <img src={poster} alt="" className={styles.poster} />}

            <m.div
                className={clsx(styles.screen, isOpen && styles.open)}
                // По нему страница узнаёт, что видео развёрнуто (RecipePage.module.scss)
                data-video-open={isOpen || undefined}
                animate={PHASE_ANIMATION[phase]}
                onAnimationComplete={animationCompleteHandler}
            >
                {youtubeId ? (
                    isOpen && (
                        <iframe
                            src={`https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&playsinline=1&rel=0`}
                            title={t("playVideo")}
                            className={styles.frame}
                            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                            allowFullScreen
                        />
                    )
                ) : (
                    // Без заставки грузятся только метаданные, #t=0.1 нужен iOS, иначе вместо первого кадра чёрный экран
                    <video
                        ref={videoRef}
                        src={poster ? url : `${url}#t=0.1`}
                        poster={poster}
                        className={styles.video}
                        preload={poster ? "none" : "metadata"}
                        controls={isOpen}
                        controlsList="nofullscreen"
                        playsInline
                        onClick={isOpen ? undefined : open}
                    />
                )}

                {isOpen && (
                    <IconButton
                        icon="close"
                        round
                        type="button"
                        className={styles.close}
                        aria-label={t("common:close")}
                        onClick={close}
                    />
                )}
            </m.div>

            {!isOpen && (
                <IconButton
                    round
                    type="button"
                    className={styles.play}
                    aria-label={t("playVideo")}
                    onClick={open}
                >
                    <PlayIcon />
                </IconButton>
            )}
        </div>
    );
}
