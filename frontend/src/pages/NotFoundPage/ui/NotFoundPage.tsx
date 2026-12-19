import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { AppRoute } from "@/app/router";
import { IconButton, OutlineButton, RegularButton } from "@/shared/ui/Buttons";
import { Message } from "@/shared/ui/Message";
import { PageHeader } from "@/shared/ui/PageHeader";
import { BookPage } from "@/widgets/BookPage";

import styles from "./NotFoundPage.module.scss";

// Неверная ссылка: адрес не совпал ни с одной страницей
const NotFoundPage = () => {
    const navigate = useNavigate();
    const { t } = useTranslation(["common", "footer"]);

    return (
        <BookPage
            width="narrow"
            header={
                <PageHeader className={styles.header}>
                    <IconButton
                        icon="back"
                        round
                        className={styles.back}
                        type="button"
                        aria-label={t("back")}
                        onClick={() => navigate(AppRoute.Home)}
                    />
                </PageHeader>
            }
        >
            {/* Сразу предлагаем, куда пойти дальше: в коллекцию или добавить рецепт */}
            <Message
                illustration="lost"
                title={t("notFound.title")}
                text={t("notFound.text")}
                action={
                    <>
                        <RegularButton type="button" label={t("footer:collection")} onClick={() => navigate(AppRoute.Home)} />
                        <OutlineButton type="button" label={t("footer:add")} onClick={() => navigate(AppRoute.AddRecipe)} />
                    </>
                }
            />
        </BookPage>
    );
};

export default NotFoundPage;
