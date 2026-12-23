import { useTranslation } from "react-i18next";

import { useCategories } from "@/entities/category";
import { formatTelegramId, useMe } from "@/entities/user";
import { getTelegram } from "@/shared/lib/telegram";

import styles from "./UserCard.module.scss";

interface UserCardProps {
    // Данные Телеграма прямо в карточке: на компьютере отдельного списка с ними нет
    detailed?: boolean;
}

// Аватар, имя и сколько всего собрано
export const UserCard = ({ detailed }: UserCardProps) => {
    const { t } = useTranslation(["profile", "menu"]);
    const { data: categories = [] } = useCategories();
    const { data: me } = useMe();
    // Число рецептов приходит с профилем: ради него весь список рецептов не грузим
    const recipeCount = me?.recipeCount ?? 0;

    // В Телеграме имя и фото из Телеграма, на сайте — из аккаунта (Google). Нет имени — гость «Шеф»
    const user = getTelegram()?.initDataUnsafe?.user;
    const name = user?.first_name ?? (me?.name || t("menu:guest"));
    const photo = user?.photo_url ?? me?.image;

    return (
        <div className={styles.identity}>
            <section className={styles.user}>
                {photo ? (
                    <img className={styles.avatar} src={photo} alt="" referrerPolicy="no-referrer" />
                ) : (
                    <span className={styles.avatar} aria-hidden>{name[0]}</span>
                )}
                <h2 className={styles.name}>{name}</h2>
                {user?.username && <p className={styles.username}>@{user.username}</p>}
                {detailed && user && (
                    <p className={styles.username}>
                        {t("info.telegramId")}: {formatTelegramId(user.id)}
                        <br />
                        {t("synced")}
                    </p>
                )}
            </section>

            <div className={styles.stats}>
                <p className={styles.stat}>
                    <span className={styles.value}>{recipeCount}</span>
                    {t("stats.recipes", { count: recipeCount })}
                </p>
                <p className={styles.stat}>
                    <span className={styles.value}>{categories.length}</span>
                    {t("stats.categories", { count: categories.length })}
                </p>
            </div>
        </div>
    );
};
