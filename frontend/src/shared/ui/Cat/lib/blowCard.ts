import type { Dust } from "../engine";
import { drawCard } from "./drawCard";

export interface CardRect {
    x: number;
    y: number;
    width: number;
    height: number;
}

interface Spot {
    x: number;
    y: number;
    size: number;
}

// Поле котика в единицах модели и точка на нём, где он захлопывает книжку: оттуда же ветер уносит и его самого
const FIELD = 960;
const CLAP: [x: number, y: number] = [438, 500];
// Запас вокруг открытки: под тень и под полёт частиц, их несёт вправо и вверх
const SHADOW = 28;
const ROOM = { top: 180, right: 320, bottom: 60, left: 60 };
// Больше точек холста слабому устройству не потянуть
const MAX_PIXELS = 2_000_000;

let loaded = "";

// Перерисовывает открытку на холст с частицами. Заранее, пока котик закрывает книжку: к хлопку всё готово.
// card, field — где на экране бумага и поле котика, layer — слой, куда холст встанет. false — не вышло, пусть открытка просто гаснет
export function prepareCard({ canvas, load }: Dust, paper: HTMLElement, card: CardRect, field: Spot, layer: HTMLElement) {
    const key = [card.x, card.y, card.width, card.height, field.size].map(Math.round).join();
    if (key === loaded) return true;

    const left = Math.max(0, Math.floor(card.x - ROOM.left));
    const top = Math.max(0, Math.floor(card.y - ROOM.top));
    const width = Math.min(innerWidth, Math.ceil(card.x + card.width + ROOM.right)) - left;
    const height = Math.min(innerHeight, Math.ceil(card.y + card.height + ROOM.bottom)) - top;
    const density = Math.min(devicePixelRatio, 2, Math.sqrt(MAX_PIXELS / (width * height)));
    // Целые пиксели: иначе открытка в миг хлопка чуть расплылась бы
    const x = Math.floor(card.x - SHADOW);
    const y = Math.floor(card.y - SHADOW);

    const picture = document.createElement("canvas");
    picture.width = Math.ceil((card.width + SHADOW * 2 + 1) * density);
    picture.height = Math.ceil((card.height + SHADOW * 2 + 1) * density);
    const unit = field.size / FIELD;
    try {
        drawCard(paper, card, { x: card.x - x, y: card.y - y }, picture, density);
        const isLoaded = load(picture, {
            area: [(x - field.x) / unit, (y - field.y) / unit, picture.width / density / unit, picture.height / density / unit],
            view: [(left - field.x) / unit, (top - field.y) / unit, width / unit, height / unit],
            clap: CLAP,
            scale: density * unit,
        });
        if (!isLoaded) return false;
    }
    catch {
        return false;
    }

    const origin = layer.getBoundingClientRect();
    Object.assign(canvas.style, {
        width: `${width}px`,
        height: `${height}px`,
        transform: `translate(${left - origin.x}px, ${top - origin.y}px)`,
    });
    loaded = key;
    return true;
}

export function clearCard({ canvas, clear }: Dust) {
    canvas.remove();
    if (loaded) clear();
    loaded = "";
}
