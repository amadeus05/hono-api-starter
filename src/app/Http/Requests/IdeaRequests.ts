import { z } from 'zod';
import { ideaStatuses } from '../../../database/schema/ideas';
import { tagColors } from '../../../database/schema/tags';

const ideaTitle = z.string().trim().min(1).max(200);
export const maxIdeaTitleVariants = 100;

export const CreateIdeaSchema = z.object({
    workingTitle: ideaTitle,
    titleVariants: z.array(ideaTitle).max(maxIdeaTitleVariants).optional(),
    premise: z.string().max(2_000).optional(),
    notes: z.string().max(5_000).optional(),
    status: z.enum(ideaStatuses).optional(),
});

export const UpdateIdeaSchema = CreateIdeaSchema.partial();

export const IdeaQuerySchema = z
    .object({
        search: z.string().trim().max(100).optional(),
        status: z.enum(ideaStatuses).optional(),
        page: z.coerce.number().int().min(1).max(1_000_000).optional(),
        perPage: z.coerce.number().int().min(1).max(100).optional(),
        tagId: z.coerce.number().int().positive().safe().optional(),
        tagScope: z.enum(['idea', 'attachment', 'script']).optional(),
        fieldId: z.coerce.number().int().positive().safe().optional(),
        fieldScope: z.enum(['idea', 'attachment', 'script']).optional(),
        fieldValue: z.string().trim().min(1).max(1_000).optional(),
        fieldMin: z.string().trim().min(1).max(50).optional(),
        fieldMax: z.string().trim().min(1).max(50).optional(),
        sort_by: z.enum(['updatedAt', 'createdAt', 'workingTitle']).default('updatedAt'),
        sort_direction: z.enum(['asc', 'desc']).default('desc'),
    })
    .refine(
        ({ fieldId, fieldValue, fieldMin, fieldMax }) =>
            (fieldId !== undefined ||
                (fieldValue === undefined && fieldMin === undefined && fieldMax === undefined)) &&
            (fieldValue === undefined || (fieldMin === undefined && fieldMax === undefined)),
        {
            message: 'Choose a field and provide either an exact value or a range',
            path: ['fieldId'],
            params: { errorCode: 'FIELD_FILTER_INVALID' },
        },
    );

export const TagSchema = z.object({
    name: z.string().trim().min(1).max(40),
    color: z.enum(tagColors).default('violet'),
});
export const UpdateTagSchema = TagSchema.partial().refine(
    ({ name, color }) => name !== undefined || color !== undefined,
    { message: 'Provide a tag name or color', params: { errorCode: 'TAG_UPDATE_EMPTY' } },
);
export const IdeaTagsSchema = z.object({
    tagIds: z.array(z.number().int().positive().safe()).max(50),
});

const label = z.string().trim().min(1).max(120);
const draftText = z.string().max(100_000);

export const CreateScriptSchema = z.object({
    label,
    draftText: draftText.optional(),
});

export const RevisionSchema = z.object({ revision: z.number().int().nonnegative().safe() });

export const UpdateScriptSchema = RevisionSchema.extend({
    draftText: draftText.optional(),
    label: label.optional(),
}).refine((value) => value.draftText !== undefined || value.label !== undefined, {
    message: 'Provide a draft text or label to update',
    params: { errorCode: 'SCRIPT_UPDATE_EMPTY' },
});

export const SaveVersionSchema = RevisionSchema.extend({ label });
export const ScriptLabelSchema = z.object({ label }).strict();

const id = z.coerce.number().int().positive().safe();
export const ScriptParamsSchema = z.object({ variantId: id });
export const VersionParamsSchema = ScriptParamsSchema.extend({ versionId: id });

export type CreateIdeaDto = z.infer<typeof CreateIdeaSchema>;
export type IdeaQuery = z.infer<typeof IdeaQuerySchema>;
export type CreateScriptDto = z.infer<typeof CreateScriptSchema>;
export type UpdateScriptDto = z.infer<typeof UpdateScriptSchema>;
export type SaveVersionDto = z.infer<typeof SaveVersionSchema>;
export type ScriptParams = z.infer<typeof ScriptParamsSchema>;
export type VersionParams = z.infer<typeof VersionParamsSchema>;
