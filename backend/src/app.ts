/// <reference path="./types/express.d.ts" />
import { toNodeHandler } from "better-auth/node";
import cors from "cors";
import express from "express";

import { auth } from "./lib/auth";
import { dropNul } from "./lib/json";
import { isTelegramLoginEnabled } from "./lib/telegramLogin";
import { authMiddleware } from "./middleware/auth";
import { errorHandler } from "./middleware/errorHandler";
import { generalLimiter, uploadLimiter } from "./middleware/rateLimit";
import { requestTiming } from "./middleware/timing";
import categoriesRouter from "./routes/categories";
import draftsRouter from "./routes/drafts";
import importsRouter from "./routes/imports";
import meRouter from "./routes/me";
import recipesRouter from "./routes/recipes";
import statsRouter from "./routes/stats";
import tagsRouter from "./routes/tags";
import uploadRouter from "./routes/upload";
import videosRouter from "./routes/videos";

// Приложение без запуска: порт открывает index.ts, а тесты поднимают его сами
const app = express();

app.set('trust proxy', 1);

const corsOptions = {
    origin: process.env.FRONTEND_URL || "http://localhost:5173",
    methods: ["GET", "POST", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "x-init-data"],
    credentials: true,
};

app.use(cors(corsOptions));

app.get("/health", (_req, res) => {
    res.json({ ok: true });
});

if (process.env.NODE_ENV === "development") app.use(requestTiming);

// Вход, выход, Google. Better Auth сам читает тело запроса, поэтому до express.json
app.all("/api/auth/*splat", toNodeHandler(auth));

// Через что можно войти на сайте. Нужно ещё до входа
app.get("/api/providers", (_req, res) => {
    res.json(isTelegramLoginEnabled ? ["google", "telegram"] : ["google"]);
});

// Авторизация до разбора тела: чужой запрос на 10 МБ незачем читать
app.use(authMiddleware);
app.use(generalLimiter);

app.use(express.json({ limit: "10mb", reviver: dropNul }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

app.use("/api/imports", importsRouter);
app.use("/api/me", meRouter);
app.use("/api/recipes", recipesRouter);
app.use("/api/categories", categoriesRouter);
app.use("/api/drafts", draftsRouter);
app.use("/api/stats", statsRouter);
app.use("/api/tags", tagsRouter);
app.use("/api/upload", uploadLimiter, uploadRouter);
app.use("/api/videos", videosRouter);

app.use(errorHandler);

export default app;
