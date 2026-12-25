import { randomUUID } from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { exportJWK, generateKeyPair, SignJWT } from "jose";

// Поддельный сервер входа Telegram (OpenID Connect): те же адреса и настоящие подписи, поэтому проверка токена идёт целиком
interface Person {
    id: number;
    name: string;
}

const codes = new Map<string, Person>();
export const lastTokenRequest = { authorization: "", body: "" };

// Человек подтвердил вход в Telegram: код, с которым он вернётся на сайт
export function approveLogin(person: Person) {
    const code = randomUUID();
    codes.set(code, person);
    return code;
}

export async function startTelegramLogin(): Promise<string> {
    const { publicKey, privateKey } = await generateKeyPair("RS256");
    const jwk = { ...(await exportJWK(publicKey)), kid: "1", alg: "RS256", use: "sig" };
    let issuer = "";

    const server = http.createServer(async (req, res) => {
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk as Buffer);
        const send = (body: unknown, status = 200) => {
            res.writeHead(status, { "Content-Type": "application/json" });
            res.end(JSON.stringify(body));
        };

        if (req.url === "/.well-known/openid-configuration") {
            return send({
                issuer,
                authorization_endpoint: `${issuer}/auth`,
                token_endpoint: `${issuer}/token`,
                jwks_uri: `${issuer}/jwks`,
                id_token_signing_alg_values_supported: ["RS256"],
            });
        }
        if (req.url === "/jwks") return send({ keys: [jwk] });

        lastTokenRequest.authorization = req.headers.authorization ?? "";
        lastTokenRequest.body = Buffer.concat(chunks).toString("utf-8");
        const code = new URLSearchParams(lastTokenRequest.body).get("code") ?? "";
        const person = codes.get(code);
        codes.delete(code);
        if (!person) return send({ error: "invalid_grant" }, 400);

        const idToken = await new SignJWT({ id: person.id, name: person.name, picture: "https://t.me/i/a.jpg" })
            .setProtectedHeader({ alg: "RS256", kid: "1" })
            .setIssuer(issuer)
            .setAudience("100")
            // sub у Telegram — другое, длинное число
            .setSubject(`99900${person.id}`)
            .setIssuedAt()
            .setExpirationTime("1h")
            .sign(privateKey);
        send({ access_token: "a", token_type: "Bearer", expires_in: 3600, id_token: idToken });
    });

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    server.unref();
    issuer = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    return issuer;
}
