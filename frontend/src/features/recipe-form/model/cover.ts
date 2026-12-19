import type { MediaInput } from "@recipe/common";

// В форме обложка — первая картинка в media, видео — первое видео
export { getCover, getVideo } from "@recipe/common";

export const toMedia = (cover: string | null, video?: string | null): MediaInput[] => [
    ...(cover ? [{ url: cover, type: "image" as const }] : []),
    ...(video ? [{ url: video, type: "video" as const }] : []),
];
