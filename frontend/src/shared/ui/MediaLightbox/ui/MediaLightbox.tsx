import { Dialog, DialogBackdrop, DialogPanel } from "@headlessui/react";
import { type RefObject, useRef } from "react";

import { useCloseOnBack } from "@/shared/lib/hooks";

import { Gallery, type MediaItem } from "./Gallery";

import styles from "./MediaLightbox.module.scss";

interface MediaLightboxProps {
    isOpen: boolean;
    media: MediaItem[];
    index: number;
    // Блок с миниатюрами: его картинки идут в том же порядке, что media. Фото вырастает из своей и возвращается в неё
    thumbs?: RefObject<HTMLElement | null>;
    onClose: () => void;
    onChange: (index: number) => void;
}

// Фото или видео на весь экран. Листается пальцем вбок, стрелками и точками. Закрывается смахиванием вверх или вниз,
// крестиком, по Esc, по клику мимо картинки и системной кнопкой «Назад» на телефоне
const MediaLightbox = (props: MediaLightboxProps) => {
    const { isOpen, media, index, thumbs, onClose, onChange } = props;
    const close = useCloseOnBack(isOpen, onClose);
    const backdropRef = useRef<HTMLDivElement>(null);

    return (
        <Dialog open={isOpen} onClose={close} className={styles.root}>
            <DialogBackdrop ref={backdropRef} transition className={styles.backdrop} />
            <DialogPanel className={styles.panel}>
                <Gallery
                    isOpen={isOpen}
                    media={media}
                    index={index}
                    thumbs={thumbs}
                    backdropRef={backdropRef}
                    onClose={close}
                    onChange={onChange}
                />
            </DialogPanel>
        </Dialog>
    );
};

export default MediaLightbox;
