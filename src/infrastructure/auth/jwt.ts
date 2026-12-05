import { sign, verify } from 'hono/jwt';

const issuer = 'workapier-starter';
const studioSessionIssuer = `${issuer}:studio-session`;
export const studioSessionLifetime = 30 * 24 * 60 * 60;

export function issueToken(id: number, secret: string) {
    return issue(id, secret, issuer, 3600);
}

export function issueStudioSession(id: number, secret: string) {
    return issue(id, secret, studioSessionIssuer, studioSessionLifetime);
}

function issue(id: number, secret: string, iss: string, lifetime: number) {
    const now = Math.floor(Date.now() / 1000);
    return sign({ sub: String(id), iss, iat: now, exp: now + lifetime }, secret, 'HS256');
}

export function verifyToken(token: string, secret: string) {
    return verifySubject(token, secret, issuer);
}

export function verifyStudioSession(token: string, secret: string) {
    return verifySubject(token, secret, studioSessionIssuer);
}

async function verifySubject(token: string, secret: string, expectedIssuer: string) {
    const claims = await verify(token, secret, 'HS256');
    const id = Number(claims.sub);
    if (
        claims.iss !== expectedIssuer ||
        typeof claims.sub !== 'string' ||
        !Number.isSafeInteger(id) ||
        id <= 0 ||
        typeof claims.exp !== 'number'
    ) {
        throw new Error('Invalid session');
    }
    return id;
}
