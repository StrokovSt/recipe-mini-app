// Один котик на всё приложение. Он стоит в слое над страницами (CatLayer) и не принадлежит ни одной из них.
// Загрузка и сообщения держат для него пустое место и просят позу. На том же месте попросили другую — он плавно
// переходит в неё, никто не просит — захлопывает книжку и рассыпается, просят далеко — уходит и появляется там
import { getAnimations } from "@/shared/lib/animations";

import { STILLS } from "../config/stills";
import type { CatScene } from "../engine";
import { clearCard, prepareCard } from "../lib/blowCard";
import { measurePlace } from "../lib/measurePlace";
import { forgetCat, type LiveCat, loadCat } from "./loadCat";

interface CatRequest {
    place: HTMLElement;
    scene: CatScene;
    // Загрузка поверх страницы главнее сообщений под ней
    isMain: boolean;
    // Котик сидит на открытке: её бумага занимает родителя этого места
    hasCard: boolean;
    // Место исчезло — тает сразу, без прощания
    isQuiet: boolean;
    // Показать на этом месте неподвижную картинку или убрать её
    onStill: (isStill: boolean) => void;
}

interface Request extends CatRequest {
    isStill: boolean;
    // Место уже простояло кадр: в первом сообщение ещё не поставлено по высоте (useCatPoint)
    isReady: boolean;
    // Котика отсюда уже отпустили (sayGoodbye), хотя место ещё на экране
    isReleased: boolean;
    stillTimer?: ReturnType<typeof setTimeout>;
}

// Между экранами бывает пустой кадр: столько ждём новую просьбу, прежде чем уйти
const WAIT_S = 0.05;
// Новое место ближе этого, в размерах котика: он съезжает туда, а не уходит
const NEAR = 1.2;
const GLIDE_S = 0.35;
const FADE_S = 0.15;
// Открытку от хлопка уносит ветер вместе с котиком. Просто гаснет она, если котик ещё не проступил или частиц нет
const CARD_FADE_S = 0.24;
// Второе сообщение на том же экране обходится картинкой. Не сразу: оно может уже гаснуть под загрузкой
const SECOND_STILL_MS = 500;
// Поле котика чуть больше его места: у рисунка прозрачные края
const FIELD = 1.07;
// Где в поле котика захлопывается книжка
const CLAP = { x: 0.5, y: 0.7 };
const MAX_FRAME_S = 0.05;
// Экран на 120 Гц не заставляет рисовать вдвое чаще, а котик, замерший в позе, только дышит: ему хватает 30 кадров
const FRAME_MS = 10;
const CALM_FRAME_MS = 30;
const CALM_AFTER_S = 4;
// Ветер в начале своего пути: частицы ещё не разлетелись
const CRUMBLE_WIND = 0.2;
// Вкладку могли свернуть посреди прощания, тогда хлопка не будет
const GOODBYE_LIMIT_MS = 1500;

const requests: Request[] = [];
const listeners = new Set<() => void>();
// Слой над страницами, где стоит котик
let catLayer: HTMLElement | null = null;
let live: LiveCat | null = null;

// Чьё место котик занимает и где оно на экране. null — котика нет
let home: Request | null = null;
let spot = { x: 0, y: 0, size: 0 };
// Сколько осталось съезжать к новому месту
let glide = { x: 0, y: 0, seconds: 0 };
let opacity = 0;
let card = { x: 0, y: 0, width: 0, height: 0 };
// Насколько открытка была больше и где стояла, когда сообщение сменилось: на новый размер переходит вместе с glide
let cardGlide = card;
let cardOpacity = 0;
// Бумаги уже нет, по ветру летят её частицы
let isCardBlown = false;
let isFading = false;
let aloneSeconds = 0;
let poseSeconds = 0;
let lastFrame = 0;
let frameId = 0;
let isLeaving = false;

// Бумага открытки. Не принадлежит экрану, как и сам котик: загрузка сменяется ошибкой, а открытка не моргает.
// Лежит под страницами, чтобы текст сообщения был поверх неё
const paper = document.createElement("span");
paper.dataset.cardPaper = "";
let paperLayer: HTMLElement | null = null;

const isOnScreen = ({ place, isReleased }: Request) => !isReleased && place.isConnected && place.offsetWidth > 0;

// Последняя просьба, но сначала загрузка поверх страницы
const getWanted = () => {
    const visible = requests.filter(isOnScreen);
    return visible.filter(({ isMain }) => isMain).pop() ?? visible.pop();
};

function setStill(request: Request, isStill: boolean) {
    clearTimeout(request.stillTimer);
    request.stillTimer = undefined;
    if (request.isStill === isStill) return;

    request.isStill = isStill;
    request.onStill(isStill);
}

