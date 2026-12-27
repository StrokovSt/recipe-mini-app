import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

// yt-dlp (github.com/yt-dlp/yt-dlp) — отдельная программа, которая открывает ролики соцсетей. Готовый файл берём из её
// релизов при первой ссылке, поэтому на сервере ничего ставить не нужно. Соцсети меняются, и старая версия перестаёт
// работать, поэтому раз в сутки берём последнюю
const RELEASE_URL = "https://github.com/yt-dlp/yt-dlp/releases/latest/download";
const UPDATE_MS = 24 * 60 * 60 * 1000;
const RELEASE_TIMEOUT = 60_000;
const MAX_OUTPUT_BYTES = 20 * 1024 * 1024;

const COMMON_ARGS = ["--ignore-config", "--no-cache-dir", "--no-warnings", "--no-progress", "--socket-timeout", "15", "--retries", "2"];

const run = promisify(execFile);

// Сборки для Linux две: для обычных систем и для Alpine (musl) из нашего Dockerfile
function getFileName() {
    if (process.platform === "win32") return "yt-dlp.exe";
    if (process.platform === "darwin") return "yt-dlp_macos";

    const { header } = process.report.getReport() as { header: { glibcVersionRuntime?: string } };
    return `yt-dlp_${header.glibcVersionRuntime ? "linux" : "musllinux"}${process.arch === "arm64" ? "_aarch64" : ""}`;
}

async function fetchRelease(name: string) {
    const response = await fetch(`${RELEASE_URL}/${name}`, { signal: AbortSignal.timeout(RELEASE_TIMEOUT) });
    if (!response.ok) throw new Error(`Не удалось скачать ${name}: ${response.status}`);
    return Buffer.from(await response.arrayBuffer());
}

async function install(): Promise<string> {
    const name = getFileName();
    const [file, sums] = await Promise.all([fetchRelease(name), fetchRelease("SHA2-256SUMS")]);

    const expected = sums.toString("utf-8").split("\n").map((line) => line.trim().split(/\s+/)).find(([, fileName]) => fileName === name)?.[0];
    if (createHash("sha256").update(file).digest("hex") !== expected) throw new Error(`Файл ${name} скачался с ошибкой`);

    // Каждая версия в своей папке: прежнюю в это время может выполнять другой импорт
    const folder = await fs.mkdtemp(path.join(os.tmpdir(), "kokoro-yt-dlp-"));
    const program = path.join(folder, name);
    await fs.writeFile(program, file, { mode: 0o755 });
    return program;
}

let program: { path: string; installedAt: number } | null = null;

async function getProgram(): Promise<string> {
    if (program && Date.now() - program.installedAt < UPDATE_MS) return program.path;

    const old = program?.path;
    try {
        program = { path: await install(), installedAt: Date.now() };
        if (old) await fs.rm(path.dirname(old), { recursive: true, force: true }).catch(() => {});
    } catch (error) {
        // Прежняя версия ещё может работать
        if (!program) throw error;
        console.warn("Не удалось обновить yt-dlp:", error instanceof Error ? error.message : error);
    }
    return program.path;
}

// Программе достаются только эти переменные: ключи сервера ей не нужны
const ENV_NAMES = ["PATH", "HOME", "TMPDIR", "TEMP", "TMP", "SYSTEMROOT", "USERPROFILE", "HTTPS_PROXY"];
const getEnv = () => Object.fromEntries(ENV_NAMES.flatMap((name) => (process.env[name] ? [[name, process.env[name]]] : [])));

async function execute(args: string[], timeout: number): Promise<string> {
    const file = await getProgram();

    try {
        const { stdout } = await run(file, [...COMMON_ARGS, ...args], { timeout, maxBuffer: MAX_OUTPUT_BYTES, env: getEnv(), windowsHide: true });
        return stdout;
    } catch (error) {
        const { stderr, killed } = error as { stderr?: string; killed?: boolean };
        const reason = stderr?.split("\n").filter((line) => line.startsWith("ERROR")).pop()?.trim();
        throw new Error(reason ?? (killed ? `yt-dlp не ответил за ${timeout} мс` : `yt-dlp не запустился: ${error instanceof Error ? error.message : error}`));
    }
}

// Запускаем по одному: на бесплатном Render 512 МБ памяти, а каждый запуск занимает около ста
let last: Promise<unknown> = Promise.resolve();

export function runYtDlp(args: string[], timeout: number): Promise<string> {
    const next = last.then(() => execute(args, timeout));
    last = next.catch(() => {});
    return next;
}
