import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import type { TestProject } from "vitest/node";

declare module "vitest" {
    export interface ProvidedContext {
        databaseUrl: string;
    }
}

const MIGRATIONS = path.resolve(import.meta.dirname, "../../prisma/migrations");

// Настоящий Postgres внутри процесса и в памяти: ставить ничего не нужно, а база разработки не затрагивается.
// Схему собираем из миграций, поэтому заодно проверяется, что они применяются с нуля
export default async function setup(project: TestProject) {
    const db = await PGlite.create();
    const migrations = readdirSync(MIGRATIONS).filter((name) => statSync(path.join(MIGRATIONS, name)).isDirectory()).sort();
    for (const name of migrations) await db.exec(readFileSync(path.join(MIGRATIONS, name, "migration.sql"), "utf-8"));

    const server = new PGLiteSocketServer({ db, port: 0, host: "127.0.0.1" });
    await server.start();

    // PGlite держит одно соединение на всех, поэтому и Prisma открывает одно.
    // pgbouncer=true: без него имена подготовленных запросов из разных файлов тестов пересеклись бы
    project.provide("databaseUrl", `postgresql://postgres:postgres@${server.getServerConn()}/postgres?connection_limit=1&pgbouncer=true&sslmode=disable`);

    return async () => {
        await server.stop();
        await db.close();
    };
}
