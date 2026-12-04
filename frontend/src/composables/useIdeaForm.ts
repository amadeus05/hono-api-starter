import { z } from 'zod';
import { ideasApi } from '../api/ideasApi';
import { stageOptions, type IdeaStore } from '../models/Idea.model';
import { useResourceForm } from './useResourceForm';

const stages = stageOptions.map(({ value }) => value);
const schema = z.object({
    workingTitle: z
        .string()
        .trim()
        .min(1, 'Введи рабочее название.')
        .max(200, 'Максимум 200 символов.'),
    premise: z.string().trim().max(2000, 'Максимум 2000 символов.'),
    status: z.enum(stages),
});
export const ideaEditSchema = schema.extend({
    notes: z.string().max(5000, 'Максимум 5000 символов.'),
});

export function useIdeaForm() {
    return useResourceForm(ideasApi, {
        id: null,
        defaults: (): IdeaStore => ({ workingTitle: '', premise: '', status: 'inbox' }),
        fromEntity: ({ workingTitle, premise, status }) => ({ workingTitle, premise, status }),
        schema,
        toStore: (data) => data,
        toUpdate: (data) => data,
    });
}
