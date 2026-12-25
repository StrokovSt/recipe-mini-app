import type { Texts } from "../texts";
import { escapeHtml } from "./html";

// Сообщения бота, собранные из текстов: разметка одна для всех языков
const list = (items: string[]) => items.map((item) => `• ${item}`).join("\n");

export const startMessage = ({ start, whatToSend }: Texts, name: string) =>
    `${start.hello(escapeHtml(name))}\n\n${start.intro}\n${list(whatToSend)}\n\n${start.outro}`;

export const helpMessage = ({ help, whatToSend }: Texts) =>
    `<b>${help.title}</b>\n${help.send}\n${list(whatToSend)}\n\n${help.result}\n\n` +
    `/recipes — ${help.recipes}\n/language — ${help.language}`;

export const hintMessage = ({ hint, whatToSend }: Texts) => `${hint}\n${list(whatToSend)}`;

export const doneMessage = ({ done }: Texts, title: string) => `<b>${escapeHtml(title)}</b>\n\n${done}`;

export const alreadySavedMessage = ({ alreadySaved }: Texts, title: string) => `<b>${escapeHtml(title)}</b>\n\n${alreadySaved}`;

// Список целиком на одной странице — без номеров
export const recipesMessage = (texts: Texts, from: number, to: number, total: number) =>
    `<b>${texts.recipesTitle}</b>` + (to - from + 1 < total ? ` (${texts.recipesShown(from === to ? `${to}` : `${from}–${to}`, total)})` : "");

export const recipeMessage = (title: string) => `<b>${escapeHtml(title)}</b>`;
