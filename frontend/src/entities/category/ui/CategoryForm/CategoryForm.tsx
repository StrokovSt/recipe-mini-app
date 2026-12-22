import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { Category } from '@recipe/common';

import ForwardIcon from '@/shared/assets/icons/icon-forward.svg?react';
import { OutlineButton, RegularButton } from '@/shared/ui/Buttons';
import { ErrorMessage } from '@/shared/ui/ErrorMessage';
import { IconPicker } from '@/shared/ui/IconPicker';
import { Input } from '@/shared/ui/Input';

import { CATEGORY_ICON_LIST, getCategoryIcon, getCategoryIconName } from '../../config/categoryIcons';
import { useCategories, useCreateCategory, useUpdateCategory } from '../../hooks';

import styles from './CategoryForm.module.scss';

interface CategoryFormProps {
    category?: Category | null;
    // Получает созданную или изменённую категорию
    onSuccess: (category: Category) => void;
    inline?: boolean;
    onCancel?: () => void;
}

const CategoryForm = (props: CategoryFormProps) => {
    const { category, onSuccess, onCancel } = props;
    const { t } = useTranslation(['sections', 'common']);

    const [name, setName] = useState(category?.name ?? '');
    const [iconName, setIconName] = useState<string>(getCategoryIconName(category?.iconName));
    const [isPickerOpen, setIsPickerOpen] = useState(false);

    const { data: categories = [] } = useCategories();
    const { mutate: create, isPending: isCreating, isError: isCreateError } = useCreateCategory();
    const { mutate: update, isPending: isUpdating, isError: isUpdateError } = useUpdateCategory();

    const trimmedName = name.trim();
    const isDuplicate = categories.some(
        (item) => item.id !== category?.id && item.name.toLowerCase() === trimmedName.toLowerCase()
    );
    const isPending = isCreating || isUpdating;

    const error = isDuplicate
        ? t('categories.form.duplicate')
        : isCreateError || isUpdateError
            ? t('categories.form.saveFailed')
            : undefined;

    const Icon = getCategoryIcon(iconName);
    const iconOptions = CATEGORY_ICON_LIST.map((option) => ({ ...option, label: t(`icons.${option.name}`) }));

    const handleIconChange = (nextIconName: string) => {
        setIconName(nextIconName);
        setIsPickerOpen(false);
    };

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        // Форма может стоять в шторке внутри формы рецепта: React поднимает submit через портал,
        // и без этого вместе с категорией сохранился бы рецепт
        event.stopPropagation();
        if (!trimmedName || isDuplicate || isPending) return;

        if (category) {
            update({ id: category.id, name: trimmedName, iconName }, { onSuccess });
        } else {
            create({ name: trimmedName, iconName }, {
                onSuccess: created => {
                    setName('');
                    setIsPickerOpen(false);
                    setIconName(getCategoryIconName(undefined));
                    onSuccess(created);
                },
            });
        }
    };

    if (props.inline) {
        return (
            <form className={styles.inline} onSubmit={handleSubmit}>
                <div className={styles.entry}>
                    <button
                        type="button"
                        className={styles.iconTrigger}
                        aria-expanded={isPickerOpen}
                        aria-label={t('categories.form.pickIcon')}
                        onClick={() => setIsPickerOpen(!isPickerOpen)}
                    >
                        <Icon />
                    </button>
                    <input
                        aria-label={t('categories.form.name')}
                        placeholder={t('categories.form.name')}
                        value={name}
                        disabled={isPending}
                        onChange={event => setName(event.target.value)}
                    />
                    <button type="submit" disabled={!trimmedName || isDuplicate || isPending}>
                        {t('create.action')} <ForwardIcon aria-hidden />
                    </button>
                </div>
                <IconPicker
                    options={iconOptions}
                    value={iconName}
                    isOpen={isPickerOpen}
                    onChange={handleIconChange}
                />
                {error && <ErrorMessage message={error} />}
            </form>
        );
    }

    return (
        <form className={styles.form} onSubmit={handleSubmit}>
            <div className={styles.row}>
                <button
                    type="button"
                    className={styles.iconTrigger}
                    aria-expanded={isPickerOpen}
                    aria-label={t('categories.form.pickIcon')}
                    onClick={() => setIsPickerOpen((prev) => !prev)}
                >
                    <Icon />
                </button>
                <Input
                    label={t('categories.form.name')}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    error={error}
                />
            </div>

            <IconPicker
                options={iconOptions}
                value={iconName}
                isOpen={isPickerOpen}
                onChange={handleIconChange}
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

export default CategoryForm;
