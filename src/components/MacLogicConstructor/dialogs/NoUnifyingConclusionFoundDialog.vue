<template>
  <q-dialog ref="dialog" model-value data-cy="noUnifyingConclusionFoundDialog" @hide="cancelDialog()">
    <q-card>
      <q-card-section>
        <b>The tactic {{ tacticDisplay }} can't be used with the current conclusion</b>
      </q-card-section>
      <q-card-section class="column">
        <div class="row">The conclusion should look like: {{ pattern }}</div>
        <div class="row">Instead, it looks like: {{ conclusion }}</div>
      </q-card-section>
      <q-card-actions class="float-right">
        <q-btn ref="dismissError" label="Dismiss" v-close-popup autofocus data-cy="dismissError"></q-btn>
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { QDialog } from 'quasar';

defineProps<{
  tacticDisplay: string
  pattern: string
  conclusion: string
  cancelDialog(): void
}>()

// Enter dismisses the dialog, the same as the Dismiss button. Only an Enter that was pressed while this
// dialog was up counts: the release of the Enter that applied the rule must not close it again.
const dialog = ref<QDialog | null>(null)
let enter_pressed_here = false
const keydown_event_listener = (event: KeyboardEvent) => {
  if (event.key === 'Enter' && !event.repeat) enter_pressed_here = true
}
const keyup_event_listener = (event: KeyboardEvent) => {
  if (event.key !== 'Enter' || !enter_pressed_here) return
  enter_pressed_here = false
  dialog.value?.hide()
}

onMounted(() => {
  window.addEventListener('keydown', keydown_event_listener)
  window.addEventListener('keyup', keyup_event_listener)
})

onUnmounted(() => {
  window.removeEventListener('keydown', keydown_event_listener)
  window.removeEventListener('keyup', keyup_event_listener)
})
</script>
