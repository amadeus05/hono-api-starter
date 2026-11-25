/**
 * Core Encryption Service (Web Crypto API)
 *
 * Обеспечивает шифрование и дешифрование конфиденциальных данных (токены ботов, API ключи)
 * с использованием AES-256-GCM.
 *
 * Полностью совместимо с Cloudflare Workers (V8 Isolate) и Node.js 18+.
 *
 * Формат зашифрованной строки:
 * enc:v1:<iv_base64>:<ciphertext_base64>
 */

const PREFIX = 'enc:v1:';

function arrayBufferToBase64(buffer: ArrayBuffer | Uint8Array): string {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
}

function base64ToArrayBuffer(base64: string) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

/**
 * Получает криптографический ключ AES-256 (32 байта) из переданного секрета или мастер-ключа.
 * Использует SHA-256 для нормализации строки произвольной длины до 256 бит.
 */
async function deriveAesKey(secret: string): Promise<CryptoKey> {
    const enc = new TextEncoder();
    const keyData = await crypto.subtle.digest('SHA-256', enc.encode(secret));

    return crypto.subtle.importKey('raw', keyData, { name: 'AES-GCM' }, false, [
        'encrypt',
        'decrypt',
    ]);
}

export class EncryptionService {
    private readonly defaultSecret: string;

    constructor(defaultSecret: string) {
        this.defaultSecret = defaultSecret;
    }

    /**
     * Проверяет, зашифрована ли строка нашим сервисом.
     */
    isEncrypted(value: unknown): boolean {
        return typeof value === 'string' && value.startsWith(PREFIX);
    }

    /**
     * Шифрует открытый текст с использованием AES-256-GCM.
     * Для каждой операции генерируется уникальный IV (12 байт).
     *
     * @param plainText Исходная строка (например, токен телеграм-бота)
     * @param customSecret Опциональный кастомный мастер-ключ
     * @returns Зашифрованная строка в формате enc:v1:<iv>:<ciphertext>
     */
    async encrypt(plainText: string, customSecret?: string): Promise<string> {
        if (!plainText) {
            return plainText;
        }

        const secret = customSecret || this.defaultSecret;
        const key = await deriveAesKey(secret);

        // Рекомендуемый размер IV для AES-GCM — 12 байт (96 бит)
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const encodedData = new TextEncoder().encode(plainText);

        const ciphertextBuffer = await crypto.subtle.encrypt(
            {
                name: 'AES-GCM',
                iv: iv,
            },
            key,
            encodedData,
        );

        const ivBase64 = arrayBufferToBase64(iv);
        const ciphertextBase64 = arrayBufferToBase64(ciphertextBuffer);

        return `${PREFIX}${ivBase64}:${ciphertextBase64}`;
    }

    /**
     * Расшифровывает зашифрованную строку.
     * Если строка не зашифрована (не содержит префикс enc:v1:), возвращает её как есть.
     *
     * @param encryptedText Зашифрованная строка
     * @param customSecret Опциональный кастомный мастер-ключ
     * @returns Исходный открытый текст
     */
    async decrypt(encryptedText: string, customSecret?: string): Promise<string> {
        if (!encryptedText || !this.isEncrypted(encryptedText)) {
            return encryptedText;
        }

        const secret = customSecret || this.defaultSecret;
        const key = await deriveAesKey(secret);

        const payload = encryptedText.slice(PREFIX.length);
        const parts = payload.split(':');

        if (parts.length !== 2) {
            throw new Error('Invalid encrypted payload format');
        }

        const [ivBase64, ciphertextBase64] = parts;
        const iv = base64ToArrayBuffer(ivBase64);
        const ciphertext = base64ToArrayBuffer(ciphertextBase64);

        try {
            const decryptedBuffer = await crypto.subtle.decrypt(
                {
                    name: 'AES-GCM',
                    iv: iv,
                },
                key,
                ciphertext,
            );

            return new TextDecoder().decode(decryptedBuffer);
        } catch {
            throw new Error('Decryption failed: invalid key or corrupted data');
        }
    }

    /**
     * Маскирует конфиденциальное значение для безопасного отображения в UI или логах.
     * Пример: '1234567890:ABCdefGHI' -> '123456...GHI'
     */
    mask(plainText: string, visibleStart = 6, visibleEnd = 4): string {
        if (!plainText || plainText.length <= visibleStart + visibleEnd) {
            return '********';
        }
        return `${plainText.slice(0, visibleStart)}...${plainText.slice(-visibleEnd)}`;
    }
}
