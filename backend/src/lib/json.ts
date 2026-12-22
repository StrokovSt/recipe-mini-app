// Символ NUL попадает в текст при копировании из PDF и старых программ. Postgres его не хранит и отвергает всю запись,
// поэтому выбрасываем его сразу при разборе JSON
export const dropNul = (_key: string, value: unknown) => (typeof value === "string" ? value.split("\0").join("") : value);
