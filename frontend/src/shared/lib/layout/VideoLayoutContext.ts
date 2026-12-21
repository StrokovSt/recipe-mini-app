import { createContext } from "react";

// При повороте устройства сохраняем дерево с открытым плеером, пока пользователь не закроет его.
export const VideoLayoutContext = createContext<(open: boolean) => void>(() => {});
