import { expect, test } from "vitest";

import type { CatScene, Stage } from "./index";
import { createCat, createReading } from "./index";

const FRAME_S = 1 / 60;
// С запасом: любой переход и ветер к этому времени закончились
const CALM_S = 5;

interface Mist {
    poof: number;
    haze: number;
}

const createFilm = async (first: CatScene | "away") => {
    let pose: Mist = { poof: 0, haze: 0 };
    // Холста в тестах нет: вместо рисования запоминаем позу
    const stage = { render: (next: Mist) => { pose = next; } } as unknown as Stage;
    const cat = createCat(stage, await createReading(() => Promise.resolve()), first);
    const play = (seconds: number) => {
        const film: Mist[] = [];
        for (let time = 0; time < seconds; time += FRAME_S) {
            cat.update(FRAME_S);
            cat.draw();
            film.push(pose);
        }
        return film;
    };
    return { cat, play };
};

const isGrowing = (values: number[]) => values.every((value, i) => !i || value >= values[i - 1] - 0.001);

test.each([0.2, 0.35, 0.5, 0.7])("Загрузка кончилась через %s с после появления котика: туман тает до конца", async (delay) => {
    const { cat, play } = await createFilm("away");
    cat.set("read");
    const before = play(delay);
    cat.set("drafts");
    const poofs = [...before, ...play(CALM_S)].map(({ poof }) => poof);

    expect(isGrowing(poofs)).toBe(true);
    expect(poofs[poofs.length - 1]).toBe(1);
});

test("Котика позвали обратно и сменили состояние: прежний ветер тоже стихает", async () => {
    const { cat, play } = await createFilm("read");
    cat.set("away");
    play(1);
    cat.set("read");
    while (!play(FRAME_S).some(({ haze }) => haze > 0.004));
    play(0.2);
    cat.set("drafts");
    const film = play(CALM_S);

    expect(film[0].haze).toBeLessThan(1);
    expect(isGrowing(film.map(({ haze }) => haze))).toBe(true);
    expect(film[film.length - 1].haze).toBe(1);
});

test("Котик ждёт рецепт с раскрытой книжкой и из ожидания берётся за чтение без тумана и ветра", async () => {
    const { cat, play } = await createFilm("ready");
    play(CALM_S);
    cat.set("read");
    const film = play(CALM_S);

    expect(cat.state).toBe("read");
    expect(cat.closing).toBe(false);
    expect(film.every(({ poof, haze }) => poof === film[0].poof && haze === film[0].haze)).toBe(true);
});
