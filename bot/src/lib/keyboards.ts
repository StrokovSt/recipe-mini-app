import { InlineKeyboard } from "grammy";

import type { Texts } from "../texts";
import { appLink } from "./config";

export const openAppKeyboard = (texts: Texts) => new InlineKeyboard().webApp(texts.openApp, appLink());