const getGlide = () => {
    const rest = (glide.seconds / GLIDE_S) ** 3;
    return { x: glide.x * rest, y: glide.y * rest };
};

// Поле котика на экране
const getField = () => {
    const size = spot.size * FIELD;
    const edge = (size - spot.size) / 2;
    const left = getGlide();
    return { x: spot.x - edge + left.x, y: spot.y - edge + left.y, size };
};

function placeCanvas({ canvas, room }: LiveCat["stage"]) {
    const field = getField();
    const parent = canvas.parentElement?.getBoundingClientRect();
    const x = field.x - (parent?.x ?? 0);
    const y = field.y - field.size * room.top - (parent?.y ?? 0);

    canvas.style.width = `${field.size * (1 + room.right)}px`;
    canvas.style.height = `${field.size * (1 + room.top)}px`;
    canvas.style.transform = `translate(${x}px, ${y}px)`;
    canvas.style.opacity = String(opacity);
    placePaper();
}

const measureCard = ({ place }: Request) => {
    const { x, y, size, height } = measurePlace(place.parentElement ?? place);
    return { x, y, width: size, height };
};

const getCard = () => {
    const rest = (glide.seconds / GLIDE_S) ** 3;
    return {
        x: card.x + cardGlide.x * rest,
        y: card.y + cardGlide.y * rest,
        width: card.width + cardGlide.width * rest,
        height: card.height + cardGlide.height * rest,
    };
};

function placePaper() {
    paper.style.opacity = String(cardOpacity);
    // Пока страницу прокручивают, бумага лежит в самом сообщении
    const isInside = paper.parentElement !== paperLayer;
    const { x, y, width, height } = getCard();
    const parent = paperLayer?.getBoundingClientRect();
    paper.style.width = isInside ? "" : `${width}px`;
    paper.style.height = isInside ? "" : `${height}px`;
    paper.style.transform = isInside ? "" : `translate(${x - (parent?.x ?? 0)}px, ${y - (parent?.y ?? 0)}px)`;
    paper.style.setProperty("--size-cat", `${spot.size}px`);
}

// Открытку уносит та же волна от хлопка, что и котика. Пока он закрывает книжку, готовим её рисунок, на хлопке подменяем
// им бумагу. Частицы летят над страницей, как и сам котик
function blowCard({ cat, stage, dust }: LiveCat) {
    if (!dust || !catLayer || !home?.hasCard) return;

    const { closing, wind } = cat;
    const isClap = wind > 0 && !isCardBlown && cardOpacity > 0 && cat.state === "away";
    if (!isFading && (closing || isClap)) {
        const isReady = prepareCard(dust, paper, getCard(), getField(), catLayer);
        if (isClap && isReady) {
            isCardBlown = true;
            dust.canvas.style.opacity = String(cardOpacity);
            cardOpacity = 0;
            stage.canvas.before(dust.canvas);
        }
    }
    if (!isCardBlown) return;
    dust.blow(wind);
    if (wind > 0 && wind < 1) return;
    clearCard(dust);
    isCardBlown = false;
}

// Чёткость по экрану. Мельче 360 тонкие линии рябят, крупнее 640 разницы уже не видно
function fitCanvas({ canvas, room, resize }: LiveCat["stage"]) {
    const sharp = spot.size * FIELD * devicePixelRatio;
    const field = Math.round(Math.min(640, Math.max(360, sharp)) / 5) * 5;
    if (canvas.width !== Math.round(field * (1 + room.right))) resize(field);
}

function returnToLayer({ stage }: LiveCat) {
    if (!home || !catLayer || stage.canvas.parentElement === catLayer) return;
    catLayer.append(stage.canvas);
    paperLayer?.append(paper);
    placeCanvas(stage);
}

// Пока страницу прокручивают, котик стоит прямо в сообщении: слой над страницей отставал бы от неё на кадр
function handleScroll({ target }: Event) {
    if (!live || !home || !(target instanceof Node) || !target.contains(home.place)) return;

    const { canvas } = live.stage;
    if (canvas.parentElement === home.place || glide.seconds > 0 || !measurePlace(home.place).isSettled) return;
    home.place.append(canvas);
    if (home.hasCard) home.place.before(paper);
    placeCanvas(live.stage);
}

function hide({ cat, stage, dust }: LiveCat) {
    cat.show("away");
    stage.canvas.remove();
    paper.remove();
    if (dust) clearCard(dust);
    isCardBlown = false;
    home = null;
    opacity = 0;
    cardOpacity = 0;
    isFading = false;
    glide.seconds = 0;
}

