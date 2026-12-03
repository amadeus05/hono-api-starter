import { and, asc, eq, ne, notExists } from 'drizzle-orm';
import { AppException } from '../../core/AppException';
import type { AnySqliteDatabase } from '../../core/BaseCrudService';
import {
    customFields,
    type CustomField,
    type FieldValue,
} from '../../database/schema/customFields';
import type { FieldWriteDto } from '../Http/Requests/FieldRequests';

export const fieldColumns = {
    id: customFields.id,
    name: customFields.name,
    kind: customFields.kind,
    options: customFields.options,
};
export const normalizeFieldText = (value: string) => value.normalize('NFKC').toLowerCase();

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
        const allowed =
            (field.kind === 'text' && value.trim().length > 0 && value.length <= 1_000) ||
            (field.kind === 'date' && validDate(value)) ||
            (field.kind === 'select' && field.options.includes(value)) ||
            (field.kind === 'link' && validLink(value));
        if (allowed) {
            return {
                textValue: value,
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
        const [field] = await this.db
            .insert(customFields)
            .values({ ...dto, ownerId: this.ownerId, normalizedName: normalizeFieldText(dto.name) })
            .onConflictDoNothing({ target: [customFields.ownerId, customFields.normalizedName] })
            .returning(fieldColumns);
        if (!field) this.duplicate();
        return field;
    }

    async rename(id: number, name: string): Promise<CustomField> {
        return this.update(id, { name });
    }

    async update(
        id: number,
        dto: Pick<FieldWriteDto, 'name'> & Partial<FieldWriteDto>,
    ): Promise<CustomField> {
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
            .set({ ...dto, normalizedName })
            .where(and(this.scope(), eq(customFields.id, id), notExists(duplicate)))
            .returning(fieldColumns);
        if (field) return field;
        await this.findOrFail(id);
        return this.duplicate();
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
