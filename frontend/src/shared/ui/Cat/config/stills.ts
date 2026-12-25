import drafts from "@/shared/assets/images/cat/drafts.webp";
import empty from "@/shared/assets/images/cat/empty.webp";
import error from "@/shared/assets/images/cat/error.webp";
import idea from "@/shared/assets/images/cat/idea.webp";
import lost from "@/shared/assets/images/cat/lost.webp";
import read from "@/shared/assets/images/cat/read.webp";
import ready from "@/shared/assets/images/cat/ready.webp";
import search from "@/shared/assets/images/cat/search.webp";
import warning from "@/shared/assets/images/cat/warning.webp";

import type { CatScene } from "../engine";

// Неподвижный котик: анимации выключены, браузер не умеет WebGL2 или живая модель ещё не загрузилась.
// Картинки нарисованы самой моделью в её начальных позах, поэтому подмена на живого котика не видна
export const STILLS: Record<CatScene, string> = { read, error, lost, warning, search, empty, drafts, idea, ready };
