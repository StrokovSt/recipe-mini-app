import { v2 as cloudinary } from "cloudinary";

cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_SECRET,
});

// Все файлы приложения лежат в этой папке. Удаляются файлы только из неё
export const UPLOAD_FOLDER = "recipes";

// Фото больше 1600 px по длинной стороне не храним: Cloudinary уменьшает его при загрузке, пропорции сохраняются,
// маленькие фото не растягиваются. Браузер уменьшает фото сам, это страховка для старых версий приложения и обложек с сайтов
export const LIMIT_IMAGE_SIZE = { width: 1600, height: 1600, crop: "limit" } as const;

export default cloudinary;
