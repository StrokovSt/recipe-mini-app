import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import svgr from "vite-plugin-svgr";
import { resolve } from "path";

// Встраивает общий CSS прямо в index.html. Отдельный файл стилей блокирует отрисовку
// и на медленной сети качается вместе с JS, а встроенный приходит сразу с HTML
const inlineEntryCss = (): Plugin => ({
  name: "inline-entry-css",
  apply: "build",
  enforce: "post",
  generateBundle(_, bundle) {
    const html = bundle["index.html"];
    if (html?.type !== "asset") return;

    let source = String(html.source);
    for (const [fileName, file] of Object.entries(bundle)) {
      const link = `<link rel="stylesheet" crossorigin href="/${fileName}">`;
      if (file.type !== "asset" || !source.includes(link)) continue;

      source = source.replace(link, `<style>${file.source}</style>`);
      // Вложенные import() обходят зависимости до входного файла. Не оставляем им
      // ссылку на уже встроенный CSS, иначе Vite попытается загрузить его повторно.
      for (const chunk of Object.values(bundle)) {
        if (chunk.type === "chunk") chunk.viteMetadata?.importedCss.delete(fileName);
      }
      delete bundle[fileName];
    }
    html.source = source;
  },
});

const MONTH = 60 * 60 * 24 * 30;

// Service worker: код приложения хранится на устройстве (повторный запуск без сети и почти мгновенно),
// рецепты и фото, которые уже открывали, видны офлайн. Регистрация в shared/lib/pwa
const pwa = (disable: boolean) => VitePWA({
  disable,
  injectRegister: false,
  registerType: "autoUpdate",
  // Манифест свой, в public/manifest.webmanifest
  manifest: false,
  workbox: {
    // Шрифты, картинки и видео сюда не входят: качаются только те, что реально понадобились (ниже)
    globPatterns: ["**/*.{js,css,html,ico}"],
    // Словари 13 языков (~270 КБ) заранее не качаем: на устройство попадает только тот язык, который открыли (ниже).
    // Английский — запасной язык, русский — у большинства пользователей: их кладём сразу
    globIgnores: ["**/dict-!(en|ru)-*.js"],
    navigateFallback: "index.html",
    // Документы из public — отдельные страницы, приложение их не открывает
    navigateFallbackDenylist: [/^\/api\//, /^\/(en\/)?(privacy|terms|refund)\.html/],
    // Новая версия берёт управление сразу, без перезагрузки: человек увидит её при следующем запуске
    skipWaiting: true,
    clientsClaim: true,
    cleanupOutdatedCaches: true,
    runtimeCaching: [
      {
        // Данные: всегда свежие из сети, без сети — последний сохранённый ответ. Вход (/api/auth) мимо service worker
        urlPattern: ({ url, request }) =>
          request.method === "GET" && url.pathname.startsWith("/api/") && !url.pathname.startsWith("/api/auth/"),
        handler: "NetworkFirst",
        options: {
          cacheName: "api",
          expiration: { maxEntries: 200, maxAgeSeconds: MONTH },
          cacheableResponse: { statuses: [200] },
        },
      },
      {
        // Фото рецептов не меняются по одному адресу, поэтому сначала берём с устройства
        urlPattern: ({ url }) => url.hostname === "res.cloudinary.com" || url.hostname === "i.pinimg.com",
        handler: "CacheFirst",
        options: {
          cacheName: "photos",
          expiration: { maxEntries: 150, maxAgeSeconds: MONTH, purgeOnQuotaError: true },
          cacheableResponse: { statuses: [0, 200] },
        },
      },
      {
        // Словарь языка: имя файла меняется с каждой версией, поэтому один раз скачанный можно брать с устройства
        urlPattern: ({ url, sameOrigin }) => sameOrigin && /\/assets\/dict-[\w-]+\.js$/.test(url.pathname),
        handler: "CacheFirst",
        options: {
          cacheName: "dictionaries",
          expiration: { maxEntries: 30, maxAgeSeconds: MONTH },
          cacheableResponse: { statuses: [200] },
        },
      },
      {
        urlPattern: ({ request, sameOrigin }) => sameOrigin && ["font", "image"].includes(request.destination),
        handler: "CacheFirst",
        options: {
          cacheName: "assets",
          expiration: { maxEntries: 100, maxAgeSeconds: MONTH },
        },
      },
    ],
  },
});

export default defineConfig(({ mode }) => ({
  build: {
    rollupOptions: {
      output: {
        // Объединяем мелкие общие модули, чтобы не ставить иконки и кнопки в очередь за сетью.
        experimentalMinChunkSize: 12_000,
        // Приложение всегда использует все словари выбранного языка. Один запрос на язык.
        manualChunks(id) {
          const locale = id.match(/\/i18n\/locales\/([^/]+)\/[^/]+\.json$/)?.[1];
          if (locale) return `dict-${locale}`;
        },
      },
    },
  },
  plugins: [svgr({
    svgrOptions: {
      // Все настройки здесь, поиск .svgrrc для каждой иконки не нужен.
      runtimeConfig: false,
      plugins: ["@svgr/plugin-svgo", "@svgr/plugin-jsx"],
      svgoConfig: { plugins: [{ name: "preset-default", params: { overrides: { removeViewBox: false } } }, "prefixIds"] },
    },
  }), react(), inlineEntryCss(), pwa(mode === "android")],
  css: {
    devSourcemap: true,
    // В проекте нет внешнего конфига PostCSS. Пропускаем его поиск при первом запросе HTML.
    postcss: {},
  },
  server: {
    // Подготовим модули частых точек входа ещё до первого открытия вкладки.
    warmup: {
      clientFiles: ["./src/main.tsx", "./src/pages/HomePage/ui/HomePage.tsx", "./src/pages/SectionsPage/ui/SectionsPage.tsx"],
    },
    // Доступ с других устройств в локальной сети (телефон): http://<IP компьютера>:5173
    host: true,
    proxy: {
      // Host не подменяем: по нему бэкенд отличает телефон по Wi-Fi от localhost (DEV_USER_ID)
      "/api": { target: "http://localhost:3000", changeOrigin: false },
    },
  },
  resolve: {
    alias: {
      "@": resolve(__dirname, "./src"),
    },
  },
}));
