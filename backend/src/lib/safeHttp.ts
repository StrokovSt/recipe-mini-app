import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, LookupFunction } from "node:net";
import axios, { AxiosRequestConfig } from "axios";

// Запросы по чужим ссылкам (страницы рецептов, картинки, видео, субтитры).
// Сервер не должен ходить во внутреннюю сеть: ни по адресу из ссылки, ни после DNS, ни после переадресации

export const MAX_PAGE_BYTES = 5 * 1024 * 1024;
const MAX_REDIRECTS = 5;

// Локальные, внутренние и служебные сети
const blocked = new BlockList();
const v4 = ["0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8", "169.254.0.0/16", "172.16.0.0/12", "192.0.0.0/24", "192.0.2.0/24", "192.168.0.0/16", "198.18.0.0/15", "198.51.100.0/24", "203.0.113.0/24", "224.0.0.0/3"];
const v6 = ["::/128", "::1/128", "64:ff9b::/96", "100::/64", "2001:db8::/32", "fc00::/7", "fe80::/10", "ff00::/8"];
v4.forEach((range) => blocked.addSubnet(range.split("/")[0], Number(range.split("/")[1]), "ipv4"));
v6.forEach((range) => blocked.addSubnet(range.split("/")[0], Number(range.split("/")[1]), "ipv6"));

export function isPrivateIp(ip: string): boolean {
    const family = isIP(ip);
    if (family === 0) return true;

    // ::ffff:127.0.0.1 — тот же IPv4
    const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i)?.[1];
    if (mapped) return blocked.check(mapped, "ipv4");

    return blocked.check(ip, family === 6 ? "ipv6" : "ipv4");
}

export class BlockedUrlError extends Error {
    constructor(url: string) {
        super(`Адрес недоступен: ${url}`);
        this.name = "BlockedUrlError";
    }
}

// Только http(s), без логина в адресе, без «localhost» и без внутренних IP прямо в ссылке
export function assertPublicUrl(value: string): URL {
    let url: URL;
    try {
        url = new URL(value);
    } catch {
        throw new BlockedUrlError(value);
    }

    const host = url.hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "").toLowerCase();
    const badProtocol = url.protocol !== "http:" && url.protocol !== "https:";
    const local = host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal");
    const privateIp = isIP(host) !== 0 && isPrivateIp(host);

    if (badProtocol || url.username || url.password || !host || local || privateIp) throw new BlockedUrlError(value);
    return url;
}

// IP проверяется после DNS, прямо перед соединением: так не обойти проверку подменой DNS между проверкой и запросом
const safeLookup: LookupFunction = (hostname, options, callback) => {
    dns.lookup(hostname, { ...options, all: true }, (error, addresses) => {
        if (error) return callback(error, "", 0);

        const list = addresses as dns.LookupAddress[];
        const bad = list.find(({ address }) => isPrivateIp(address));
        if (bad || list.length === 0) return callback(new BlockedUrlError(hostname), "", 0);

        if (options.all) return (callback as unknown as (e: null, a: dns.LookupAddress[]) => void)(null, list);
        callback(null, list[0].address, list[0].family);
    });
};

const httpAgent = new http.Agent({ lookup: safeLookup, keepAlive: true });
const httpsAgent = new https.Agent({ lookup: safeLookup, keepAlive: true });

export const safeHttp = axios.create({
    httpAgent,
    httpsAgent,
    // Через прокси lookup не вызывается — проверку обошли бы
    proxy: false,
    maxRedirects: MAX_REDIRECTS,
    maxContentLength: MAX_PAGE_BYTES,
    maxBodyLength: MAX_PAGE_BYTES,
    timeout: 15000,
    // Каждая переадресация проверяется так же, как исходная ссылка
    beforeRedirect: (options: Record<string, unknown>) => {
        const href = typeof options.href === "string" ? options.href : `${options.protocol}//${options.hostname}${options.path ?? ""}`;
        assertPublicUrl(href);
    },
} as AxiosRequestConfig);

safeHttp.interceptors.request.use((config) => {
    assertPublicUrl(axios.getUri(config));
    return config;
});
