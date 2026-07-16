<template>
  <div>
    <div class="row justify-end q-mb-sm" data-cy="finishedText">
      <Transition name="fade">
        <div style="display: inline" v-if="disable_copy" class="q-mr-md self-center">Copied!</div>
      </Transition>
      <q-btn label="Copy to Clipboard" @click="copy_proof_to_clipboard(proof_display)" />
    </div>
    <div class="q-mt-md row no-wrap">
      <div class="column q-mr-xl text-no-wrap">
        <div v-for="line in proof_display" :key="'as-' + line.ln">
          <div v-if="line.as.length === 0">&nbsp;</div>
          <div v-else>{{ line.as }}</div>
        </div>
      </div>
      <div class="column q-mr-xs text-no-wrap" style="align-items: flex-end;">
        <div v-for="line in proof_display" :key="'ln-' + line.ln">({{ line.ln }})</div>
      </div>
      <div class="column q-mr-xl text-no-wrap">
        <div v-for="line in proof_display" :key="'st-' + line.ln">{{ line.statement }}</div>
      </div>
      <div class="column q-mr-xl text-no-wrap">
        <div v-for="line in proof_display" :key="'re-' + line.ln">{{ line.reason }}</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Ast } from 'coastline/src/lambda_pi/ast';
import { display_proof, ProofLine, ProofLineDisplay, ProofLineWithStatement } from '../linear_proof2';
import type { SerializedProofLine } from '../auto-prover.worker';
import { ast_to_string } from 'coastline/src/lambda_pi/utilities';
import { copyToClipboard } from 'quasar';
import { computed, onUnmounted, ref } from 'vue';
import { defined } from 'coastline/src/utilities';

const props = defineProps<{
  proof: Array<ProofLine | SerializedProofLine>
  statement_to_string?: (statement: Ast) => string
  reason_map?: (reason: string) => string
}>()

const statementToString = (statement: Ast | string): string =>
  typeof statement === 'string' ? statement : (props.statement_to_string ?? ast_to_string)(statement)

const proof_display = computed(() => display_proof(
  props.proof as ProofLineWithStatement<Ast | string>[],
  statementToString,
  props.reason_map
))

const proof_display_to_string = (pd: ProofLineDisplay[]): string => {
  const right_padding = 4
  const a_pad = Math.max(...pd.map((line) => line.as.length)) + right_padding
  const s_pad = Math.max(...pd.map((line) => line.statement.length)) + right_padding
  const l_pad = Math.max(...pd.map((line) => `(${line.ln})`.length))
  return pd.map((line) => `${line.as.padEnd(a_pad, ' ')}${`(${line.ln})`.padStart(l_pad, ' ')} ${line.statement.padEnd(s_pad, ' ')}${line.reason}`).join('\n')
}

let copied_message_timer: any = undefined
const disable_copy = ref(false)

onUnmounted(() => {
  if (defined(copied_message_timer))
    clearTimeout(copied_message_timer)
})

const copy_proof_to_clipboard = (pd: ProofLineDisplay[]) => {
  if (defined(copied_message_timer) && disable_copy.value)
    clearTimeout(copied_message_timer)
  copied_message_timer = setTimeout(() => { disable_copy.value = false }, 3000)
  disable_copy.value = true
  void copyToClipboard(proof_display_to_string(pd))
}
</script>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
