import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient({ log: [{ emit: "event", level: "query" }] });

// Только в разработке: время каждого запроса к базе, в консоли бэкенда
if (process.env.NODE_ENV === "development") {
    prisma.$on("query", (event) => {
        console.log(`  база ${event.duration} мс: ${event.query.slice(0, 90)}`);
    });
}

export default prisma;
