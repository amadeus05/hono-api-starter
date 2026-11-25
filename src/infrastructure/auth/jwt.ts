import { sign, verify } from 'hono/jwt';

const issuer = 'workapier-starter';

export function issueToken(id: number, secret: string) {
    const now = Math.floor(Date.now() / 1000);
    return sign({ sub: String(id), iss: issuer, iat: now, exp: now + 3600 }, secret, 'HS256');
}

export async function verifyToken(token: string, secret: string) {
    const claims = await verify(token, secret, 'HS256');
    const id = Number(claims.sub);
    if (
        claims.iss !== issuer ||
        typeof claims.sub !== 'string' ||
        !Number.isSafeInteger(id) ||
        id <= 0 ||
        typeof claims.exp !== 'number'
    ) {
        throw new Error('Invalid session');
    }
    return id;
}
