import { and, eq, exists, gte, lte, notExists, sql, type SQL } from 'drizzle-orm';
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core';
import { AppException } from '../../core/AppException';
import type { BatchItem } from 'drizzle-orm/batch';
import type { AnySqliteDatabase } from '../../core/BaseCrudService';
import {
    customFields,
    type CustomField,
    type FieldValue,
} from '../../database/schema/customFields';
import { ideas, scriptVariants } from '../../database/schema/ideas';
import { ideaAttachments } from '../../database/schema/ideaAttachments';
import type { IdeaFieldChanges } from '../Http/Requests/FieldRequests';
import type { IdeaQuery } from '../Http/Requests/IdeaRequests';
import {
    definitionCheck,
    duplicateFieldName,
    encodeFieldValue,
    FieldService,
    findFieldOption,
    normalizeFieldText,
    prepareOptions,
    valueTables,
} from './FieldService';
import { assertWrite, atomicWrite, idsIn, isDatabaseError } from '../../database/atomicWrite';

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
            .where(idsIn(table.recordId, recordIds));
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
        { values, newFields, editedFields, deletedFieldIds }: IdeaFieldChanges,
        parentIdeaId?: number,
    ) {
        const target = this.target(recordId, parentIdeaId);
        const [found] = await target;
        if (!found) throw AppException.resourceNotFound();
        if (!values.length && !editedFields.length && !newFields.length && !deletedFieldIds.length)
            return;

        const db = this.db;
        const table = this.table;
        const catalog = new FieldService(db, this.ownerId);
        const fields = await catalog.list();
        const byId = new Map(fields.map((field) => [field.id, field]));
        const names = new Map(fields.map((field) => [normalizeFieldText(field.name), field.id]));
        const snapshots: CustomField[] = [];
        const checkedField = (id: number) => {
            const field = byId.get(id);
            if (!field) throw AppException.resourceNotFound();
            snapshots.push(field);
            return field;
        };

        const cleared: number[] = [];
        const changed: (ReturnType<typeof encodeFieldValue> & {
            fieldId?: number;
            normalizedName?: string;
        })[] = [];
        for (const { fieldId, value } of values) {
            const field = checkedField(fieldId);
            if (value === null) cleared.push(field.id);
            else changed.push({ fieldId, ...encodeFieldValue(field, value) });
        }
        for (const id of deletedFieldIds) names.delete(normalizeFieldText(checkedField(id).name));

        const checks = [];
        const renames = [];
        const edits = [];
        for (const { fieldId, definition, value } of editedFields) {
            const previous = checkedField(fieldId);
            const oldName = normalizeFieldText(previous.name);
            const normalizedName = normalizeFieldText(definition.name);
            const owner = names.get(normalizedName);
            if (owner !== undefined && owner !== fieldId) throw duplicateFieldName();
            names.delete(oldName);
            names.set(normalizedName, fieldId);
            if (normalizedName !== oldName) renames.push(fieldId);
            const edit = {
                ...definition,
                id: fieldId,
                normalizedName,
                options: prepareOptions(definition.options, previous.options),
            };
            edits.push(edit);
            checks.push(definitionCheck(previous, edit));
            if (value === null) cleared.push(fieldId);
            else changed.push({ fieldId, ...encodeFieldValue(edit, value) });
        }

        const additions = [];
        for (const { definition, value } of newFields) {
            const normalizedName = normalizeFieldText(definition.name);
            if (names.has(normalizedName)) throw duplicateFieldName();
            names.set(normalizedName, -1);
            const field = {
                ...definition,
                normalizedName,
                options: prepareOptions(definition.options),
            };
            additions.push(field);
            if (value !== null) changed.push({ normalizedName, ...encodeFieldValue(field, value) });
        }

        const usage = catalog.definitionChecks(checks, { scope: this.scope, recordId });
        await catalog.requireUnusedChoices(usage);
        const snapshotsMatch = sql`not exists (
            select 1 from json_each(${JSON.stringify(snapshots)}) as snapshot
            where not exists (
                select 1 from custom_fields where owner_id = ${this.ownerId}
                  and id = json_extract(snapshot.value, '$.id')
                  and name = json_extract(snapshot.value, '$.name')
                  and kind = json_extract(snapshot.value, '$.kind')
                  and json(options) = json(json_extract(snapshot.value, '$.options'))
            )
        )`;
        const precondition = sql.join(
            [exists(target), snapshotsMatch, ...usage.map((query) => notExists(query))],
            sql` and `,
        );
        const statements: [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]] = [
            assertWrite(db, precondition),
        ];
        const owner = eq(customFields.ownerId, this.ownerId);
        if (deletedFieldIds.length) {
            statements.push(
                db.delete(customFields).where(and(owner, idsIn(customFields.id, deletedFieldIds))),
            );
        }
        if (renames.length) {
            // Release old names before applying the edits so a later field can take a name freed in this batch.
            const prefix = 'write:' + crypto.randomUUID() + ':';
            statements.push(
                db
                    .update(customFields)
                    .set({ normalizedName: sql`${prefix} || ${customFields.id}` })
                    .where(and(owner, idsIn(customFields.id, renames))),
            );
        }
        if (edits.length) {
            const editsTable = db.$with('field_edits').as(
                db
                    .select({
                        id: sql<number>`json_extract(edit.value, '$.id')`.as('edit_id'),
                        name: sql<string>`json_extract(edit.value, '$.name')`.as('edit_name'),
                        normalizedName:
                            sql<string>`json_extract(edit.value, '$.normalizedName')`.as(
                                'edit_normalized_name',
                            ),
                        kind: sql<string>`json_extract(edit.value, '$.kind')`.as('edit_kind'),
                        options: sql<string>`json_extract(edit.value, '$.options')`.as(
                            'edit_options',
                        ),
                    })
                    .from(sql`json_each(${JSON.stringify(edits)}) as edit`),
            );
            const valueOf = (key: 'name' | 'normalizedName' | 'kind' | 'options') =>
                sql`(select ${editsTable[key]} from ${editsTable} where edit_id = ${customFields.id})`;
            statements.push(
                db
                    .with(editsTable)
                    .update(customFields)
                    .set({
                        name: valueOf('name'),
                        normalizedName: valueOf('normalizedName'),
                        kind: valueOf('kind'),
                        options: valueOf('options'),
                    })
                    .where(
                        and(
                            owner,
                            idsIn(
                                customFields.id,
                                edits.map(({ id }) => id),
                            ),
                        ),
                    ),
            );
        }
        if (additions.length) {
            statements.push(
                db.insert(customFields).select(sql`
                select null, ${this.ownerId}, json_extract(field.value, '$.name'),
                    json_extract(field.value, '$.normalizedName'), json_extract(field.value, '$.kind'),
                    json_extract(field.value, '$.options')
                from json_each(${JSON.stringify(additions)}) as field order by field.key
            `),
            );
        }
        if (cleared.length) {
            statements.push(
                db
                    .delete(table)
                    .where(and(eq(table.recordId, recordId), idsIn(table.fieldId, cleared))),
            );
        }
        if (changed.length) {
            statements.push(
                db
                    .insert(table)
                    .select(
                        sql`
                select ${recordId}, coalesce(json_extract(change.value, '$.fieldId'), field.id),
                    json_extract(change.value, '$.textValue'), json_extract(change.value, '$.normalizedText'),
                    json_extract(change.value, '$.numberValue')
                from json_each(${JSON.stringify(changed)}) as change
                left join custom_fields as field on field.owner_id = ${this.ownerId}
                    and field.normalized_name = json_extract(change.value, '$.normalizedName')
                where 1
            `,
                    )
                    .onConflictDoUpdate({
                        target: [table.recordId, table.fieldId],
                        set: {
                            textValue: sql`excluded.text_value`,
                            normalizedText: sql`excluded.normalized_text`,
                            numberValue: sql`excluded.number_value`,
                        },
                    }),
            );
        }

        try {
            await atomicWrite(db, statements);
        } catch (error) {
            if (isDatabaseError(error, 'custom_fields.owner_id, custom_fields.normalized_name'))
                throw duplicateFieldName();
            throw error;
        }
    }

    private target(recordId: number, parentIdeaId?: number) {
        const db = this.db;
        const owner = eq(ideas.ownerId, this.ownerId);
        const child = this.scope === 'idea' ? undefined : childTables[this.scope];
        return child
            ? db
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
            : db
                  .select({ id: ideas.id })
                  .from(ideas)
                  .where(and(owner, eq(ideas.id, recordId)));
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
            if (field.kind === 'select') {
                const option = findFieldOption(field.options, fieldValue);
                conditions.push(option ? eq(table.textValue, option.id) : sql`0`);
            } else if (field.kind === 'text' || field.kind === 'link') {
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
