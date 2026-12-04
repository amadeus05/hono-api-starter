import type { MaybeRefOrGetter } from 'vue';
import type { ResourceId } from '../api/crud';
import { itemsApi } from '../api/itemsApi';
import type { ItemForm } from '../models/Item.model';
import { itemFormSchema } from '../validation/itemForm';
import { useResourceForm } from './useResourceForm';

export function useItemForm(id: MaybeRefOrGetter<ResourceId | null>) {
    return useResourceForm(itemsApi, {
        id,
        defaults: (): ItemForm => ({ title: '', description: '', category: '', status: 'draft' }),
        fromEntity: ({ title, description, category, status }) => ({ title, description, category, status }),
        schema: itemFormSchema,
        toStore: (data) => data,
        toUpdate: (data) => data,
    });
}
