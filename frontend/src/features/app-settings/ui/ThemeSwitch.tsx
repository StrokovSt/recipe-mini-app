import { SegmentedControl } from "@/shared/ui/SegmentedControl";

import { useThemeSetting } from "../model/useThemeSetting";

// На телефоне и планшете тема выбирается переключателем в одну строку
export const ThemeSwitch = () => <SegmentedControl {...useThemeSetting()} />;
