import clsx from "clsx";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { getYoutubeId } from "@/entities/recipe";
import { YoutubePlayer } from "@/entities/recipe/ui/RecipeVideo/YoutubePlayer";
import PlayIcon from "@/shared/assets/icons/icon-play.svg?react";
import { useCloseOnBack } from "@/shared/lib/hooks";
import { getImageUrl } from "@/shared/lib/image";
import { MediaLightbox } from "@/shared/ui/MediaLightbox";

import styles from "./Media.module.scss";

interface Props {
    cover?: string | null;
    video?: string | null;
    compact?: boolean;
    shortcut?: boolean;
}

// Плеер поверх формы через портал, в том числе поверх окна прикрепления.
export function MediaPreview({ cover, video, compact, shortcut }: Props) {
    const { t } = useTranslation(["recipe", "recipeForm"]);
    const [open, setOpen] = useState(false);
    const youtubeId = getYoutubeId(video);
    const close = useCloseOnBack(open && !!youtubeId, () => setOpen(false));
    const poster = cover ? getImageUrl(cover, 800) : youtubeId && `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`;
    if (!video && !cover) return null;
    return (
        <>
            <button type="button" onClick={() => setOpen(true)}
                className={shortcut ? styles.shortcut : clsx(styles.poster, compact && styles.small)}
                aria-label={t(video ? "playVideo" : "openPhoto")}>
                {shortcut ? <><PlayIcon />{t("recipeForm:editor.video")}</> : (
                    <>
                        {poster ? <img src={poster} alt="" /> : <video src={video + "#t=0.1"} preload="metadata" muted playsInline />}
                        {video && <span><PlayIcon /></span>}
                        {youtubeId && !compact && <b>YouTube</b>}
                    </>
                )}
            </button>
            {youtubeId ? open && <YoutubePlayer id={youtubeId} shorts={video?.includes("/shorts/")} onClose={close} /> : (
                <MediaLightbox isOpen={open} media={[{ type: video ? "video" : "image", url: video || cover! }]}
                    index={0} onClose={() => setOpen(false)} onChange={() => undefined} />
            )}
        </>
    );
}
