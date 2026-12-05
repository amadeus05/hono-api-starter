<script setup lang="ts">
import { computed, inject, ref } from 'vue';
import { Ellipsis, Pencil, Trash2 } from '@lucide/vue';
import {
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuPortal,
    DropdownMenuRoot,
    DropdownMenuTrigger,
} from 'reka-ui';
import BaseButton from '../ui/BaseButton.vue';
import ConfirmDialog from '../ui/ConfirmDialog.vue';
import ScriptLabelDialog from './ScriptLabelDialog.vue';

const props = defineProps<{
    label: string;
    kind: 'script' | 'version';
    rename: (label: string) => Promise<void>;
    remove: () => Promise<void>;
}>();
const depth = inject('studio-dialog-depth', 0);
const renameOpen = ref(false);
const deleteOpen = ref(false);
const subject = computed(() => (props.kind === 'script' ? 'сценарий' : 'версию'));
const deleteDescription = computed(() =>
    props.kind === 'script'
        ? `«${props.label}» и вся его история будут удалены. Прикреплённые файлы и HTML-анимации останутся у идеи.`
        : `«${props.label}» будет удалена из истории. Текущий черновик сохранится.`,
);
</script>

<template>
    <DropdownMenuRoot :modal="false">
        <DropdownMenuTrigger as-child>
            <BaseButton variant="ghost" size="sm" icon-only :aria-label="'Действия: ' + label">
                <template #leading><Ellipsis /></template>
            </BaseButton>
        </DropdownMenuTrigger>
        <DropdownMenuPortal>
            <DropdownMenuContent
                class="script-item-menu"
                :style="{ '--dialog-depth': depth }"
                align="end"
                :side-offset="4"
                @close-auto-focus="
                    (event) => {
                        if (renameOpen || deleteOpen) event.preventDefault();
                    }
                "
            >
                <DropdownMenuItem class="script-item-action" @select="renameOpen = true">
                    <Pencil :size="15" aria-hidden="true" />Переименовать
                </DropdownMenuItem>
                <DropdownMenuItem
                    class="script-item-action script-item-action--danger"
                    @select="deleteOpen = true"
                >
                    <Trash2 :size="15" aria-hidden="true" />Удалить
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenuPortal>
    </DropdownMenuRoot>
    <ScriptLabelDialog
        v-model="renameOpen"
        :title="'Переименовать ' + subject"
        :description="'Текущее название: ' + label"
        :initial-label="label"
        placeholder="Новое название"
        submit-label="Сохранить"
        :action="rename"
    />
    <ConfirmDialog
        v-model="deleteOpen"
        :title="'Удалить ' + subject + '?'"
        :description="deleteDescription"
        confirm-label="Удалить"
        :failure-message="'Не удалось удалить ' + subject + '.'"
        :action="remove"
    />
</template>
