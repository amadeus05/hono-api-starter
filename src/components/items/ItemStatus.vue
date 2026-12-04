<script setup lang="ts">
import { statusLabels, type ItemStatus } from '../../models/Item.model';

defineProps<{ status: ItemStatus }>();
</script>

<template>
    <span class="item-status" :data-status="status"><span aria-hidden="true" />{{ statusLabels[status] }}</span>
</template>
