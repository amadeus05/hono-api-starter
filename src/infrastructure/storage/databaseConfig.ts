import { z } from 'zod';

export const databaseSettings = {
    DB_DRIVER: z.enum(['sqlite', 'turso', 'd1']).default('sqlite'),
    DATABASE_URL: z.string().default('file:./data/starter.sqlite'),
    TURSO_DATABASE_URL: z.string().trim().optional(),
    TURSO_AUTH_TOKEN: z.string().trim().optional(),
};

const databaseSchema = z.object(databaseSettings);
export type DatabaseConfig = z.infer<typeof databaseSchema>;
export const readDatabaseConfig = (env: Record<string, string | undefined>) =>
    databaseSchema.parse(env);
