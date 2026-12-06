import { and, eq, exists } from 'drizzle-orm';
import type { AnySqliteDatabase } from '../../core/BaseCrudService';
import { ideas, scriptVariants } from '../../database/schema/ideas';

export function ideaTarget(
    db: AnySqliteDatabase,
    ownerId: number,
    ideaId: number,
    variantId?: number | null,
) {
    const variant =
        variantId == null
            ? undefined
            : db
                  .select({ id: scriptVariants.id })
                  .from(scriptVariants)
                  .where(and(eq(scriptVariants.id, variantId), eq(scriptVariants.ideaId, ideaId)));
    return db
        .select({ id: ideas.id })
        .from(ideas)
        .where(and(eq(ideas.id, ideaId), eq(ideas.ownerId, ownerId), variant && exists(variant)));
}
