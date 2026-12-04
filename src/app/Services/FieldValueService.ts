import { and, eq, exists, gte, inArray, lte, ne, notInArray, sql, type SQL } from 'drizzle-orm';
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core';
import { AppException } from '../../core/AppException';
import type { AnySqliteDatabase } from '../../core/BaseCrudService';
import {
    customFields,
    attachmentFieldValues,
    ideaFieldValues,
    scriptFieldValues,
    type CustomField,
    type FieldValue,
} from '../../database/schema/customFields';
import { ideas, scriptVariants } from '../../database/schema/ideas';
import { ideaAttachments } from '../../database/schema/ideaAttachments';
import type { FieldWriteDto, IdeaFieldChanges } from '../Http/Requests/FieldRequests';
import type { IdeaQuery } from '../Http/Requests/IdeaRequests';
import { encodeFieldValue, fieldColumns, FieldService, normalizeFieldText } from './FieldService';

const valueTables = {
    idea: ideaFieldValues,
    attachment: attachmentFieldValues,
    script: scriptFieldValues,
};
const childTables = { attachment: ideaAttachments, script: scriptVariants };

export class FieldValueService {
    constructor(
        private readonly db: AnySqliteDatabase,
        private readonly ownerId: number,
        private readonly scope: keyof typeof valueTables = 'idea',
    ) {}

    private get table() {
        return valueTables[this.scope];
    }

    async list(recordIds: number[]) {
        const table = this.table;
        if (!recordIds.length) return new Map<number, Record<number, FieldValue>>();
        const rows = await this.db
            .select({
                recordId: table.recordId,
                fieldId: table.fieldId,
                text: table.textValue,
                number: table.numberValue,
                kind: customFields.kind,
            })
            .from(table)
            .innerJoin(
                customFields,
                and(eq(customFields.id, table.fieldId), eq(customFields.ownerId, this.ownerId)),
            )
            .where(inArray(table.recordId, recordIds));
        const result = new Map<number, Record<number, FieldValue>>();
        for (const row of rows) {
            const value =
                row.kind === 'boolean'
                    ? row.number === 1
                    : row.kind === 'number'
                      ? row.number
                      : row.text;
            if (value === null) continue;
            const values = result.get(row.recordId) ?? {};
            values[row.fieldId] = value;
            result.set(row.recordId, values);
        }
        return result;
    }

    async set(
        recordId: number,
        { values: updates, newFields, editedFields, deletedFieldIds }: IdeaFieldChanges,
        parentIdeaId?: number,
    ) {
        const table = this.table;
        await this.db.transaction(async (db) => {
            await this.assertTarget(db, recordId, parentIdeaId);

            const fields = updates.length
                ? await db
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
                      )
                : [];
            const byId = new Map(fields.map((field) => [field.id, field]));
            const cleared: number[] = [];
            const changed: (typeof ideaFieldValues.$inferInsert)[] = [];
            const record = (field: CustomField, value: FieldValue | null) => {
                if (value === null) cleared.push(field.id);
                else
                    changed.push({
                        recordId,
                        fieldId: field.id,
                        ...encodeFieldValue(field, value),
                    });
            };
            for (const { fieldId, value } of updates) {
                const field = byId.get(fieldId);
                if (!field) throw AppException.resourceNotFound();
                record(field, value);
            }
            const catalog = new FieldService(db, this.ownerId);
            for (const id of deletedFieldIds) await catalog.delete(id);
            for (const { fieldId, definition, value } of editedFields) {
                const field = await catalog.findOrFail(fieldId);
                await this.checkDefinitionChange(db, recordId, field, definition);
                record(await catalog.update(fieldId, definition), value);
            }
            for (const { definition, value } of newFields) {
                const field = await catalog.create(definition);
                if (value !== null) record(field, value);
            }
            if (cleared.length) {
                await db
                    .delete(table)
                    .where(and(eq(table.recordId, recordId), inArray(table.fieldId, cleared)));
            }
            if (changed.length) {
                await db
                    .insert(table)
                    .values(changed)
                    .onConflictDoUpdate({
                        target: [table.recordId, table.fieldId],
                        set: {
                            textValue: sql`excluded.text_value`,
                            normalizedText: sql`excluded.normalized_text`,
                            numberValue: sql`excluded.number_value`,
                        },
                    });
            }
        });
    }

    private async assertTarget(db: AnySqliteDatabase, recordId: number, parentIdeaId?: number) {
        const owner = eq(ideas.ownerId, this.ownerId);
        const child = this.scope === 'idea' ? undefined : childTables[this.scope];
        const [target] = child
            ? await db
                  .select({ id: child.id })
                  .from(child)
                  .innerJoin(ideas, eq(ideas.id, child.ideaId))
                  .where(
                      and(
                          owner,
                          eq(child.id, recordId),
                          parentIdeaId === undefined ? undefined : eq(ideas.id, parentIdeaId),
                      ),
                  )
            : await db
                  .select({ id: ideas.id })
                  .from(ideas)
                  .where(and(owner, eq(ideas.id, recordId)));
        if (!target) throw AppException.resourceNotFound();
    }

    private async checkDefinitionChange(
        db: AnySqliteDatabase,
        recordId: number,
        field: CustomField,
        definition: FieldWriteDto,
    ) {
        const changesType = field.kind !== definition.kind;
        if (!changesType && definition.kind !== 'select') return;
        const check = (table: (typeof valueTables)[keyof typeof valueTables]) =>
            db
                .select({ id: table.recordId })
                .from(table)
                .where(
                    and(
                        eq(table.fieldId, field.id),
                        table === this.table ? ne(table.recordId, recordId) : undefined,
                        changesType ? undefined : notInArray(table.textValue, definition.options),
                    ),
                )
                .limit(1);
        const conflicts = await Promise.all(Object.values(valueTables).map(check));
        if (conflicts.some((rows) => rows.length)) {
            throw new AppException(
                'This change conflicts with values on other records',
                409,
                undefined,
                {
                    code: 'FIELD_IN_USE',
                    params: { fieldId: field.id },
                },
            );
        }
    }

    async filter(
        { fieldId, fieldValue, fieldMin, fieldMax }: Partial<IdeaQuery>,
        parentId: SQLiteColumn,
    ) {
        if (fieldId === undefined) return;
        const table = this.table;
        const field = await new FieldService(this.db, this.ownerId).findOrFail(fieldId);
        const conditions: SQL[] = [eq(table.recordId, parentId), eq(table.fieldId, field.id)];

        if (fieldValue !== undefined) {
            if (field.kind === 'text' || field.kind === 'link') {
                conditions.push(
                    sql`instr(${table.normalizedText}, ${normalizeFieldText(fieldValue)}) > 0`,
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
                        ? eq(table.textValue, encoded.textValue!)
                        : eq(table.numberValue, encoded.numberValue),
                );
            }
        } else if (fieldMin !== undefined || fieldMax !== undefined) {
            if (field.kind !== 'number' && field.kind !== 'date')
                throw new AppException('This field does not support ranges', 422, undefined, {
                    code: 'FIELD_RANGE_UNSUPPORTED',
                });
            const column = field.kind === 'number' ? table.numberValue : table.textValue;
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
                throw new AppException('Minimum must not exceed maximum', 422, undefined, {
                    code: 'FIELD_RANGE_INVALID',
                    params: { min: minimum, max: maximum },
                });
            }
            if (minimum !== undefined) conditions.push(gte(column, minimum));
            if (maximum !== undefined) conditions.push(lte(column, maximum));
        }

        return exists(
            this.db
                .select({ id: table.fieldId })
                .from(table)
                .where(and(...conditions)),
        );
    }
}
