<template>
  <div class="text-h5">Derivation</div>
  <q-tree dense v-model:expanded="expandedProblemIds" :nodes="derivationTree" ref="derivation_tree" node-key="id" />
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'

const props = defineProps<{
  derivationTree: unknown[]
  problemIds: number[]
}>()

const expandedProblemIds = ref([...props.problemIds])
watch(() => props.problemIds, (problemIds) => {
  expandedProblemIds.value = [...problemIds]
})
</script>