// Картинку на этом месте котик подменяет незаметно: ждёт, пока страница проявится, и встаёт в ту же позу
function appear(current: LiveCat, wanted: Request) {
    const { isSettled, ...place } = measurePlace(wanted.place);
    if (wanted.isStill && !isSettled) return;

    const { cat } = current;
    home = wanted;
    spot = place;
    if (wanted.hasCard) card = measureCard(wanted);
    glide.seconds = 0;
    opacity = 1;
    cardOpacity = wanted.isStill && wanted.hasCard ? 1 : 0;
    if (wanted.isStill) cat.show(wanted.scene);
    else cat.set(wanted.scene);
    returnToLayer(current);
}

// Рядом — съезжает на новое место, далеко — уходит, чтобы появиться там. Унесённого ветром уже не вернуть
function move({ cat }: LiveCat, wanted: Request) {
    const next = measurePlace(wanted.place);
    const left = getGlide();
    const x = spot.x + left.x - next.x;
    const y = spot.y + left.y - next.y;

    if (Math.hypot(x, y) > NEAR * spot.size || (cat.state === "away" && !cat.closing)) {
        leave(cat);
        return;
    }
    const before = getCard();
    const after = wanted.hasCard && home?.hasCard ? measureCard(wanted) : before;
    cardGlide = {
        x: before.x - after.x,
        y: before.y - after.y,
        width: before.width - after.width,
        height: before.height - after.height,
    };
    home = wanted;
    glide = { x, y, seconds: GLIDE_S };
}

// Прощается, только если его отпустили нарочно
const isQuietHome = () => !!home?.isQuiet && !home.isReleased;

// Только начал проступать из тумана или просто сидел на странице — тает
function leave(cat: LiveCat["cat"]) {
    if (cat.faint || isQuietHome()) isFading = true;
    if (!isFading) cat.set("away");
}

function step(current: LiveCat, seconds: number) {
    const { cat, stage } = current;
    const wanted = getWanted();

    if (home && (cat.gone || (isFading && opacity === 0))) hide(current);
    if (wanted?.isReady && !home) appear(current, wanted);
    else if (wanted?.isReady && home !== wanted) move(current, wanted);
    if (wanted) wanted.isReady = true;
    if (!home) return;

    aloneSeconds = wanted ? 0 : aloneSeconds + seconds;
    if (aloneSeconds > WAIT_S) leave(cat);
    if (home === wanted) {
        isFading = false;
        setStill(wanted, false);
        if (cat.state !== wanted.scene) {
            cat.set(wanted.scene);
            poseSeconds = 0;
        }
    }

    if (isOnScreen(home)) {
        const { isSettled, ...place } = measurePlace(home.place);
        spot = place;
        if (home.hasCard) card = measureCard(home);
        if (!isSettled || home !== wanted) returnToLayer(current);
    }
    opacity = Math.min(1, Math.max(0, opacity + (isFading ? -seconds : seconds) / FADE_S));
    const isCardShown = home.hasCard && !isFading && (cat.state !== "away" || cat.closing);
    cardOpacity = Math.min(1, Math.max(0, cardOpacity + (isCardShown ? seconds : -seconds) / CARD_FADE_S));
    glide.seconds = Math.max(0, glide.seconds - seconds);
    poseSeconds += seconds;

    // Его уже ждут в другом месте: частицы разлетаются быстрее
    const isHurried = wanted && home !== wanted && cat.state === "away" && !cat.closing;
    cat.update(isHurried ? seconds * 1.7 : seconds);
    fitCanvas(stage);
    cat.draw();
    blowCard(current);
    placeCanvas(stage);
}

