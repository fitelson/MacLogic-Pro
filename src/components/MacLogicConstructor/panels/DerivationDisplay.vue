<template>
  <div class="text-h5">Derivation</div>
  <q-tree dense v-model:expanded="problemIds" :nodes="derivationTree" ref="derivation_tree" node-key="id" />
</template>

<script lang="ts">
import { defineComponent } from 'vue'

export default defineComponent({
  props: {
    derivationTree: {
      type: Array,
      required: true
    },
    problemIds: {
      type: Array,
      required: true
    }
  }
})
</script>
