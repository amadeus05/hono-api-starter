import { z } from 'zod';
import { categories, itemStatuses, type ItemForm } from '../models/Item.model';

export const itemFormSchema = z.object({
    title: z.string().trim().min(2, 'Введите хотя бы 2 символа.').max(100, 'Максимум 100 символов.'),
    description: z.string().trim().max(1000, 'Максимум 1000 символов.'),
    category: z.union([z.enum(categories), z.literal('')]).transform((category, context) => {
        if (category) return category;
        context.addIssue({ code: 'custom', message: 'Выберите категорию.' });
        return z.NEVER;
    }),
    status: z.enum(itemStatuses),
}) satisfies z.ZodType<unknown, ItemForm>;
