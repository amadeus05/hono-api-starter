import { z } from 'zod';

const ConfigSchema = z
    .object({
        HOST: z.string().min(1).default('127.0.0.1'),
        PORT: z.coerce.number().int().min(1).max(65535).default(8787),
        DATABASE_URL: z.string().default('file:./data/starter.sqlite'),
        MEDIA_DIRECTORY: z.string().min(1).default('./data/uploads'),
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

export type Config = z.infer<typeof ConfigSchema>;

export function readConfig(env: Record<string, string | undefined>): Config {
    return ConfigSchema.parse(env);
}
