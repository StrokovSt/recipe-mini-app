import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { Tag } from '@recipe/common';

import ForwardIcon from '@/shared/assets/icons/icon-forward.svg?react';
import { OutlineButton, RegularButton } from '@/shared/ui/Buttons';
import { ErrorMessage } from '@/shared/ui/ErrorMessage';
import { Input } from '@/shared/ui/Input';

import { useCreateTag, useRenameTag, useTags } from '../../hooks';

import styles from './TagForm.module.scss';

interface TagFormProps {
    tag?: Tag | null;
    // Получает созданный или изменённый тег
    onSuccess: (tag: Tag) => void;
    inline?: boolean;
    onCancel?: () => void;
}

const TagForm = (props: TagFormProps) => {
    const { tag, onSuccess, onCancel } = props;
    const { t } = useTranslation(['sections', 'common']);

    const [name, setName] = useState(tag?.name ?? '');

    const { data: tags = [] } = useTags();
    const { mutate: create, isPending: isCreating, isError: isCreateError } = useCreateTag();
    const { mutate: rename, isPending: isRenaming, isError: isRenameError } = useRenameTag();

    const trimmedName = name.trim().replace(/^#+/, '');
    const isDuplicate = tags.some(
        (item) => item.id !== tag?.id && item.name.toLowerCase() === trimmedName.toLowerCase()
    );
    const isPending = isCreating || isRenaming;

    const error = isDuplicate
        ? t('tags.form.duplicate')
        : isCreateError || isRenameError
            ? t('tags.form.saveFailed')
            : undefined;

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        // Форма может стоять в шторке внутри формы рецепта: React поднимает submit через портал,
        // и без этого вместе с категорией сохранился бы рецепт
        event.stopPropagation();
        if (!trimmedName || isDuplicate || isPending) return;

        if (tag) {
            rename({ id: tag.id, name: trimmedName }, { onSuccess });
        } else {
            create(trimmedName, {
                onSuccess: created => {
                    setName('');
                    onSuccess(created);
                },
            });
        }
    };

    if (props.inline) {
        return (
            <form className={styles.inline} onSubmit={handleSubmit}>
                <div className={styles.entry}>
                    <span aria-hidden>#</span>
                    <input
                        aria-label={t('tags.form.name')}
                        placeholder={t('tags.form.name')}
                        value={name}
                        disabled={isPending}
                        onChange={event => setName(event.target.value)}
                    />
                    <button type="submit" disabled={!trimmedName || isDuplicate || isPending}>
                        {t('create.action')} <ForwardIcon aria-hidden />
                    </button>
                </div>
                {error && <ErrorMessage message={error} />}
            </form>
        );
    }

    return (
        <form className={styles.form} onSubmit={handleSubmit}>
            <Input
                label={t('tags.form.name')}
                value={name}
                onChange={(event) => setName(event.target.value)}
                error={error}
            />

            <div className={styles.actions}>
                <OutlineButton type="button" label={t('common:cancel')} onClick={onCancel} />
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
