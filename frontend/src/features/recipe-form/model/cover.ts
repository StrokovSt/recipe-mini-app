import type { MediaInput } from "@recipe/common";

// В форме обложка — первая картинка в media, видео — первое видео
export { getCover, getVideo } from "@recipe/common";

export const toMedia = (cover: string | null, video?: string | null, existing: MediaInput[] = []): MediaInput[] => [
    ...(cover ? [{ url: cover, type: "image" as const }] : []),
    ...(video ? [{ url: video, type: "video" as const }] : []),
    // Остальные кадры галереи не редактируются в форме.
    ...existing.filter(item => item.type === "image").slice(1).map(({ url, type }) => ({ url, type })),
    ...existing.filter(item => item.type === "video").slice(1).map(({ url, type }) => ({ url, type })),
];
