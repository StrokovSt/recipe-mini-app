import { getAnimations } from "@/shared/lib/animations";

// Плавно поднимает страницу к началу. На планшете прокручивается не она, а список внутри (data-page-scroll)
export const scrollPageToTop = () => {
    const page = document.querySelector("[data-page-scroll]") ?? document.querySelector("main");
    page?.scrollTo({ top: 0, behavior: getAnimations() ? "smooth" : "auto" });
};
