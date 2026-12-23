import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";

import { AppRoute } from "@/app/router";
import { useMe } from "@/entities/user";
import { signOut } from "@/features/auth";
import { startOnboarding } from "@/features/onboarding";
import ChevronIcon from "@/shared/assets/icons/icon-chevron-right.svg?react";
import HelpIcon from "@/shared/assets/icons/icon-help.svg?react";
import InfoIcon from "@/shared/assets/icons/icon-info.svg?react";
import InstallIcon from "@/shared/assets/icons/icon-install.svg?react";
import SettingsIcon from "@/shared/assets/icons/icon-settings.svg?react";
import SignOutIcon from "@/shared/assets/icons/icon-sign-out.svg?react";
import UserIcon from "@/shared/assets/icons/icon-user.svg?react";
import { promptInstall, useInstallMode } from "@/shared/lib/pwa";
import { getTelegram } from "@/shared/lib/telegram";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { Dropdown } from "@/shared/ui/Dropdown";
import { runWithLoader } from "@/shared/ui/GlobalLoader";
import { Modal } from "@/shared/ui/Modal";

import styles from "./AppMenu.module.scss";

type AppMenuProps =
    | { desktop: true; isOpen?: never; onClose?: never }
    | { desktop?: false; isOpen: boolean; onClose: () => void };

interface MenuItem {
    to: AppRoute;
    icon: ReactNode;
    title: string;
    hint: string;
}

export function AppMenu(props: AppMenuProps) {
    const { isOpen = false, onClose } = props;
    // Фото не загрузилось (ссылка Google устарела, нет сети) — вместо битой картинки буква имени
    const [failedPhoto, setFailedPhoto] = useState<string>();
    const { t } = useTranslation(["menu", "profile"]);
    const installMode = useInstallMode();
    const [isIosHintOpen, setIsIosHintOpen] = useState(false);
    const navigate = useNavigate();

    const menuItems: MenuItem[] = [
        { to: AppRoute.Profile, icon: <UserIcon />, title: t("profile.title"), hint: t("profile.hint") },
        { to: AppRoute.Settings, icon: <SettingsIcon />, title: t("settings.title"), hint: t("settings.hint") },
        { to: AppRoute.About, icon: <InfoIcon />, title: t("about.title"), hint: t("about.hint") },
    ];

    // На компьютере профиль и настройки — одна страница, поэтому и пункт один
    const [profileItem, , ...otherItems] = menuItems;
    const desktopItems = [{ ...profileItem, title: t("account") }, ...otherItems];

    const { data: me } = useMe();

    // В Телеграме имя и фото из Телеграма, на сайте — из аккаунта (Google). Нет имени — гость «Шеф»
    const user = getTelegram()?.initDataUnsafe?.user;
    const name = user?.first_name ?? (me?.name || t("guest"));
    const photo = user?.photo_url ?? me?.image;

    // На iPhone нет системного окна установки: закрываем меню и показываем, где эта кнопка в Safari
    const handleInstall = () => {
        onClose?.();
        if (installMode === "ios") setIsIosHintOpen(true);
        else promptInstall();
    };

    // Обучение идёт на главной: переходим туда (replace — из открытой шторки) и запускаем заново
    const handleHelp = () => {
        onClose?.();
        navigate(AppRoute.Home, { replace: !props.desktop });
        startOnboarding();
    };

    // В мини-аппе Телеграма сессии нет, выходить неоткуда
    const canSignOut = !getTelegram()?.initData;
    const handleSignOut = () => {
        onClose?.();
        void runWithLoader(signOut);
    };

    return (
        <>
            {props.desktop ? (
                <Dropdown
                    trigger={
                        <button
                            className={styles.profile}
                            type="button"
                            aria-label={t("open")}
                            data-onboarding="menu"
                        >
                            {photo && photo !== failedPhoto ? (
                                <img src={photo} alt="" referrerPolicy="no-referrer" onError={() => setFailedPhoto(photo)} />
                            ) : (
                                name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase()
                            )}
                        </button>
                    }
                    items={[
                        ...desktopItems.map(({ title, icon, to }) => ({ label: title, icon, onClick: () => navigate(to) })),
                        { label: t("help.title"), icon: <HelpIcon />, onClick: handleHelp },
                        ...(installMode ? [{ label: t("install.title"), icon: <InstallIcon />, onClick: handleInstall }] : []),
                        ...(canSignOut ? [{ label: t("profile:signOut"), icon: <SignOutIcon />, onClick: handleSignOut }] : []),
                    ]}
                />
            ) : (
                <BottomSheet
                    isOpen={isOpen}
                    onClose={props.onClose}
                    header={
                        <article className={styles.greeting}>
                            {photo && photo !== failedPhoto ? (
                                <img className={styles.avatar} src={photo} alt="" referrerPolicy="no-referrer" onError={() => setFailedPhoto(photo)} />
                            ) : (
                                <span className={styles.avatar} aria-hidden>{name[0]}</span>
                            )}
                            <div>
                                <h2 className={styles.title}>{name}</h2>
                                <p className={styles.subtitle}>{t("subtitle")}</p>
                            </div>
                        </article>
                    }
                >

                    <nav className={styles.list}>
                        {menuItems.map((item) => (
                            <Link key={item.to} to={item.to} replace className={styles.link} onClick={onClose}>
                                <span className={styles.icon}>{item.icon}</span>
                                <span className={styles.text}>
                                    <span className={styles.linkTitle}>{item.title}</span>
                                    <span className={styles.linkHint}>{item.hint}</span>
                                </span>
                                <ChevronIcon className={styles.chevron} />
                            </Link>
                        ))}

                        <button type="button" className={styles.link} onClick={handleHelp}>
                            <span className={styles.icon}><HelpIcon /></span>
                            <span className={styles.text}>
                                <span className={styles.linkTitle}>{t("help.title")}</span>
                                <span className={styles.linkHint}>{t("help.hint")}</span>
                            </span>
                            <ChevronIcon className={styles.chevron} />
                        </button>

                        {installMode && (
                            <button type="button" className={styles.link} onClick={handleInstall}>
                                <span className={styles.icon}><InstallIcon /></span>
                                <span className={styles.text}>
                                    <span className={styles.linkTitle}>{t("install.title")}</span>
                                    <span className={styles.linkHint}>{t("install.hint")}</span>
                                </span>
                                <ChevronIcon className={styles.chevron} />
                            </button>
                        )}

                        {canSignOut && (
                            <button type="button" className={styles.link} onClick={handleSignOut}>
                                <span className={styles.icon}><SignOutIcon /></span>
                                <span className={styles.text}>
                                    <span className={styles.linkTitle}>{t("profile:signOut")}</span>
                                </span>
                            </button>
                        )}
                    </nav>
                </BottomSheet>
            )}

            <Modal isOpen={isIosHintOpen} onClose={() => setIsIosHintOpen(false)} title={t("install.iosTitle")}>
                <p>{t("install.iosText")}</p>
            </Modal>
        </>
    );
}
