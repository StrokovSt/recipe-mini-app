import type { Language } from "@recipe/common";

import { de } from "./de";
import { en } from "./en";
import { es } from "./es";
import { fr } from "./fr";
import { id } from "./id";
import { it } from "./it";
import { ja } from "./ja";
import { ko } from "./ko";
import { pt } from "./pt";
import { ru } from "./ru";
import { tr } from "./tr";
import type { Texts } from "./types";
import { uk } from "./uk";
import { zh } from "./zh";

export type { Texts } from "./types";

export const TEXTS: Record<Language, Texts> = { ru, en, uk, de, fr, es, it, pt, tr, id, ja, zh, ko };
