import { z } from 'zod';

const id = z.number().int().positive().safe();
const paramId = z.coerce.number().int().positive().safe();
export const CreateAnimationSchema = z.object({
    label: z.string().trim().min(1).max(120),
    variantId: id.nullable().optional(),
});
export const AnimationParamsSchema = z.object({ animationId: paramId });
export const AnimationVersionParamsSchema = AnimationParamsSchema.extend({ versionId: paramId });
export const UploadAnimationSchema = z.object({
    name: z
        .string()
        .trim()
        .min(1)
        .max(180)
        .regex(/^[^\x00-\x1f\x7f/\\]+\.html?$/i),
    note: z.string().trim().max(1000).default(''),
});
export type CreateAnimation = z.infer<typeof CreateAnimationSchema>;
export type UploadAnimation = z.infer<typeof UploadAnimationSchema>;
