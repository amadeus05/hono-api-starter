import { z } from 'zod';
import { fieldKinds } from '../../../database/schema/customFields';

const name = z.string().trim().min(1).max(50);
const fieldId = z.number().int().positive().safe();
const optionLabel = z.string().trim().min(1).max(70);
const option = z.union([optionLabel, z.object({ id: z.string().uuid(), label: optionLabel })]);
const fieldValue = z.union([z.string().max(1_000), z.number().finite(), z.boolean(), z.null()]);

export const FieldWriteSchema = z
    .object({ name, kind: z.enum(fieldKinds), options: z.array(option).max(30).default([]) })
    .superRefine(({ kind, options }, context) => {
        if (
            kind === 'select' &&
            (!options.length ||
                new Set(
                    options.map((value) =>
                        (typeof value === 'string' ? value : value.label)
                            .normalize('NFKC')
                            .toLowerCase(),
                    ),
                ).size !== options.length)
        ) {
            context.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['options'],
                message: 'Provide unique choices',
                params: { errorCode: 'FIELD_CHOICES_REQUIRED' },
            });
        }
        if (kind !== 'select' && options.length) {
            context.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['options'],
                message: 'Choices require a selection field',
                params: { errorCode: 'FIELD_CHOICES_UNSUPPORTED' },
            });
        }
    });
export const FieldUpdateSchema = z.union([FieldWriteSchema, z.object({ name }).strict()]);
const inlineField = z.object({ definition: FieldWriteSchema, value: fieldValue.default(null) });

export const IdeaFieldsSchema = z
    .object({
        values: z
            .array(
                z.object({
                    fieldId,
                    value: fieldValue,
                }),
            )
            .max(100),
        newFields: z.array(inlineField).max(12).default([]),
        editedFields: z.array(inlineField.extend({ fieldId })).max(100).default([]),
        deletedFieldIds: z.array(fieldId).max(100).default([]),
    })
    .refine(
        ({ values, editedFields, deletedFieldIds }) => {
            const ids = [
                ...values.map(({ fieldId }) => fieldId),
                ...editedFields.map(({ fieldId }) => fieldId),
                ...deletedFieldIds,
            ];
            return new Set(ids).size === ids.length;
        },
        {
            message: 'A field may only be supplied once',
            path: ['values'],
            params: { errorCode: 'FIELD_UPDATE_DUPLICATE' },
        },
    );

export type FieldWriteDto = z.infer<typeof FieldWriteSchema>;
export type FieldUpdateDto = z.infer<typeof FieldUpdateSchema>;
export type FieldUpdates = z.infer<typeof IdeaFieldsSchema>['values'];
export type IdeaFieldChanges = z.infer<typeof IdeaFieldsSchema>;
