import { z } from 'zod';
import { fieldKinds } from '../../../database/schema/customFields';

const name = z.string().trim().min(1).max(50);
const fieldId = z.number().int().positive().safe();
const option = z.string().trim().min(1).max(70);

export const FieldWriteSchema = z
    .object({ name, kind: z.enum(fieldKinds), options: z.array(option).max(30).default([]) })
    .superRefine(({ kind, options }, context) => {
        if (
            kind === 'select' &&
            (!options.length ||
                new Set(options.map((value) => value.normalize('NFKC').toLowerCase())).size !==
                    options.length)
        ) {
            context.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['options'],
                message: 'Provide unique choices',
            });
        }
        if (kind !== 'select' && options.length) {
            context.addIssue({
                code: z.ZodIssueCode.custom,
                path: ['options'],
                message: 'Choices require a selection field',
            });
        }
    });
export const FieldRenameSchema = z.object({ name });

export const IdeaFieldsSchema = z
    .object({
        values: z
            .array(
                z.object({
                    fieldId,
                    value: z.union([
                        z.string().max(1_000),
                        z.number().finite(),
                        z.boolean(),
                        z.null(),
                    ]),
                }),
            )
            .max(100),
    })
    .refine(({ values }) => new Set(values.map((entry) => entry.fieldId)).size === values.length, {
        message: 'A field may only be supplied once',
        path: ['values'],
    });

export type FieldWriteDto = z.infer<typeof FieldWriteSchema>;
export type FieldUpdates = z.infer<typeof IdeaFieldsSchema>['values'];
