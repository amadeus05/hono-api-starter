import { and, asc, eq, ne, notExists, notInArray } from 'drizzle-orm';
import { AppException } from '../../core/AppException';
import type { AnySqliteDatabase } from '../../core/BaseCrudService';
import {
    customFields,
    ideaFieldValues,
    attachmentFieldValues,
    scriptFieldValues,
    type CustomField,
    type FieldOption,
    type FieldValue,
} from '../../database/schema/customFields';
import type { FieldUpdateDto, FieldWriteDto } from '../Http/Requests/FieldRequests';

export const valueTables = {
    idea: ideaFieldValues,
    attachment: attachmentFieldValues,
    script: scriptFieldValues,
};
type FieldScope = keyof typeof valueTables;
type EditedValue = { scope: FieldScope; recordId: number };

export const fieldColumns = {
    id: customFields.id,
    name: customFields.name,
    kind: customFields.kind,
    options: customFields.options,
};
export const normalizeFieldText = (value: string) => value.normalize('NFKC').toLowerCase();

function prepareOptions(
    options: FieldWriteDto['options'],
    previous: FieldOption[] = [],
): FieldOption[] {
    const prepared = options.map((option) =>
        typeof option === 'string'
            ? {
                  id: previous.find(({ label }) => label === option)?.id ?? crypto.randomUUID(),
                  label: option,
              }
            : option,
    );
    if (new Set(prepared.map(({ id }) => id)).size !== prepared.length) {
        throw new AppException('Choice IDs must be unique', 422, undefined, {
            code: 'FIELD_CHOICES_REQUIRED',
        });
    }
    return prepared;
}

export function findFieldOption(options: FieldOption[], value: string) {
    return options.find(({ id }) => id === value) ?? options.find(({ label }) => label === value);
}

function validDate(value: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00Z`);
    return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function validLink(value: string) {
    if (value.length > 1_000 || !/^https?:\/\//i.test(value)) return false;
    try {
        const url = new URL(value);
        return (url.protocol === 'https:' || url.protocol === 'http:') && Boolean(url.hostname);
    } catch {
        return false;
    }
}

export function encodeFieldValue(field: CustomField, value: FieldValue) {
    if (field.kind === 'boolean' && typeof value === 'boolean') {
        return { numberValue: Number(value), textValue: null, normalizedText: null };
    }
    if (field.kind === 'number' && typeof value === 'number' && Number.isFinite(value)) {
        return { numberValue: value, textValue: null, normalizedText: null };
    }
    if (typeof value === 'string') {
        const option = field.kind === 'select' ? findFieldOption(field.options, value) : undefined;
        const allowed =
            (field.kind === 'text' && value.trim().length > 0 && value.length <= 1_000) ||
            (field.kind === 'date' && validDate(value)) ||
            option ||
            (field.kind === 'link' && validLink(value));
        if (allowed) {
            return {
                textValue: option?.id ?? value,
                normalizedText:
                    field.kind === 'text' || field.kind === 'link'
                        ? normalizeFieldText(value)
                        : null,
                numberValue: null,
            };
        }
    }
    throw new AppException('Value does not match the custom field', 422, undefined, {
        code: 'INVALID_FIELD_VALUE',
        params: { fieldId: field.id },
    });
}

export class FieldService {
    constructor(
        private readonly db: AnySqliteDatabase,
        private readonly ownerId: number,
    ) {}

    private scope() {
        return eq(customFields.ownerId, this.ownerId);
    }

    list(): Promise<CustomField[]> {
        return this.db
            .select(fieldColumns)
            .from(customFields)
            .where(this.scope())
            .orderBy(asc(customFields.id));
    }

    async findOrFail(id: number): Promise<CustomField> {
        const [field] = await this.db
            .select(fieldColumns)
            .from(customFields)
            .where(and(this.scope(), eq(customFields.id, id)));
        if (!field) throw AppException.resourceNotFound();
        return field;
    }

    async create(dto: FieldWriteDto): Promise<CustomField> {
        const options = prepareOptions(dto.options);
        const [field] = await this.db
            .insert(customFields)
            .values({
                ...dto,
                options,
                ownerId: this.ownerId,
                normalizedName: normalizeFieldText(dto.name),
            })
            .onConflictDoNothing({ target: [customFields.ownerId, customFields.normalizedName] })
            .returning(fieldColumns);
        if (!field) this.duplicate();
        return field;
    }

    async updateDefinition(id: number, dto: FieldUpdateDto): Promise<CustomField> {
        return this.db.transaction((db) => new FieldService(db, this.ownerId).update(id, dto));
    }

    async update(id: number, dto: FieldUpdateDto, editedValue?: EditedValue): Promise<CustomField> {
        let changes: { name: string; kind?: CustomField['kind']; options?: FieldOption[] } = {
            name: dto.name,
        };
        if ('kind' in dto) {
            const field = await this.findOrFail(id);
            const definition = { ...dto, options: prepareOptions(dto.options, field.options) };
            await this.checkDefinitionChange(field, definition, editedValue);
            changes = definition;
        }
        const normalizedName = normalizeFieldText(dto.name);
        const duplicate = this.db
            .select({ id: customFields.id })
            .from(customFields)
            .where(
                and(
                    this.scope(),
                    eq(customFields.normalizedName, normalizedName),
                    ne(customFields.id, id),
                ),
            );
        const [field] = await this.db
            .update(customFields)
            .set({ ...changes, normalizedName })
            .where(and(this.scope(), eq(customFields.id, id), notExists(duplicate)))
            .returning(fieldColumns);
        if (field) return field;
        await this.findOrFail(id);
        return this.duplicate();
    }

    private async checkDefinitionChange(
        field: CustomField,
        definition: Pick<CustomField, 'kind' | 'options'>,
        editedValue?: EditedValue,
    ) {
        const changesType = field.kind !== definition.kind;
        const optionIds = definition.options.map(({ id }) => id);
        if (!changesType && field.options.every(({ id }) => optionIds.includes(id))) return;

        const conflicts = await Promise.all(
            Object.entries(valueTables).map(([scope, table]) =>
                this.db
                    .select({ id: table.recordId })
                    .from(table)
                    .where(
                        and(
                            eq(table.fieldId, field.id),
                            editedValue?.scope === scope
                                ? ne(table.recordId, editedValue.recordId)
                                : undefined,
                            changesType ? undefined : notInArray(table.textValue, optionIds),
                        ),
                    )
                    .limit(1),
            ),
        );
        if (conflicts.some((rows) => rows.length)) {
            throw new AppException(
                'This change conflicts with saved field values',
                409,
                undefined,
                {
                    code: 'FIELD_IN_USE',
                    params: { fieldId: field.id },
                },
            );
        }
    }

    async delete(id: number) {
        const [field] = await this.db
            .delete(customFields)
            .where(and(this.scope(), eq(customFields.id, id)))
            .returning({ id: customFields.id });
        if (!field) throw AppException.resourceNotFound();
    }

    private duplicate(): never {
        throw new AppException('A custom field with this name already exists', 409, undefined, {
            code: 'FIELD_NAME_CONFLICT',
        });
    }
}
