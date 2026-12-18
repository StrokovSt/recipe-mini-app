import type { CreateRecipeDto, ParsedRecipe, Recipe } from "@recipe/common";

import { api } from "@/shared/api";
import { fileToBase64 } from "@/shared/lib/file";
import { resizeImage } from "@/shared/lib/image";

import type { GetRecipesProps } from "./types";

type UploadedMedia = { url: string; type: "image" | "video" };

// Куда и с какими полями формы загружать фото в Cloudinary. Поля подписаны сервером
interface UploadTicket {
    url: string;
    fields: Record<string, string>;
}

// Обложка и фото шагов: на экране они не шире 1600 px
const PHOTO_SIZE = { maxSide: 1600, quality: 0.82 };
// Фото рецепта для распознавания: крупнее, чтобы ИИ разобрал мелкий текст
const RECOGNITION_SIZE = { maxSide: 2048, quality: 0.85 };

// Фото — прямо в Cloudinary по подписи от сервера: файл не идёт через бэкенд
const uploadToCloudinary = async (file: File): Promise<UploadedMedia> => {
    const ticket = await api.post<UploadTicket>("/api/upload/signature", {});

    const form = new FormData();
    Object.entries(ticket.fields).forEach(([key, value]) => form.append(key, value));
    form.append("file", file);

    const response = await fetch(ticket.url, { method: "POST", body: form });
    const data: { secure_url?: string; error?: { message?: string } } | null = await response.json().catch(() => null);

    if (!response.ok || !data?.secure_url) throw new Error(data?.error?.message ?? `Cloudinary: ${response.status}`);
    return { url: data.secure_url, type: "image" };
};

// Через сервер: видео и запасной путь для фото
const uploadThroughServer = async (file: File): Promise<UploadedMedia> => {
    const base64 = await fileToBase64(file);
    return api.post<UploadedMedia>("/api/upload", { base64, mimeType: file.type });
};

export const recipeApi = {
    getAll: async (params: GetRecipesProps): Promise<Recipe[]> => {
        const queryParams = {
            categoryId: params.categoryId,
            search: params.search,
            tagIds: params.tagIds?.join(","),
        };

        return api.get<Recipe[]>("/api/recipes", queryParams);
    },

    getById: async (id: string): Promise<Recipe> => {
        return api.get<Recipe>(`/api/recipes/${id}`);
    },

    create: async (recipe: CreateRecipeDto): Promise<Recipe> => {
        return api.post<Recipe>("/api/recipes", recipe);
    },

    update: async (id: string, recipe: Partial<CreateRecipeDto>): Promise<Recipe> => {
        return api.patch<Recipe>(`/api/recipes/${id}`, recipe);
    },

    delete: async (id: string): Promise<void> => {
        await api.delete(`/api/recipes/${id}`);
    },

    // Ссылка на публичную Telegraph-страницу рецепта. Страница создаётся при первом запросе
    share: async (id: string): Promise<{ telegraphUrl: string }> => {
        return api.post<{ telegraphUrl: string }>(`/api/recipes/${id}/share`, undefined);
    },

    parse: async (url: string): Promise<ParsedRecipe> => {
        return api.post<ParsedRecipe>("/api/parse", { url });
    },

    parseFromImage: async (file: File): Promise<ParsedRecipe> => {
        const image = await resizeImage(file, RECOGNITION_SIZE);
        const base64 = await fileToBase64(image);
        return api.post<ParsedRecipe>("/api/parse/image", {
            base64,
            mimeType: image.type,
        });
    },

    // Фото уменьшаем в браузере и грузим прямо в Cloudinary. Не вышло (Cloudinary недоступен из сети пользователя,
    // старый бэкенд без подписи) — то же уменьшенное фото через сервер
    uploadMedia: async (file: File): Promise<UploadedMedia> => {
        if (!file.type.startsWith("image/")) return uploadThroughServer(file);

        const image = await resizeImage(file, PHOTO_SIZE);
        try {
            return await uploadToCloudinary(image);
        } catch {
            return uploadThroughServer(image);
        }
    },
};
