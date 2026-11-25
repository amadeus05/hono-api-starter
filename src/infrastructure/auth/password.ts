import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const missingAccountSalt = Buffer.alloc(16);

export async function hashPassword(password: string) {
    const salt = randomBytes(16);
    const hash = (await derive(password, salt, 64)) as Buffer;
    return `${salt.toString('hex')}:${hash.toString('hex')}`;
}

export async function verifyPassword(password: string, stored: string | null | undefined) {
    const parts = stored && /^([a-f0-9]{32}):([a-f0-9]{128})$/.exec(stored);
    const salt = parts ? Buffer.from(parts[1], 'hex') : missingAccountSalt;
    const expected = parts ? Buffer.from(parts[2], 'hex') : Buffer.alloc(64);
    const actual = (await derive(password, salt, 64)) as Buffer;
    return timingSafeEqual(actual, expected) && Boolean(parts);
}
