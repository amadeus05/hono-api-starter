import { z } from 'zod';

const fileName = z
    .string()
    .trim()
    .min(1)
    .max(180)
    .regex(/^[^\x00-\x1f\x7f/\\]+$/);
const note = z.string().trim().max(1_000);
const variantId = z.number().int().positive().safe();
export const AttachmentParamsSchema = z.object({
    attachmentId: z.coerce.number().int().positive().safe(),
});

export const AttachmentUploadSchema = z.object({
    name: fileName,
    variantId: z.coerce.number().int().positive().safe().optional(),
});

export const AttachmentUpdateSchema = z
    .object({
        name: fileName.optional(),
        note: note.optional(),
        variantId: variantId.nullable().optional(),
    })
    .refine((value) => Object.keys(value).length > 0, {
        message: 'Provide a file name, note, or scenario',
        params: { errorCode: 'ATTACHMENT_UPDATE_EMPTY' },
    });

export type AttachmentUpload = z.infer<typeof AttachmentUploadSchema>;
export type AttachmentUpdate = z.infer<typeof AttachmentUpdateSchema>;
