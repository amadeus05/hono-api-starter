import { z } from 'zod';
import { CreateUserSchema } from './UserRequests';

const EmailSchema = z
    .string()
    .trim()
    .email()
    .max(254)
    .transform((value) => value.toLowerCase());

export const LoginSchema = z.object({
    email: EmailSchema,
    password: z.string().min(1).max(128),
});

export const RegisterSchema = CreateUserSchema.merge(LoginSchema).extend({
    password: z.string().min(12).max(128),
});

export const TelegramLoginSchema = z.object({
    initData: z.string().min(1).max(8192),
});

export type LoginDto = z.infer<typeof LoginSchema>;
export type RegisterDto = z.infer<typeof RegisterSchema>;
export type TelegramLoginDto = z.infer<typeof TelegramLoginSchema>;
