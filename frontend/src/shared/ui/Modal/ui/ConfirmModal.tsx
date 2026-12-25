import { useTranslation } from "react-i18next";

import { OutlineButton, RegularButton } from "@/shared/ui/Buttons";

import { Modal } from "./LazyModal";

import styles from "./Modal.module.scss";

interface ConfirmModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: () => void;
    title: string;
    text?: string;
    confirmLabel?: string;
    // Красная кнопка: действие что-то удаляет безвозвратно
    isDangerous?: boolean;
}

// Подтверждение важного действия: «Вы уверены?». Ответа сервера окно не ждёт: закройте его в onConfirm
// и запустите действие через runWithLoader
export const ConfirmModal = (props: ConfirmModalProps) => {
    const { t } = useTranslation();
    const { isOpen, onClose, onConfirm, title, text, confirmLabel = t("delete"), isDangerous = true } = props;

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={title}
            footer={
                <>
                    <OutlineButton label={t("cancel")} onClick={onClose} />
                    <RegularButton
                        label={confirmLabel}
                        className={isDangerous ? styles.danger : undefined}
                        onClick={onConfirm}
                    />
                </>
            }
        >
            {text && <p>{text}</p>}
        </Modal>
    );
};
