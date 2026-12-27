// Живой котик один на всё приложение: второй холст WebGL слабому устройству не потянуть. Загрузка и сообщения держат
// для него место (Cat) и просят позу. Холст лежит прямо в этом месте, поэтому появляется, двигается и исчезает
// вместе с карточкой. Понадобился в другой — переезжает в неё, а в прежней остаётся картинка
import { EASING_BASE } from "@/shared/config/animation";
import { getAnimations } from "@/shared/lib/animations";

import { STILLS } from "../config/stills";
import type { CatScene } from "../engine";
import { measurePlace, type Spot } from "../lib/measurePlace";
import { forgetCat, type LiveCat, loadCat } from "./loadCat";

interface CatRequest {
    place: HTMLElement;
    scene: CatScene;
    // Загрузка поверх страницы главнее сообщений под ней
    isMain: boolean;
    // Карточка уже гаснет
    isClosing: boolean;
    // Показать на этом месте неподвижную картинку или убрать её
    onStill: (isStill: boolean) => void;
    isStill?: boolean;
}

// Поле котика чуть больше его места: у рисунка прозрачные края
const FIELD = 1.07;
// Загрузка сменилась ошибкой на том же месте — котик плавно меняет позу. Место другое или прошло время — сразу сидит в новой.
// NEAR — в размерах котика
const NEAR = 1.2;
const SAME_CAT_MS = 500;
const SAME_SPOT_PX = 4;
const REPLACE_MS = 50;
const MAX_FRAME_S = 0.05;
// Экран на 120 Гц не заставляет рисовать вдвое чаще, а котик, замерший в позе, только дышит: ему хватает 30 кадров
const FRAME_MS = 10;
const CALM_FRAME_MS = 30;
const CALM_AFTER_S = 4;

const requests: CatRequest[] = [];
let point: HTMLElement | null = null;
let live: LiveCat | null = null;

// У кого котик сейчас сидит
let home: CatRequest | null = null;
// Где и когда он сидел до этого
let last: { spot: Spot; time: number } | null = null;
// Когда со страницы убрали сообщение, например нажали «Повторить»
let removedAt = -Infinity;
let poseSeconds = 0;
let lastFrame = 0;
let frameId = 0;

const isOnScreen = ({ place }: CatRequest) => place.isConnected && place.offsetWidth > 0;

// Гаснущая карточка котика не отдаёт, пока не исчезнет: иначе она догасала бы пустой.
// Дальше — последняя просьба, но сначала загрузка поверх страницы
function getWanted() {
    const visible = requests.filter(isOnScreen);
    const closing = visible.find(({ isClosing, place }) => isClosing && place === home?.place);
    if (closing) return closing;

    const open = visible.filter(({ isClosing }) => !isClosing);
    return open.filter(({ isMain }) => isMain).pop() ?? open.pop();
}

function setStill(request: CatRequest, isStill: boolean) {
    request.isStill = isStill;
    request.onStill(isStill);
}

function rememberSpot() {
    if (home?.place.isConnected) last = { spot: measurePlace(home.place), time: performance.now() };
}

// Чёткость по экрану. Мельче 360 тонкие линии рябят, крупнее 640 разницы уже не видно
function fitCanvas({ canvas, room, resize }: LiveCat["stage"], size: number) {
    const field = size * FIELD;
    const edge = (field - size) / 2;
    Object.assign(canvas.style, {
        width: `${field * (1 + room.right)}px`,
        height: `${field * (1 + room.top)}px`,
        left: `${-edge}px`,
        top: `${-edge - field * room.top}px`,
    });

    const sharp = Math.round(Math.min(640, Math.max(360, field * devicePixelRatio)) / 5) * 5;
    if (canvas.width !== Math.round(sharp * (1 + room.right))) resize(sharp);
}

function leave() {
    live?.stage.canvas.remove();
    home = null;
}

function sit({ cat, stage }: LiveCat, wanted: CatRequest) {
    const { place, scene } = wanted;
    if (home?.place !== place) {
        rememberSpot();
        const { x, y, size } = measurePlace(place);
        const isSame = last && performance.now() - last.time < SAME_CAT_MS
            && Math.hypot(last.spot.x - x, last.spot.y - y) < NEAR * size;
        // Плавный переход начинается с прежней позы, поэтому её не трогаем. Но если здесь уже видна картинка, позу берём с неё
        if (!isSame || wanted.isStill) cat.show(scene);
        place.append(stage.canvas);
    }
    if (cat.state !== scene) {
        cat.set(scene);
        poseSeconds = 0;
    }
    home = wanted;
}

