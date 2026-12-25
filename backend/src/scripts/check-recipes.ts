import "dotenv/config";

import { FAST_MODEL, STRONG_MODEL, usageStorage } from "../api/gemeni";
import { BASE_CATEGORY_KEYS, BASE_CATEGORY_NAMES, BASE_TAG_KEYS, BASE_TAG_NAMES } from "../config/defaults";
import { FOODS } from "../config/foods";
import { checkText } from "../services/parser";
import { type SampleRecipe, SAMPLES } from "./recipes";

// Насколько точно ИИ распознаёт рецепты: npm run check:recipes -w backend -- [часть названия]
// Прогоняет recipes.ts через настоящий Gemini (нужен GEMINI_API_KEY, база не нужна) и сравнивает с правильными ответами

// Бесплатный тариф Gemini даёт 15 запросов в минуту, на рецепт уходит два-три
const PARALLEL = 1;

const filter = process.argv.slice(2).join(" ").toLowerCase();
const samples = SAMPLES.filter(({ name }) => name.toLowerCase().includes(filter));

const toCalories = ({ calories, grams = {}, servings }: SampleRecipe, found: number | null) => {
    if (calories) return calories;
    const total = Object.entries(grams).reduce((sum, [food, weight]) => sum + (FOODS[food].kcal * weight) / 100, 0);
    // Порций в рецепте нет: сравниваем с тем числом, которое выбрал ИИ
    const count = typeof servings === "number" ? servings : found;
    return count ? total / count : null;
};

const toError = (value: number | null, expected: number | null) =>
    value !== null && expected ? Math.round(((value - expected) / expected) * 100) : null;

const toPercent = (error: number | null) => (error === null ? "нет" : `${error > 0 ? "+" : ""}${error}%`);

async function check(sample: SampleRecipe) {
    const { name, language, text, categories, tags = [], wrongTags = [], servings } = sample;
    const lang = language as keyof typeof BASE_TAG_NAMES;
    // id — тот же ключ: по нему сразу видно, что выбрано
    const lists = {
        categories: BASE_CATEGORY_KEYS.map((key) => ({ id: key as string, name: BASE_CATEGORY_NAMES[lang][key], baseKey: key as string })),
        tags: BASE_TAG_KEYS.map((key) => ({ id: key as string, name: BASE_TAG_NAMES[lang][key], baseKey: key as string })),
        fallbackCategoryId: "Misc",
    };

    const { recognized, completed } = await checkText(text, lists, language);
    const found = completed.servings ?? null;
    const [min, max] = typeof servings === "number" ? [servings, servings] : servings;
    const expected = toCalories(sample, found);
    const errors = [
        !categories.some((key) => key === completed.categoryId) && `раздел ${completed.categoryId}, а нужен ${categories.join(" или ")}`,
        ...tags.filter((tag) => !completed.tags.includes(tag)).map((tag) => `нет тега ${tag}${recognized.tags.includes(tag) ? `: ИИ его поставил, сняла проверка состава (${recognized.contains.join(", ")})` : `: ИИ его не поставил, состав: ${recognized.contains.join(", ") || "пусто"}`}`),
        ...wrongTags.filter((tag) => completed.tags.includes(tag)).map((tag) => `лишний тег ${tag}`),
        (found === null || found < min || found > max) && `порций ${found ?? "нет"}, а нужно ${min === max ? min : `${min}–${max}`}`,
    ].filter((error): error is string => Boolean(error));

    return {
        name,
        errors,
        expected,
        // Своя оценка ИИ и то, что получилось после наших подсчётов
        guess: recognized.calories ?? null,
        counted: completed.calories ?? null,
        // КБЖУ из самого рецепта — не оценка, в сравнение способов не идёт
        isStated: Boolean(sample.calories),
    };
}

const average = (values: (number | null)[]) => {
    const known = values.filter((value) => value !== null).map(Math.abs);
    return known.length ? `${Math.round(known.reduce((sum, value) => sum + value, 0) / known.length)}%` : "нет данных";
};

console.info = () => {};
console.log(`Модели: ${FAST_MODEL}, ${STRONG_MODEL}. Рецептов: ${samples.length}\n`);

const results: Awaited<ReturnType<typeof check>>[] = [];
const failures: string[] = [];
const queue = [...samples];
const usage: { input: number; output: number }[] = [];

await usageStorage.run(usage as never[], () =>
    Promise.all(
        Array.from({ length: PARALLEL }, async () => {
            for (let sample = queue.shift(); sample; sample = queue.shift()) {
                try {
                    const result = await check(sample);
                    const { name, errors, expected, guess, counted } = result;
                    results.push(result);
                    console.log(`${errors.length ? "✗" : "✓"} ${name}`);
                    errors.forEach((error) => console.log(`    ${error}`));
                    console.log(`    ккал на порцию: правильно ${expected ? Math.round(expected) : "?"}, оценка ИИ ${guess ?? "нет"} (${toPercent(toError(guess, expected))}), итог ${counted ?? "нет"} (${toPercent(toError(counted, expected))})`);
                } catch (error) {
                    failures.push(sample.name);
                    console.log(`! ${sample.name}: ${error instanceof Error ? error.message : error}`);
                }
            }
        }),
    ),
);

const compared = results.filter(({ isStated }) => !isStated);
console.log(`
Без ошибок в разделе, тегах и порциях: ${results.filter(({ errors }) => errors.length === 0).length} из ${results.length}, ошибок всего ${results.flatMap(({ errors }) => errors).length}
Средняя ошибка калорий: оценка ИИ ${average(compared.map(({ guess, expected }) => toError(guess, expected)))}, итог ${average(compared.map(({ counted, expected }) => toError(counted, expected)))}
Токены: запросы ${usage.reduce((sum, { input }) => sum + input, 0)}, ответы ${usage.reduce((sum, { output }) => sum + output, 0)}`);
if (failures.length) console.log(`Не распознаны: ${failures.join(", ")}`);
process.exit(failures.length ? 1 : 0);
