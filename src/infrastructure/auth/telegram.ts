export interface TelegramUser {
    id: number;
    first_name: string;
    last_name?: string;
    username?: string;
    language_code?: string;
    is_premium?: boolean;
    allows_write_to_pm?: boolean;
}

export interface ValidatedTelegramData {
    user: TelegramUser;
    auth_date: number;
    query_id?: string;
    hash: string;
    [key: string]: any;
}

/**
 * Валидация initData от Telegram Mini App с использованием нативного Web Crypto API.
 * Полностью совместимо с Cloudflare Workers, Node.js 18+ и V8 Isolate.
 *
 * @param initData Сырая строка window.Telegram.WebApp.initData
 * @param botToken Токен телеграм-бота
 * @param maxAgeSec Допустимый возраст подписи в секундах (по умолчанию 24 часа = 86400с)
 */
export async function validateTelegramInitData(
    initData: string,
    botToken: string,
    maxAgeSec: number = 86400,
): Promise<ValidatedTelegramData | null> {
    if (!initData || !botToken) return null;

    try {
        const params = new URLSearchParams(initData);
        const hash = params.get('hash');
        if (!hash || !/^[a-f0-9]{64}$/.test(hash)) return null;
        if (new Set(params.keys()).size !== [...params.keys()].length) return null;

        // Удаляем hash из списка параметров перед проверкой сигнатуры
        params.delete('hash');

        // Сортируем параметры в алфавитном порядке и формируем data_check_string
        const entries: string[] = [];
        const parsedData: Record<string, any> = {};

        Array.from(params.entries())
            .sort(([a], [b]) => a.localeCompare(b))
            .forEach(([key, value]) => {
                entries.push(`${key}=${value}`);
                if (key === 'user') {
                    try {
                        parsedData[key] = JSON.parse(value);
                    } catch {
                        parsedData[key] = value;
                    }
                } else if (key === 'auth_date') {
                    parsedData[key] = Number(value);
                } else {
                    parsedData[key] = value;
                }
            });

        const dataCheckString = entries.join('\n');

        // 1. Секретный ключ = HMAC-SHA256("WebAppData", botToken)
        const encoder = new TextEncoder();
        const secretKeyMaterial = await crypto.subtle.importKey(
            'raw',
            encoder.encode('WebAppData'),
            { name: 'HMAC', hash: 'SHA-256' },
            false,
            ['sign'],
        );
        const secretKey = await crypto.subtle.sign(
            'HMAC',
            secretKeyMaterial,
            encoder.encode(botToken),
        );

        // 2. Вычисляем HMAC-SHA256(secretKey, dataCheckString)
        const dataKeyMaterial = await crypto.subtle.importKey(
            'raw',
            secretKey,
            { name: 'HMAC', hash: 'SHA-256' },
            false,
            ['sign'],
        );
        const signature = await crypto.subtle.sign(
            'HMAC',
            dataKeyMaterial,
            encoder.encode(dataCheckString),
        );

        // Переводим сигнатуру в hex-строку
        const hexHash = Array.from(new Uint8Array(signature))
            .map((b) => b.toString(16).padStart(2, '0'))
            .join('');

        // Сравниваем вычисленный хеш с переданным
        if (hexHash !== hash) {
            return null;
        }

        // 3. Защита от Replay-атак: проверяем свежесть auth_date
        if (maxAgeSec > 0 && parsedData.auth_date) {
            const now = Math.floor(Date.now() / 1000);
            if (
                !Number.isSafeInteger(parsedData.auth_date) ||
                parsedData.auth_date > now + 30 ||
                now - parsedData.auth_date > maxAgeSec
            ) {
                return null;
            }
        }

        if (!parsedData.auth_date || !parsedData.user) {
            return null;
        }

        return {
            ...parsedData,
            auth_date: parsedData.auth_date,
            hash,
            user: parsedData.user as TelegramUser,
        };
    } catch {
        return null;
    }
}
