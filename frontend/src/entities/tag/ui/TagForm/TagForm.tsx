import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { type Tag, TEXT_LIMITS } from '@recipe/common';

import ForwardIcon from '@/shared/assets/icons/icon-forward.svg?react';
import { OutlineButton, RegularButton } from '@/shared/ui/Buttons';
import { runWithLoader } from '@/shared/ui/GlobalLoader';
import { FieldError, Input } from '@/shared/ui/Input';

import { useCreateTag, useRenameTag, useTags } from '../../hooks';

import styles from './TagForm.module.scss';

interface TagFormProps {
    tag?: Tag | null;
    // Получает созданный или изменённый тег
    onSuccess?: (tag: Tag) => void;
    inline?: boolean;
    // Закрывает шторку с формой: по «Отмене» и сразу после «Сохранить», ждём ответа уже с котиком
    onClose?: () => void;
}

const TagForm = (props: TagFormProps) => {
    const { tag, onSuccess, onClose } = props;
    const { t } = useTranslation(['sections', 'common']);

    const [name, setName] = useState(tag?.name ?? '');

    const { data: tags = [] } = useTags();
    const { mutate: createInline, mutateAsync: create, isPending, isError } = useCreateTag();
    const { mutateAsync: rename } = useRenameTag();

    const trimmedName = name.trim().replace(/^#+/, '');
    const isDuplicate = tags.some(
        (item) => item.id !== tag?.id && item.name.toLowerCase() === trimmedName.toLowerCase()
    );

    const error = isDuplicate
        ? t('tags.form.duplicate')
        : isError
            ? t('tags.form.saveFailed')
            : undefined;

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        // Форма может стоять в шторке внутри формы рецепта: React поднимает submit через портал,
        // и без этого вместе с категорией сохранился бы рецепт
        event.stopPropagation();
        if (!trimmedName || isDuplicate || isPending) return;

        if (props.inline) {
            createInline(trimmedName, {
                onSuccess: created => {
                    setName('');
                    onSuccess?.(created);
                },
            });
            return;
        }

        onClose?.();
        void runWithLoader(async () => {
            const saved = tag ? await rename({ id: tag.id, name: trimmedName }) : await create(trimmedName);
            onSuccess?.(saved);
        }, { errorText: t('tags.form.saveFailed') });
    };

    if (props.inline) {
        return (
            <form className={styles.inline} onSubmit={handleSubmit}>
                <div className={styles.entry}>
                    <span aria-hidden>#</span>
                    <div>
                        <input
                            aria-label={t('tags.form.name')}
                            placeholder={t('tags.form.name')}
                            value={name}
                            maxLength={TEXT_LIMITS.sectionName}
                            disabled={isPending}
                            aria-invalid={!!error}
                            onChange={event => setName(event.target.value)}
                        />
                        <FieldError message={error} />
                    </div>
                    <button type="submit" disabled={!trimmedName || isDuplicate || isPending}>
                        {t('create.action')} <ForwardIcon aria-hidden />
                    </button>
                </div>
            </form>
        );
    }

    return (
        <form className={styles.form} onSubmit={handleSubmit}>
            <Input
                label={t('tags.form.name')}
                value={name}
                maxLength={TEXT_LIMITS.sectionName}
                onChange={(event) => setName(event.target.value)}
                error={error}
            />

            <div className={styles.actions}>
                <OutlineButton type="button" label={t('common:cancel')} onClick={onClose} />
                <RegularButton
                    type="submit"
                    label={t('common:save')}
                    disabled={!trimmedName || isDuplicate || isPending}
                />
            </div>
        </form>
    );
};

export default TagForm;
