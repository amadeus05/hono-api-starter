export type StoredAttachment = { disk: string; fileName: string; mimeType: string };
export type AttachmentRange = { start: number; end: number };

export interface AttachmentDriver {
    write(file: StoredAttachment, source: AsyncIterable<Uint8Array>): Promise<void>;
    open(
        file: StoredAttachment & { size: number },
        range?: AttachmentRange,
    ): Promise<ReadableStream>;
    remove(file: StoredAttachment): Promise<void>;
}
