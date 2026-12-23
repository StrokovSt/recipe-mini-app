import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useUpdateSettings } from "@/entities/user";
import { getAnimations, setAnimations } from "@/shared/lib/animations";
import { Switch } from "@/shared/ui/Switch";

// Тумблер анимаций интерфейса, выбор сохраняется в профиль
export const AnimationsSwitch = ({ className }: { className?: string }) => {
    const { t } = useTranslation("settings");
    const [isOn, setIsOn] = useState(getAnimations);
    const { mutate: updateSettings } = useUpdateSettings();

    const handleChange = (enabled: boolean) => {
        setAnimations(enabled);
        setIsOn(enabled);
        updateSettings({ animations: enabled });
    };

    return (
        <Switch
            className={className}
            label={t("motion.animations")}
            description={isOn ? t("motion.on") : t("motion.off")}
            checked={isOn}
            onChange={handleChange}
        />
    );
};
