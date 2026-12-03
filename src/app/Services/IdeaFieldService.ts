import { and, eq, exists, gte, inArray, lte, sql, type SQL } from 'drizzle-orm';
import { AppException } from '../../core/AppException';
import type { AnySqliteDatabase } from '../../core/BaseCrudService';
import { customFields, ideaFieldValues, type FieldValue } from '../../database/schema/customFields';
import { ideas } from '../../database/schema/ideas';
import type { FieldUpdates } from '../Http/Requests/FieldRequests';
import type { IdeaQuery } from '../Http/Requests/IdeaRequests';
import { encodeFieldValue, fieldColumns, FieldService, normalizeFieldText } from './FieldService';

export class IdeaFieldService {
    constructor(
        private readonly db: AnySqliteDatabase,
        private readonly ownerId: number,
    ) {}

    async list(ideaIds: number[]) {
        const rows = await this.db
            .select({
                ideaId: ideaFieldValues.ideaId,
                fieldId: ideaFieldValues.fieldId,
                text: ideaFieldValues.textValue,
                number: ideaFieldValues.numberValue,
                kind: customFields.kind,
            })
            .from(ideaFieldValues)
            .innerJoin(
                customFields,
                and(
                    eq(customFields.id, ideaFieldValues.fieldId),
                    eq(customFields.ownerId, this.ownerId),
                ),
            )
            .where(inArray(ideaFieldValues.ideaId, ideaIds));
        const result = new Map<number, Record<number, FieldValue>>();
        for (const row of rows) {
            const value =
                row.kind === 'boolean'
                    ? row.number === 1
                    : row.kind === 'number'
                      ? row.number
                      : row.text;
            if (value === null) continue;
            const values = result.get(row.ideaId) ?? {};
            values[row.fieldId] = value;
            result.set(row.ideaId, values);
        }
        return result;
    }

    async set(ideaId: number, updates: FieldUpdates) {
        await this.db.transaction(async (db) => {
            const [idea] = await db
                .select({ id: ideas.id })
                .from(ideas)
                .where(and(eq(ideas.id, ideaId), eq(ideas.ownerId, this.ownerId)));
            if (!idea) throw AppException.resourceNotFound();

            if (!updates.length) return;
            const fields = await db
                .select(fieldColumns)
                .from(customFields)
                .where(
                    and(
                        eq(customFields.ownerId, this.ownerId),
                        inArray(
                            customFields.id,
                            updates.map(({ fieldId }) => fieldId),
                        ),
                    ),
                );
            const byId = new Map(fields.map((field) => [field.id, field]));
            const cleared: number[] = [];
            const changed: (typeof ideaFieldValues.$inferInsert)[] = [];
            for (const { fieldId, value } of updates) {
                const field = byId.get(fieldId);
                if (!field) throw AppException.resourceNotFound();
                if (value === null) cleared.push(fieldId);
                else changed.push({ ideaId, fieldId, ...encodeFieldValue(field, value) });
            }
            if (cleared.length) {
                await db
                    .delete(ideaFieldValues)
                    .where(
                        and(
                            eq(ideaFieldValues.ideaId, ideaId),
                            inArray(ideaFieldValues.fieldId, cleared),
                        ),
                    );
            }
            if (changed.length) {
                await db
                    .insert(ideaFieldValues)
                    .values(changed)
                    .onConflictDoUpdate({
                        target: [ideaFieldValues.ideaId, ideaFieldValues.fieldId],
                        set: {
                            textValue: sql`excluded.text_value`,
                            normalizedText: sql`excluded.normalized_text`,
                            numberValue: sql`excluded.number_value`,
                        },
                    });
            }
        });
    }

    async filter({ fieldId, fieldValue, fieldMin, fieldMax }: Partial<IdeaQuery>) {
        if (fieldId === undefined) return;
        const field = await new FieldService(this.db, this.ownerId).findOrFail(fieldId);
        const conditions: SQL[] = [
            eq(ideaFieldValues.ideaId, ideas.id),
            eq(ideaFieldValues.fieldId, field.id),
        ];

        if (fieldValue !== undefined) {
            if (field.kind === 'text' || field.kind === 'link') {
                conditions.push(
                    sql`instr(${ideaFieldValues.normalizedText}, ${normalizeFieldText(fieldValue)}) > 0`,
                );
            } else {
                const value =
                    field.kind === 'boolean' && (fieldValue === 'true' || fieldValue === 'false')
                        ? fieldValue === 'true'
                        : field.kind === 'number'
                          ? Number(fieldValue)
                          : fieldValue;
                const encoded = encodeFieldValue(field, value);
                conditions.push(
                    encoded.numberValue === null
                        ? eq(ideaFieldValues.textValue, encoded.textValue!)
                        : eq(ideaFieldValues.numberValue, encoded.numberValue),
                );
            }
        } else if (fieldMin !== undefined || fieldMax !== undefined) {
            if (field.kind !== 'number' && field.kind !== 'date')
                throw AppException.unprocessable('This field does not support ranges');
            const column =
                field.kind === 'number' ? ideaFieldValues.numberValue : ideaFieldValues.textValue;
            const decode = (value: string) => {
                const encoded = encodeFieldValue(
                    field,
                    field.kind === 'number' ? Number(value) : value,
                );
                return encoded.numberValue ?? encoded.textValue!;
            };
            const minimum = fieldMin === undefined ? undefined : decode(fieldMin);
            const maximum = fieldMax === undefined ? undefined : decode(fieldMax);
            if (minimum !== undefined && maximum !== undefined && minimum > maximum) {
                throw AppException.unprocessable('Minimum must not exceed maximum');
            }
            if (minimum !== undefined) conditions.push(gte(column, minimum));
            if (maximum !== undefined) conditions.push(lte(column, maximum));
        }

        return exists(
            this.db
                .select({ id: ideaFieldValues.fieldId })
                .from(ideaFieldValues)
                .where(and(...conditions)),
        );
    }
}
