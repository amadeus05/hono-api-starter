import { z } from 'zod';

export const CreateUserSchema = z.object({
    name: z.string().trim().min(2).max(100),
});

export const UpdateUserSchema = CreateUserSchema.partial().extend({
    mediaId: z.number().int().positive().safe().nullable().optional(),
});
export type UpdateUserDto = z.infer<typeof UpdateUserSchema>;
