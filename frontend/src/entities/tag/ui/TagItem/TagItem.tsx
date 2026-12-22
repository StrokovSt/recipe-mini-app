import clsx from 'clsx';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import type { Tag } from '@recipe/common';

import DeleteIcon from '@/shared/assets/icons/icon-delete.svg?react';
import EditIcon from '@/shared/assets/icons/icon-edit.svg?react';
import MoreIcon from '@/shared/assets/icons/icon-more.svg?react';
import { Dropdown } from '@/shared/ui/Dropdown';

import { TAG_COLOR_COUNT } from '../../config/tagColors';

import styles from './TagItem.module.scss';

interface TagItemProps {
    tag: Tag;
    // Куда ведёт плитка
    to: string;
    // Место тега в списке: цвета идут по кругу, соседние плитки всегда разного цвета
    colorIndex: number;
    onEdit: (tag: Tag) => void;
    onDelete: (tag: Tag) => void;
}

// Название открывает рецепты с тегом, «⋯» рядом — действия с ним, как у карточек категорий
const TagItem = (props: TagItemProps) => {
    const { tag, to, colorIndex, onEdit, onDelete } = props;
    const { t } = useTranslation(['sections', 'common']);
    const recipeCount = tag.recipeCount ?? 0;
    const color = styles[`color${colorIndex % TAG_COLOR_COUNT}`];
    const menu = [
        { label: t('common:edit'), icon: <EditIcon />, onClick: () => onEdit(tag) },
        { label: t('common:delete'), icon: <DeleteIcon />, danger: true, onClick: () => onDelete(tag) },
    ];

    return (
        <span className={clsx(styles.chip, color)}>
            <Link to={to} className={styles.link}>
                <span className={styles.hash} aria-hidden>#</span>
                <span className={styles.name}>{tag.name}</span>
                <small>{recipeCount}</small>
            </Link>
            <Dropdown
                trigger={(
                    <button type="button" className={styles.more} aria-label={t('tags.actions', { name: tag.name })}>
                        <MoreIcon aria-hidden />
                    </button>
                )}
                items={menu}
            />
        </span>
    );
};

export default memo(TagItem);
