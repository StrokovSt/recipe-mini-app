import { getTelegram } from "@/shared/lib/telegram";

// Внутри Telegram цифровое продают только за звёзды, а в приложении из Google Play только через Google:
// окна Paddle там быть не должно
export const canBuy = () => !getTelegram() && import.meta.env.MODE !== "android";