function handleFrame(now: number) {
    frameId = 0;
    if (!live) return;

    const { state } = live.cat;
    const isCalm = home && state !== "read" && state !== "away" && poseSeconds > CALM_AFTER_S;
    const passed = now - lastFrame;
    if (passed >= (isCalm ? CALM_FRAME_MS : FRAME_MS)) {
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

// Книжка захлопнулась — котика уже нет, только частицы летят
function updateLeaving() {
    const cat = live?.cat;
    const next = !!cat && !!home && !isFading && !isQuietHome() && !cat.faint && (cat.state !== "away" || cat.closing) && !getWanted();
    if (next === isLeaving) return;

    isLeaving = next;
    listeners.forEach((listener) => listener());
}

// После каждой просьбы и каждого кадра: кому картинку, нужен ли следующий кадр, прощается ли котик
function update() {
    if (!live) return;

    const wanted = getWanted();
    const isAnimated = getAnimations();
    // Анимации выключили или вкладку не видно: провожать котика некому
    if (home && (!isAnimated || (!wanted && document.hidden))) hide(live);

    requests.forEach((request) => {
        if (!isAnimated) setStill(request, true);
        else if (request === wanted) {
            clearTimeout(request.stillTimer);
            request.stillTimer = undefined;
        }
        else if (!request.isStill) request.stillTimer ??= setTimeout(() => setStill(request, true), SECOND_STILL_MS);
    });

    updateLeaving();
    if (!frameId && (home || (wanted && isAnimated))) frameId = requestAnimationFrame(handleFrame);
}

// Модель сломалась или видеокарта забрала холст: всем картинки, приложение работает дальше
function dropLive() {
    if (!live) return;

    live.stage.canvas.removeEventListener("webglcontextlost", dropLive);
    live.stage.canvas.remove();
    paper.remove();
    if (live.dust) clearCard(live.dust);
    isCardBlown = false;
    document.removeEventListener("scroll", handleScroll, true);
    cancelAnimationFrame(frameId);
    frameId = 0;
    live = null;
    home = null;
    forgetCat();
    requests.forEach((request) => setStill(request, true));
    updateLeaving();
}

async function wakeUp(isUrgent: boolean) {
    const loaded = await loadCat(isUrgent);
    if (!loaded || live) return;

    live = loaded;
    live.stage.canvas.addEventListener("webglcontextlost", dropLive);
    document.addEventListener("scroll", handleScroll, { capture: true, passive: true });
    update();
}

// Заранее, в фоне: котик нужен сразу, как только что-то начнёт грузиться, а ошибка — и без сети
export async function preloadCat() {
    if (getAnimations()) await wakeUp(false);
    if (!live) for (const scene of ["read", "error"] as const) new Image().src = STILLS[scene];
}

// Просьба действует, пока её не снимут возвращённой функцией
export function requestCat(options: CatRequest) {
    const request: Request = { ...options, isStill: false, isReady: false, isReleased: false };
    requests.push(request);

    if (!isCatLive()) setStill(request, true);
    if (!live && getAnimations()) void wakeUp(true);
    updateLeaving();
    queueMicrotask(update);

    return () => {
        clearTimeout(request.stillTimer);
        requests.splice(requests.indexOf(request), 1);
        // Место сейчас исчезнет вместе со страницей, а котику ещё прощаться
        if (live && home === request) returnToLayer(live);
        updateLeaving();
        queueMicrotask(update);
    };
}

export function addCatLayer(layer: HTMLElement, paperPlace: HTMLElement | null) {
    catLayer = layer;
    paperLayer = paperPlace;

    return () => {
        catLayer = null;
        paperLayer = null;
        if (live && layer.contains(live.stage.canvas)) hide(live);
    };
}

// Высота точки, где котик стоит на загрузке и в сообщениях страниц, от верха сообщения
export function getCatPoint(message: HTMLElement) {
    const point = catLayer?.firstElementChild;
    if (!point) return 0;

    const scrolled = message.closest("main")?.scrollTop ?? 0;
    return point.getBoundingClientRect().y - measurePlace(message).y - scrolled;
}

export const isCatLive = () => live !== null && getAnimations();

// Котик уже на экране, живой или на картинке: новой загрузке незачем выжидать, он сразу берётся за книжку
export const isCatShown = () => requests.some(isOnScreen) || (!!home && live?.cat.state !== "away");

// Котик прощается, но книжку ещё не захлопнул: то, что под ним, показываем после хлопка
export const isCatLeaving = () => isLeaving;

// Книжка только что захлопнулась: котик ещё рассыпается
export const isCatCrumbling = () => getClapPoint() !== null && !!live && live.cat.wind < CRUMBLE_WIND;

// Дело сделано: котик захлопывает книжку, пока страница ещё на месте. Ждём хлопка, и только потом переходим дальше
export function sayGoodbye(): Promise<void> {
    if (!isCatLive() || !home || !isOnScreen(home)) return Promise.resolve();

    home.isReleased = true;
    update();
    return new Promise((resolve) => {
        const finish = () => {
            clearTimeout(timer);
            unsubscribe();
            resolve();
        };
        const timer = setTimeout(finish, GOODBYE_LIMIT_MS);
        const unsubscribe = subscribeCat(() => {
            if (!isLeaving) finish();
        });
        if (!isLeaving) finish();
    });
}

// Точка на экране, от которой только что разошлась волна: середина захлопнутой книжки
export function getClapPoint() {
    if (!live || !home || live.cat.state !== "away" || live.cat.closing || live.cat.gone || isFading) return null;

    const { x, y, size } = getField();
    return { x: x + size * CLAP.x, y: y + size * CLAP.y };
}

export function subscribeCat(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}
