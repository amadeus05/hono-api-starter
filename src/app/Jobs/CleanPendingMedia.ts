import { z } from 'zod';
import type { MediaService } from '../Services/MediaService';

export const cleanPendingMedia = 'clean-pending-media';
const PayloadSchema = z.object({ olderThanHours: z.number().int().positive() });

export function createCleanPendingMedia(media: MediaService) {
    return async (payload: unknown) => {
        const { olderThanHours } = PayloadSchema.parse(payload);
        const cutoff = new Date(Date.now() - olderThanHours * 3_600_000);
        while ((await media.cleanOrphans(cutoff)) > 0) {
            // Удаляем следующую пачку до исчерпания выборки.
        }
    };
}
