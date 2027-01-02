// «1 февраля». Счёт начинается заново в полночь по UTC: в Америке по местному времени это ещё 31-е
export const formatRenewal = (date: string, language: string) =>
    new Date(date).toLocaleDateString(language, { day: "numeric", month: "long", timeZone: "UTC" });
