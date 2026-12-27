// Загрузка поверх страницы: одна на всё приложение. Загрузки регистрируются задачами
import { LOADER_DELAY, SWAP_DELAY } from "@/shared/config/animation";
import { isSplashShown, splashHidden } from "@/shared/lib/splash";
import { type CatScene, fitLoaderToMessage, isCatShown } from "@/shared/ui/Cat";

// Загрузка видна, пока есть хоть одна задача, дождавшаяся своей задержки
export interface LoaderOptions {
    // Чем занят котик. По умолчанию читает
    scene?: CatScene;
    // Подпись под котиком, например «Распознаём рецепт…»
    label?: string;
    description?: string;
    // Через сколько мс показать котика: быстрые загрузки проходят без него. 0 — сразу
    delay?: number;
}

export interface LoaderState {
    isVisible: boolean;
    // Подпись уже гаснет: контент страницы ждёт, чтобы не просвечивать сквозь неё
    isLeaving: boolean;
    // Карточку загрузки сменяет такая же с сообщением: страница проявляется под ней, и только потом загрузка гаснет.
    // Иначе на миг не было бы ни одной и карточка моргала бы
    isSwapping: boolean;
    scene?: CatScene;
    label?: string;
    description?: string;
}

interface Task {
    scene?: CatScene;
    label?: string;
    description?: string;
    isDue: boolean;
    isHandedOff: boolean;
    timer?: ReturnType<typeof setTimeout>;
}

const HANDOFF_TIMEOUT_MS = 15000;

const tasks = new Map<number, Task>();
const listeners = new Set<() => void>();
let nextId = 1;
let state: LoaderState = { isVisible: false, isLeaving: false, isSwapping: false };
let swapTimer: ReturnType<typeof setTimeout> | undefined;

function setState(next: LoaderState) {
    if (
        next.isVisible === state.isVisible
        && next.isLeaving === state.isLeaving
        && next.isSwapping === state.isSwapping
        && next.scene === state.scene
        && next.label === state.label
        && next.description === state.description
    ) return;
    state = next;
    listeners.forEach((listener) => listener());
}

function update() {
    const due = [...tasks.values()].filter((task) => task.isDue);

    if (due.length > 0) {
        clearTimeout(swapTimer);
        // Подпись и котик последней задачи, у которой она есть
        const { scene, label, description } = due.reverse().find((task) => task.label) ?? {};
        setState({ isVisible: true, isLeaving: false, isSwapping: false, scene, label, description });
        return;
    }

    if (!state.isVisible || state.isSwapping) return;

    // Подпись не сбрасываем, чтобы гасла та же
    if (!fitLoaderToMessage(SWAP_DELAY * 0.7)) return setState({ ...state, isVisible: false, isLeaving: true });

    setState({ ...state, isSwapping: true });
    swapTimer = setTimeout(() => setState({ ...state, isVisible: false }), SWAP_DELAY);
}

export function startLoading({ scene, label, description, delay = LOADER_DELAY }: LoaderOptions = {}): number {
    const id = nextId++;
    const task: Task = { scene, label, description, isDue: false, isHandedOff: false };

    const markDue = () => {
        if (!tasks.has(id)) return;
        task.isDue = true;
        update();
    };

    // Пока на экране заставка, котик под ней не нужен, даже без задержки. Если загрузка переживёт заставку, он появится после неё
    const show = () => {
        if (isSplashShown()) splashHidden.then(markDue);
        else markDue();
    };

    tasks.set(id, task);
    // Котик уже на экране, например с ошибкой, и нажали «Повторить»: он берётся за книжку сразу
    if (delay === 0 || isCatShown()) show();
    else task.timer = setTimeout(show, delay);
    return id;
}

export function finishLoading(id: number) {
    const task = tasks.get(id);
    if (!task) return;

    clearTimeout(task.timer);
    tasks.delete(id);
    update();
}

// Загрузка переживает свою страницу: котик остаётся, пока не отрисуется следующая
export function handOffLoading(id: number) {
    const task = tasks.get(id);
    if (!task) return;

    task.isHandedOff = true;
    setTimeout(() => finishLoading(id), HANDOFF_TIMEOUT_MS);
}

// Новая страница отрисовалась: завершает переданные ей загрузки
export function finishHandedOffLoading() {
    tasks.forEach((task, id) => {
        if (task.isHandedOff) finishLoading(id);
    });
}

// Подпись догасла (onExitComplete в GlobalLoader)
export function finishLeaving() {
    if (state.isVisible) return;
    setState({ ...state, isLeaving: false, isSwapping: false });
}

export function subscribeLoader(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

export const getLoaderState = () => state;
