import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { type Category, TEXT_LIMITS } from '@recipe/common';

import ForwardIcon from '@/shared/assets/icons/icon-forward.svg?react';
import { OutlineButton, RegularButton } from '@/shared/ui/Buttons';
import { runWithLoader } from '@/shared/ui/GlobalLoader';
import { IconPicker } from '@/shared/ui/IconPicker';
import { FieldError, Input } from '@/shared/ui/Input';

import { CATEGORY_ICON_LIST, getCategoryIcon, getCategoryIconName } from '../../config/categoryIcons';
import { useCategories, useCreateCategory, useUpdateCategory } from '../../hooks';

import styles from './CategoryForm.module.scss';

interface CategoryFormProps {
    category?: Category | null;
    // Получает созданную или изменённую категорию
    onSuccess?: (category: Category) => void;
    inline?: boolean;
    // Закрывает шторку с формой: по «Отмене» и сразу после «Сохранить», ждём ответа уже с котиком
    onClose?: () => void;
}

const CategoryForm = (props: CategoryFormProps) => {
    const { category, onSuccess, onClose } = props;
    const { t } = useTranslation(['sections', 'common']);

    const [name, setName] = useState(category?.name ?? '');
    const [iconName, setIconName] = useState<string>(getCategoryIconName(category?.iconName));
    const [isPickerOpen, setIsPickerOpen] = useState(false);

    const { data: categories = [] } = useCategories();
    const { mutate: createInline, mutateAsync: create, isPending, isError } = useCreateCategory();
    const { mutateAsync: update } = useUpdateCategory();

    const trimmedName = name.trim();
    const isDuplicate = categories.some(
        (item) => item.id !== category?.id && item.name.toLowerCase() === trimmedName.toLowerCase()
    );

    const error = isDuplicate
        ? t('categories.form.duplicate')
        : isError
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

        const data = { name: trimmedName, iconName };

        if (props.inline) {
            createInline(data, {
                onSuccess: created => {
                    setName('');
                    setIsPickerOpen(false);
                    setIconName(getCategoryIconName(undefined));
                    onSuccess?.(created);
                },
            });
            return;
        }

        onClose?.();
        void runWithLoader(async () => {
            const saved = category ? await update({ id: category.id, ...data }) : await create(data);
            onSuccess?.(saved);
        }, { errorText: t('categories.form.saveFailed') });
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
                    <div>
                        <input
                            aria-label={t('categories.form.name')}
                            placeholder={t('categories.form.name')}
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
                <IconPicker
                    options={iconOptions}
                    value={iconName}
                    isOpen={isPickerOpen}
                    onChange={handleIconChange}
                />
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
                    maxLength={TEXT_LIMITS.sectionName}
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

export default CategoryForm;
