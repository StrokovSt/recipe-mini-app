import { useRef, useState } from "react";

import { MediaLightbox } from "@/shared/ui/MediaLightbox";

// Обложка или фото одного шага на весь экран. thumbs — блок с миниатюрами этих фото.
// Само окно (lightbox) ставит страница: в режиме чтения оно лежит внутри него, поверх статьи
export function useRecipeLightbox() {
    const [isOpen, setIsOpen] = useState(false);
    const [photos, setPhotos] = useState<string[]>([]);
    const [index, setIndex] = useState(0);
    const thumbsRef = useRef<HTMLElement | null>(null);

    const openLightbox = (images: string[], imageIndex: number, thumbs: HTMLElement | null) => {
        thumbsRef.current = thumbs;
        setPhotos(images);
        setIndex(imageIndex);
        setIsOpen(true);
    };

    const lightbox = (
        <MediaLightbox
            isOpen={isOpen}
            media={photos.map((url) => ({ url, type: "image" }))}
            index={index}
            thumbs={thumbsRef}
            onClose={() => setIsOpen(false)}
            onChange={setIndex}
        />
    );

    return { openLightbox, lightbox };
}
