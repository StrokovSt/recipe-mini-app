import { EASING_BASE } from "@/shared/config/animation";
import { getAnimations } from "@/shared/lib/animations";

// Столько же, сколько темнеет и светлеет фон (--transition-overlay)
const FLIGHT_MS = 320;
// Часть полёта у самой миниатюры, за которую фото проявляется или тает. Под ним такая же картинка, и подмены не видно
const FADE_PART = 0.2;

interface Frame {
    transform: string;
    clipPath: string;
}

const isOnScreen = ({ top, bottom, left, right, width }: DOMRect) =>
    width > 0 && bottom > 0 && right > 0 && top < window.innerHeight && left < window.innerWidth;

// Положение, в котором большое фото ложится ровно на миниатюру: тот же центр, а лишнее по краям обрезано, как у неё
const getThumbFrame = (photo: HTMLElement, thumb: HTMLElement | null | undefined): Frame | null => {
    if (!thumb?.isConnected || !photo.parentElement) return null;

    // Место фото в покое: по центру своего листа. Само оно сейчас может быть сдвинуто пальцем или ещё лететь
    const { offsetWidth: width, offsetHeight: height } = photo;
    const slide = photo.parentElement.getBoundingClientRect();
    const to = thumb.getBoundingClientRect();
    if (!isOnScreen(to) || width === 0) return null;

    const scale = Math.max(to.width / width, to.height / height);
    const x = to.left + to.width / 2 - (slide.left + slide.width / 2);
    const y = to.top + to.height / 2 - (slide.top + slide.height / 2);
    const cropX = (width - to.width / scale) / 2;
    const cropY = (height - to.height / scale) / 2;
    // Скругление обычно не у самой картинки, а у кнопки вокруг неё
    const radius = Math.max(...[thumb, thumb.parentElement ?? thumb].map(node => parseFloat(getComputedStyle(node).borderTopLeftRadius) || 0));

    return {
        transform: `translate(${x}px, ${y}px) scale(${scale})`,
        clipPath: `inset(${cropY}px ${cropX}px round ${radius / scale}px)`,
    };
};

// Фото вырастает из миниатюры (open) или возвращается в неё (close). Миниатюры нет или она за краем экрана —
// фото просто проявляется и гаснет
export const flyPhoto = (photo: HTMLElement, thumb: HTMLElement | null | undefined, direction: "open" | "close") => {
    if (!getAnimations()) return;

    const isClosing = direction === "close";
    const thumbFrame = getThumbFrame(photo, thumb);
    const small = thumbFrame ?? { transform: "scale(0.95)" };
    // Закрывают фото, которое утянули пальцем или которое ещё летит: дальше оно едет с этого же места
    const { transform, clipPath, borderTopLeftRadius } = getComputedStyle(photo);
    const full = `inset(0px round ${borderTopLeftRadius})`;
    const large = {
        transform: isClosing ? transform : "none",
        ...(thumbFrame && { clipPath: isClosing && clipPath !== "none" ? clipPath : full }),
    };
    photo.getAnimations().forEach(animation => { animation.cancel(); });

    const options: KeyframeAnimationOptions = { duration: FLIGHT_MS, fill: "both" };
    const flight = photo.animate(isClosing ? [large, small] : [small, large], { ...options, easing: EASING_BASE });
    const fade = photo.animate(
        [{ opacity: 0 }, { opacity: 1, offset: thumbFrame ? FADE_PART : 1 }, { opacity: 1 }],
        { ...options, direction: isClosing ? "reverse" : "normal" },
    );
    if (isClosing) return;

    // Открылось: дальше фото тянут пальцем, и законченная анимация мешала бы
    flight.onfinish = () => {
        flight.cancel();
        fade.cancel();
    };
};
