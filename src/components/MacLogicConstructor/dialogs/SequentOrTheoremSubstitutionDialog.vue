<template>
  <q-dialog ref="dialog" model-value data-cy="sequentOrTheoremSubstitutionDialog" @hide="cancelDialog()">
    <q-card>
      <q-card-section class="column">
        <div class="text-h6 row">Substitute values in to use with {{ tacticDisplay }}</div>
        <div class="row">Current Problem: {{ currentProblemDisplay }}</div>
        <div class="row">Rule: {{ subbed_rule }}</div>
      </q-card-section>
      <q-card-section>
        <q-card>
          <q-card-section class="column">
            <div class="row" v-for="(variable_id, index) in variableIds" :key="variable_id">
              <!-- <q-input class="col-12" :rules="[is_valid_prop_substitution_string]" v-model="sequent_substitutions[variable_id]" :label="`${variable_id}`" :key="index" :data-cy="`substitution${variable_id}`"></q-input> -->
              <q-input class="col-12" :autofocus="index === 0" :error="!is_valid_substitution_at_variable_id(variable_id)" v-model="sequent_substitutions[variable_id]" :label="`${variable_id}`" :data-cy="`substitution${variable_id}`"></q-input>
            </div>
          </q-card-section>
        </q-card>
      </q-card-section>
      <q-card-actions class="float-right">
        <q-btn @click="cancelDialog()" label="Cancel Tactic" v-close-popup data-cy="cancelTactic" />
        <q-btn color="primary" ref="okayButton" @click="confirm_substitution()" :disable="some_substitution_string_is_invalid" label="OK" v-close-popup data-cy="closeSequentOrTheoremSubstitutionDialog" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { Ref, ref, computed, onMounted, onUnmounted } from 'vue'
import { defined, is_empty } from 'coastline/src/utilities';
import { Ast } from 'coastline/src/lambda_pi/ast'
import { ov } from 'coastline/src/lambda_pi/shorthands';
import { instantiate_rule_directly } from '../instantiate_rule';
import { unelaborate } from '../elaborate';
import { unparse } from '../parser';
import { ProvenSequentSubstitution } from '../construction_interaction';
import { elaborate_sequent_substitution, proven_sequent_substitution_from_elaboration, SequentSubstitutionElaboration } from '../parse_sequent_substitution';
import Parsimmon from 'parsimmon'
import { InputParser } from '../interfaces/input_parser';
import { MLElaborationErrorV1 } from '../interfaces/maclogic_ii_input_parser';
import { Ctx } from 'coastline/src/logical_framework/ctx';
import { is_proven_sequent } from '../proven_sequent';

const { ruleAst, variableIds, inputParser, problemCtx, createdSubstitution } = defineProps<{
  inputParser: InputParser<Parsimmon.Failure, MLElaborationErrorV1>
  problemCtx: Ctx
  tacticDisplay: string
  currentProblemDisplay: string
  variableIds: string[]
  ruleAst: Ast
  cancelDialog(): void
  createdSubstitution(sub: ProvenSequentSubstitution): void
}>()

const dialog = ref(null)
const okayButton = ref(null)

const keyup_event_listener = (event) => {
  event.stopPropagation()
  if (event.code === 'Enter' && dialog.value !== null && okayButton.value !== null && !some_substitution_string_is_invalid.value) {
    // @ts-ignore
    okayButton.value.click()
    // @ts-ignore
    dialog.value.hide()
  }
}

onMounted(() => {
  addEventListener('keyup', keyup_event_listener)
})

onUnmounted(() => {
  removeEventListener('keyup', keyup_event_listener)
})

const sequent_substitutions: Ref<{ [variable_id: string]: string }> = ref({})

// Every letter of the rule, parsed and elaborated with the application's parser (an empty field stands for
// the letter itself). The validity marks, the rule preview and the substitution that is applied all come
// from this one result, so what is shown as valid is what is applied.
const elaboration_pss: Ref<SequentSubstitutionElaboration<Parsimmon.Failure, MLElaborationErrorV1>> = computed(() =>
  elaborate_sequent_substitution(inputParser, problemCtx, variableIds, sequent_substitutions.value))

const is_valid_substitution_at_variable_id = (id: string): boolean => {
  return !inputParser.is_parse_error(elaboration_pss.value[id]) && !inputParser.is_elaboration_error(elaboration_pss.value[id])
}

// Undefined unless every letter elaborated; there is no fallback to the bare letter.
const transformed_sub: Ref<ProvenSequentSubstitution | undefined> = computed(() =>
  proven_sequent_substitution_from_elaboration(variableIds, elaboration_pss.value))

const some_substitution_string_is_invalid = computed(() => !defined(transformed_sub.value))

const confirm_substitution = () => {
  const sub = transformed_sub.value
  if (defined(sub))
    createdSubstitution(sub)
}

// Preview only: a letter that does not elaborate yet is shown as itself.
const subbed_rule = computed(() => {
  const preview_substitution: { [id: string]: Ast } = {}
  for (const id of variableIds) {
    const elaborated = elaboration_pss.value[id]
    preview_substitution[id] = is_proven_sequent(elaborated) ? elaborated.proof : ov(id)
  }
  const instance = instantiate_rule_directly(ruleAst, preview_substitution)
  const assumption_strings = instance[0].map(unelaborate).map(unparse)
  const conclusion_string = unparse(unelaborate(instance[1]))
  return `${assumption_strings.join(', ')}${is_empty(instance[0]) ? '' : ' '}⊢ ${conclusion_string}`
})
</script>
