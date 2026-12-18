import { useImportsSync } from "../model/useImportsSync";

// Ничего не рисует: только доводит фоновые импорты до черновиков (см. useImportsSync)
export function ImportsSync() {
    useImportsSync();
    return null;
}
