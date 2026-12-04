import type { FieldValue, Tag } from './Idea.model';

export interface Attachment {
    id: number;
    ideaId: number;
    variantId: number | null;
    name: string;
    note: string;
    mimeType: string;
    size: number;
    createdAt: string;
    url: string;
    downloadUrl: string;
    tags: Tag[];
    fields: Record<number, FieldValue>;
}

export type AttachmentUpdate = Partial<Pick<Attachment, 'name' | 'note' | 'variantId'>>;

export const attachmentTypes = '.png,.jpg,.jpeg,.gif,.webp,.svg,.mp3,.mp4,.webm';
export const attachmentFormatLabel = 'Изображения, SVG, MP3, MP4 и WebM';

const sizeFormat = new Intl.NumberFormat('ru', { maximumFractionDigits: 1 });
const KiB = 1024;
const MiB = KiB * KiB;

export function fileSize(size: number) {
    return size >= MiB
        ? sizeFormat.format(size / MiB) + ' МБ'
        : sizeFormat.format(size / KiB) + ' КБ';
}

export function attachmentFormat(mimeType: string) {
    if (mimeType === 'image/svg+xml') return 'SVG';
    if (mimeType === 'audio/mpeg') return 'MP3';
    return (mimeType.split('/')[1] || 'Файл').toUpperCase();
}
