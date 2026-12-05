import { z } from 'zod';
import { databaseSettings } from './infrastructure/storage/databaseConfig';

const ConfigSchema = z
    .object({
        HOST: z.string().min(1).default('127.0.0.1'),
        PORT: z.coerce.number().int().min(1).max(65535).default(8787),
        ...databaseSettings,
        REGISTRATION_ENABLED: z
            .enum(['true', 'false'])
            .default('true')
            .transform((value) => value === 'true'),
        MEDIA_DIRECTORY: z.string().min(1).default('./data/uploads'),
        MEDIA_STORAGE: z.enum(['local', 'cloudinary']).default('local'),
        CLOUDINARY_URL: z.string().trim().optional(),
        CLOUDINARY_CLOUD_NAME: z.string().trim().optional(),
        CLOUDINARY_API_KEY: z.string().trim().optional(),
        CLOUDINARY_API_SECRET: z.string().trim().optional(),
        AUTH_PROVIDERS: z
            .string()
            .default('password')
            .transform((value) => value.split(',').map((part) => part.trim()))
            .pipe(z.array(z.enum(['password', 'telegram'])).min(1)),
        JWT_SECRET: z.string().min(32),
        ENCRYPTION_KEY: z.string().min(32).optional(),
        TELEGRAM_BOT_TOKEN: z.string().optional(),
        RBAC_ENABLED: z
            .enum(['true', 'false'])
            .default('false')
            .transform((value) => value === 'true'),
        JOBS_ENABLED: z
            .enum(['true', 'false'])
            .default('false')
            .transform((value) => value === 'true'),
    })
    .refine(
        (config) =>
            !config.AUTH_PROVIDERS.includes('telegram') ||
            Boolean(config.TELEGRAM_BOT_TOKEN?.trim()),
        {
            path: ['TELEGRAM_BOT_TOKEN'],
            message: 'Required when Telegram login is enabled',
        },
    );

type Settings = z.infer<typeof ConfigSchema>;
type CloudinaryCredentials = { cloudName: string; apiKey: string; apiSecret: string };
export type Config = Settings & { cloudinary?: CloudinaryCredentials };

function cloudinaryCredentials(settings: Settings): CloudinaryCredentials | undefined {
    const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET, CLOUDINARY_URL } =
        settings;
    if (CLOUDINARY_CLOUD_NAME && CLOUDINARY_API_KEY && CLOUDINARY_API_SECRET) {
        return {
            cloudName: CLOUDINARY_CLOUD_NAME,
            apiKey: CLOUDINARY_API_KEY,
            apiSecret: CLOUDINARY_API_SECRET,
        };
    }
    if (CLOUDINARY_URL) {
        try {
            const url = new URL(CLOUDINARY_URL);
            if (url.protocol === 'cloudinary:' && url.hostname && url.username && url.password) {
                return {
                    cloudName: url.hostname,
                    apiKey: decodeURIComponent(url.username),
                    apiSecret: decodeURIComponent(url.password),
                };
            }
        } catch {
            return undefined;
        }
    }
}

export function readConfig(env: Record<string, string | undefined>): Config {
    const settings = ConfigSchema.parse(env);
    const cloudinary = cloudinaryCredentials(settings);
    if (settings.MEDIA_STORAGE === 'cloudinary' && !cloudinary) {
        throw new Error(
            'Cloudinary storage requires CLOUDINARY_URL or CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET',
        );
    }
    return { ...settings, cloudinary };
}
