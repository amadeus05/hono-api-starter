import { z } from 'zod';

const maxFileBytes = 256 * 1024;
const png = Buffer.from('89504e470d0a1a0a', 'hex');
const jpeg = Buffer.from('ffd8ff', 'hex');

const MediaFileSchema = z
    .instanceof(File)
    .refine((file) => file.size > 0 && file.size <= maxFileBytes, 'Maximum file size is 256 KiB')
    .transform(async (file, ctx) => {
        const bytes = Buffer.from(await file.arrayBuffer());
        const valid =
            (file.type === 'image/png' && bytes.subarray(0, 8).equals(png)) ||
            (file.type === 'image/jpeg' && bytes.subarray(0, 3).equals(jpeg)) ||
            (file.type === 'image/webp' &&
                bytes.subarray(0, 4).toString() === 'RIFF' &&
                bytes.subarray(8, 12).toString() === 'WEBP');
        if (!valid) {
            ctx.addIssue({ code: 'custom', message: 'Expected a PNG, JPEG or WebP image' });
            return z.NEVER;
        }
        return { name: file.name.slice(0, 255), mimeType: file.type, bytes };
    });

export const UploadMediaSchema = z
    .instanceof(FormData)
    .transform((form) => form.getAll('files[]'))
    .pipe(z.array(MediaFileSchema).min(1).max(5));

export type UploadMediaDto = z.infer<typeof UploadMediaSchema>;