function step(current: LiveCat, seconds: number) {
    const wanted = getWanted();
    if (!wanted) return leave();

    sit(current, wanted);
    poseSeconds += seconds;
    current.cat.update(seconds);
    // Размер без учёта сдвигов карточки: холст сдвигается вместе с ней
    fitCanvas(current.stage, wanted.place.offsetWidth);
    current.cat.draw();
    setStill(wanted, false);
}

function handleFrame(now: number) {
    frameId = 0;
    if (!live) return;

    const isCalm = home && !["read", "parse"].includes(live.cat.state) && poseSeconds > CALM_AFTER_S;
    const passed = now - lastFrame;
    // Новое место ждать не должно: без котика карточка на миг была бы пустой
    if (passed >= (isCalm ? CALM_FRAME_MS : FRAME_MS) || getWanted() !== home) {
        lastFrame = now;
        try {
            step(live, Math.min(MAX_FRAME_S, passed / 1000));
        }
        catch {
            return dropLive();
        }
    }
    update();
}

// После каждой просьбы и каждого кадра: кому картинку и нужен ли следующий кадр
function update() {
    if (!live) return;

    const isAnimated = getAnimations();
    const wanted = isAnimated ? getWanted() : undefined;
    if (home && !wanted) leave();

    requests.forEach((request) => {
        if (request !== wanted) setStill(request, true);
    });
    if (!frameId && wanted) frameId = requestAnimationFrame(handleFrame);
}

// Модель сломалась или видеокарта забрала холст: всем картинки, приложение работает дальше
function dropLive() {
    if (!live) return;

    live.stage.canvas.removeEventListener("webglcontextlost", dropLive);
    leave();
    cancelAnimationFrame(frameId);
    frameId = 0;
    live = null;
    forgetCat();
    requests.forEach((request) => setStill(request, true));
}

async function wakeUp(isUrgent: boolean) {
    const loaded = await loadCat(isUrgent);
    if (!loaded || live) return;

    live = loaded;
    live.stage.canvas.addEventListener("webglcontextlost", dropLive);
    update();
}

// Заранее, в фоне: котик нужен сразу, как только что-то начнёт грузиться, а ошибка — и без сети
export async function preloadCat() {
    if (getAnimations()) await wakeUp(false);
    if (!live) for (const scene of ["read", "error"] as const) new Image().src = STILLS[scene];
}

// Просьба действует, пока её не снимут возвращённой функцией
export function requestCat(request: CatRequest) {
    requests.push(request);

    if (!isCatLive()) setStill(request, true);
    if (!live && getAnimations()) void wakeUp(true);
    queueMicrotask(update);

    return () => {
        // Карточка сейчас исчезнет вместе с котиком: запоминаем, откуда он уйдёт
        if (home === request) rememberSpot();
        if (!request.isMain && !request.isClosing && isOnScreen(request)) removedAt = performance.now();
        requests.splice(requests.indexOf(request), 1);
        queueMicrotask(update);
    };
}

// Под загрузкой на том же месте уже лежит сообщение страницы, например «Черновиков нет»: true и карточка загрузки дорастает до него
export function fitLoaderToMessage(duration: number) {
    const visible = requests.filter(isOnScreen);
    const loader = visible.filter(({ isMain }) => isMain).pop()?.place;
    const message = visible.filter(({ isMain }) => !isMain).pop()?.place;
    if (!loader?.parentElement || !message?.parentElement) return false;

    const above = measurePlace(loader);
    const below = measurePlace(message);
    if (Math.hypot(above.x - below.x, above.y - below.y) > SAME_SPOT_PX || Math.abs(above.size - below.size) > SAME_SPOT_PX) return false;

    const [from, to] = [loader, message].map(({ parentElement }) => `${parentElement?.offsetHeight}px`);
    if (getAnimations()) loader.parentElement.animate([{ minHeight: from }, { minHeight: to }], { duration, easing: EASING_BASE, fill: "forwards" });
    return true;
}

export function setCatPoint(element: HTMLElement | null) {
    point = element;
}

// Высота точки, где котик стоит на загрузке и в сообщениях страниц, от верха сообщения
export function getCatOffset(message: HTMLElement) {
    if (!point) return 0;

    const scrolled = message.closest("main")?.scrollTop ?? 0;
    return point.getBoundingClientRect().y - measurePlace(message).y - scrolled;
}

export const isCatLive = () => live !== null && getAnimations();

// Котик уже на экране, живой или на картинке: новой загрузке незачем выжидать, он сразу берётся за книжку
export const isCatShown = () => requests.some(isOnScreen) || isCatReplaced();

// Сообщение только что убрали, и загрузка встаёт на его место: сразу, иначе карточка моргнула бы
export const isCatReplaced = () => performance.now() - removedAt < REPLACE_MS;
