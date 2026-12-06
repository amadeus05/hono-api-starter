import { and, asc, eq, ne, notExists, sql } from 'drizzle-orm';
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

export function prepareOptions(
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

export function encodeFieldValue(
    field: Pick<CustomField, 'kind' | 'options'> & { id?: number },
    value: FieldValue,
) {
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
        params: field.id === undefined ? undefined : { fieldId: field.id },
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
        if (!field) throw duplicateFieldName();
        return field;
    }

    async updateDefinition(id: number, dto: FieldUpdateDto): Promise<CustomField> {
        const field = await this.findOrFail(id);
        const definition =
            'kind' in dto
                ? { ...dto, options: prepareOptions(dto.options, field.options) }
                : undefined;
        const checks = this.definitionChecks(
            definition ? [definitionCheck(field, definition)] : [],
        );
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
        const [saved] = await this.db
            .update(customFields)
            .set({ name: dto.name, ...definition, normalizedName })
            .where(
                and(
                    this.scope(),
                    eq(customFields.id, id),
                    notExists(duplicate),
                    ...(definition
                        ? [
                              eq(customFields.kind, field.kind),
                              sql`json(${customFields.options}) = json(${JSON.stringify(field.options)})`,
                          ]
                        : []),
                    ...checks.map((query) => notExists(query)),
                ),
            )
            .returning(fieldColumns);
        if (saved) return saved;
        const current = await this.findOrFail(id);
        if (
            definition &&
            (current.kind !== field.kind ||
                JSON.stringify(current.options) !== JSON.stringify(field.options))
        ) {
            throw new AppException('Data changed. Try again.', 409);
        }
        await this.requireUnusedChoices(checks);
        throw duplicateFieldName();
    }

    definitionChecks(definitions: DefinitionCheck[], editedValue?: EditedValue) {
        const edited = definitions.filter(
            ({ changesType, removesOptions }) => changesType || removesOptions,
        );
        if (!edited.length) return [];
        return Object.entries(valueTables).map(([scope, table]) =>
            this.db
                .select({ id: table.fieldId })
                .from(table)
                .innerJoin(
                    sql`json_each(${JSON.stringify(edited)}) as edited`,
                    sql`${table.fieldId} = json_extract(edited.value, '$.id')`,
                )
                .where(
                    and(
                        editedValue?.scope === scope
                            ? ne(table.recordId, editedValue.recordId)
                            : undefined,
                        sql`(json_extract(edited.value, '$.changesType') = 1
                        or (${table.textValue} is not null and not exists (
                            select 1 from json_each(json_extract(edited.value, '$.optionIds')) as allowed
                            where allowed.value = ${table.textValue}
                        )))`,
                    ),
                )
                .orderBy(sql`edited.key`)
                .limit(1),
        );
    }

    async requireUnusedChoices(checks: ReturnType<FieldService['definitionChecks']>) {
        const matches = await Promise.all(checks);
        const used = matches.flat()[0];
        if (used)
            throw new AppException(
                'This change conflicts with saved field values',
                409,
                undefined,
                {
                    code: 'FIELD_IN_USE',
                    params: { fieldId: used.id },
                },
            );
    }

    async delete(id: number) {
        const [field] = await this.db
            .delete(customFields)
            .where(and(this.scope(), eq(customFields.id, id)))
            .returning({ id: customFields.id });
        if (!field) throw AppException.resourceNotFound();
    }
}

type DefinitionCheck = ReturnType<typeof definitionCheck>;

export function definitionCheck(
    field: CustomField,
    definition: Pick<CustomField, 'kind' | 'options'>,
) {
    const optionIds = definition.options.map(({ id }) => id);
    return {
        id: field.id,
        changesType: field.kind !== definition.kind,
        removesOptions: field.options.some(({ id }) => !optionIds.includes(id)),
        optionIds,
    };
}

export function duplicateFieldName() {
    return new AppException('A custom field with this name already exists', 409, undefined, {
        code: 'FIELD_NAME_CONFLICT',
    });
}
