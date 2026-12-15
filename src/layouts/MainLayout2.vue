<template>
  <q-layout view="hHh LpR lFf">
    <!-- Displaying Error -->
    <div v-if="defined(display_error)">
      <q-dialog model-value persistent data-cy="fatalErrorDialog">
        <q-card style="min-width: 350px; max-width: 80vw;">
          <q-card-section class="text-h5">Something bad happened and MacLogic doesn't know why!</q-card-section>
          <q-card-section>
            Please report this bug at <a href="https://github.com/fitelson/MacLogic-Pro/issues" target="_blank" rel="noopener">https://github.com/fitelson/MacLogic-Pro/issues</a>.
            Include a brief description of what you were doing before you encountered this message.
          </q-card-section>
          <q-card-section>
            Your proof is still at the last step that worked. You can dismiss this message and carry on,
            restart the problem, or reload the page.
          </q-card-section>
          <q-card-section>
            <div data-cy="fatalErrorMessage"><b>Error:</b> {{ display_error.message }}</div>
            <div v-if="display_error.info"><b>While:</b> {{ display_error.info }}</div>
            <div v-if="display_error.component"><b>Component:</b> {{ display_error.component }}</div>
          </q-card-section>
          <q-card-section v-if="display_error.state">
            State:
            <pre class="fatal-error-state">{{ display_error.state }}</pre>
          </q-card-section>
          <q-card-actions align="right">
            <q-btn flat label="Reload Page" @click="reload_page()" data-cy="fatalErrorReload" />
            <q-btn flat label="Restart Problem" @click="restart_after_fatal_error()" data-cy="fatalErrorRestart" />
            <q-btn color="primary" label="Dismiss" autofocus @click="dismiss_fatal_error()" data-cy="fatalErrorDismiss" />
          </q-card-actions>
        </q-card>
      </q-dialog>
    </div>
    <!-- Auto-generated proof window -->
    <div v-if="showAutoProofDialog" ref="autoProofWindowRef" class="auto-proof-window" :class="{ 'auto-proof-measuring': autoProofMeasuring }" :style="autoProofWindowStyle"
         @mousedown="bringAutoProofToFront">
      <div class="auto-proof-titlebar" tabindex="0" role="toolbar"
           aria-label="Automatically generated proof window. Use arrow keys to move it."
           @mousedown.prevent="startDragAutoProof" @keydown="moveAutoProofWithKeyboard">
        <span class="auto-proof-title">Automatically Generated Proof of Current Problem</span>
        <q-btn flat dense round icon="close" size="sm" color="white" @click="dismissAutoProof()" />
      </div>
      <div class="auto-proof-body">
        <proof
          v-if="autoProofResult"
          :proof="autoProofResult"
          :reason_map="constant_name_ml_reason"
        />
      </div>
    </div>
    <div v-if="defined(state.error)">
      <div v-if="state.error.type === 'VariableAlreadyUsed'"></div>
      <div v-else-if="state.error.type === 'NoUnifyingConclusion'">
        <no-unifying-conclusion-found-dialog
          :tactic-display="tactic_display"
          :pattern="ast_to_display(state.error.pattern)"
          :conclusion="current_problem_display.conclusion"
          :cancel-dialog="() => ic.forgetful_undo()"
        />
      </div>
      <div v-else-if="state.error.type === 'NoUnifyingAssumptionsFound'">
        <no-unifying-assumptions-found-dialog
          :tactic-display="tactic_display"
          :pattern="ast_to_display(state.error.pattern)"
          :cancel-dialog="() => ic.forgetful_undo()"
        />
      </div>
      <div v-else-if="state.error.type === 'NoUnifyingAssumptionsOrConclusionFound'">
        <no-unifying-assumptions-or-conclusion-found-dialog
          :tactic-display="tactic_display"
          :pattern="ast_to_display(state.error.pattern)"
          :cancel-dialog="() => ic.forgetful_undo()"
        />
      </div>
      <div v-else-if="state.error.type === 'VariableIsNotFree'"></div>
    </div>
    <!-- Displaying Request -->
    <div v-else-if="defined(state.request)">
      <div v-if="state.request.type === 'UnusedFreeVariable'">
        <unused-variable-dialog
          :tactic-display="tactic_to_display(selected_tactic)"
          :current-problem-display="current_problem_string"
          :possible-names="state.request.possible_names"
          :cancel-dialog="() => ic.forgetful_undo()"
          :selected-name="(name_index) => ic.step({ type: 'UnusedFreeVariable', value: name_index })"
        />
      </div>
      <div v-else-if="state.request.type === 'AnyFreeVariable'">
        <any-variable-dialog
          :tactic-display="tactic_to_display(selected_tactic)"
          :names-to-avoid="state.request.bound_variables.map((bv) => bv.id)"
          :current-problem-display="current_problem_string"
          :confirmed-name="(new_name) => ic.step({ type: 'AnyFreeVariable', value: new_name})"
          :cancel-dialog="() => ic.forgetful_undo()"
        />
      </div>
      <div v-else-if="state.request.type === 'UnifyingAssumption'">
        <unifying-assumption-dialog
          :tacticDisplay="tactic_to_display(selected_tactic)"
          :current-problem-display="current_problem_string"
          :unifying-assumption-displays="state.request.uas.map((ua) => defined(state.request) && state.request.type === 'UnifyingAssumption' ? unifying_assumption_instance_to_display(state.request.pattern, ua.unifier) : 'ERROR')"
          :cancelDialog="() => ic.forgetful_undo()"
          :selected-assumption="(ua_index) => ic.step({ type: 'UnifyingAssumption', value: ua_index })"
        />
      </div>
      <div v-else-if="state.request.type === 'UnifyingAssumptionOrConclusion'">
        <unifying-assumption-or-conclusion-dialog
          :tactic-display="tactic_to_display(selected_tactic)"
          :current-problem-display="current_problem_string"
          :unifying-assumption-displays="state.request.uas.map((ua) => defined(state.request) && state.request.type === 'UnifyingAssumptionOrConclusion' ? unifying_assumption_instance_to_display(state.request.pattern, ua.unifier) : 'ERROR')"
          :unifying-conclusion-display="defined(state.request) && defined(state.request.uc) && state.request.type === 'UnifyingAssumptionOrConclusion' ? unifying_assumption_instance_to_display(state.request.pattern, state.request.uc) : undefined"
          :cancel-dialog="() => ic.forgetful_undo()"
          :selected-assumption-or-conclusion="(uac_index) => ic.step({ type: 'UnifyingAssumptionOrConclusion', value: uac_index })"
        />
      </div>
      <div v-else-if="state.request.type === 'SequentOrTheoremSubstitution'">
        <sequent-or-theorem-substitution-dialog
          :input-parser="ip"
          :problem-ctx="state.problem_ctx"
          :tactic-display="tactic_to_display(selected_tactic)"
          :current-problem-display="current_problem_string"
          :variable-ids="state.request.variable_ids"
          :rule-ast="assert_def(selected_tactic_rule)"
          :cancel-dialog="() => ic.forgetful_undo()"
          :created-substitution="(sub) => ic.step({ type: 'SequentOrTheoremSubstitution', value: sub })"
        />
      </div>
      <div v-else-if="state.request.type === 'QuantifierShiftSubstitution'">
        <quantifier-shift-substitution-dialog
          :input-parser="ip"
          :display-statement="ast_to_display"
          :problem-ctx="state.problem_ctx"
          :tactic="selected_tactic"
          :tactic-display="tactic_to_display(selected_tactic)"
          :current-problem-display="current_problem_string"
          :cancel-dialog="() => ic.forgetful_undo()"
          :created-substitution="(ps) => ic.step({ type: 'QuantifierShiftSubstitution', value: ps })"
        />
      </div>
      <div v-else-if="state.request.type === 'AlphabeticVarianceSubstitution'">
        <alphabetic-variance-substitution-dialog
          :input-parser="ip"
          :display-statement="ast_to_display"
          :problem-ctx="state.problem_ctx"
          :tactic="selected_tactic"
          :tactic-display="tactic_to_display(selected_tactic)"
          :current-problem-display="current_problem_string"
          :cancel-dialog="() => ic.forgetful_undo()"
          :created-substitution="(old_v, ps) => ic.step({ type: 'AlphabeticVarianceSubstitution', value: { old_variable: old_v.id, proven_sequent: ps } })"
        />
      </div>
    </div>

    <!-- Invalid Subproblem Dialog -->
    <q-dialog v-model="showInvalidDialog" persistent>
      <q-card style="min-width: 350px">
        <q-card-section class="row items-center">
          <q-icon name="warning" color="negative" size="md" class="q-mr-sm" />
          <span class="text-h6">Invalid Subproblem</span>
        </q-card-section>

        <q-card-section>
          <p>The current subproblem is <strong>not valid</strong>. There is no proof because the conclusion does not follow from the premises.</p>
        </q-card-section>

        <q-card-section v-if="validityResult?.counterModel">
          <div class="text-subtitle2 q-mb-sm">Countermodel:</div>
          <CountermodelDisplay :data="validityResult.counterModel" />
        </q-card-section>

        <q-card-actions align="right">
          <q-btn flat label="Dismiss" color="primary" data-cy="dismissInvalid" v-close-popup />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <q-header elevated class="bg-primary text-white" height-hint="98">
      <q-toolbar>
        <q-btn dense flat round icon="menu" @click="toggleLeftDrawer" data-cy="leftMenu" />

        <q-toolbar-title>
          MacLogic Pro
        </q-toolbar-title>

      </q-toolbar>

    </q-header>

    <q-drawer class="column" show-if-above v-model="leftDrawerOpen" side="left" :breakpoint="700" bordered>
      <problem-browser
        :input-parser="ip"
        :initial_directory="root_directory"
        :problem_selected="problem_selected"
        :sequent_entered="start"
      />
    </q-drawer>

    <q-drawer :value="true" show-if-above side="right" :breakpoint="700" bordered persistent>
      <div class="q-pa-md">
        <div class="row" v-for="(row, index) in visible_tactics" :key="index">
          <hr style="width: 100%;" v-if="!defined(row)" />
          <div v-else-if="is_string(row)">{{ row }}</div>
          <div v-else>
            <q-radio
              :disable="state.mode !== 'EnterTactic'"
              v-for="(id, index) in row"
              :key="index"
              v-model="selected_tactic"
              :label="tactic_to_display(id)"
              @keyup.enter="can_run_tactic && run_tactic(id)"
              :val="id"
              :data-cy="`${id}Tactic`"
            />
          </div>
        </div>
      </div>
    </q-drawer>

    <q-page-container>
      <!-- <router-view /> -->
      <q-splitter
        v-model="splitter_model"
        horizontal
        class="window-height"
      >

        <template v-slot:before>
          <div class="q-pa-md">
            <current-problem-display v-if="state.mode === 'EnterTactic'"
              :assumptions="current_problem_display.assumptions ?? []"
              :conclusion="current_problem_display.conclusion ?? ''"
            />
            <!-- Validity indicator -->
            <div v-if="state.mode === 'EnterTactic'" class="q-mt-sm">
              <q-chip v-if="validityChecking" color="grey" text-color="white" icon="hourglass_empty" size="sm">
                Checking...
              </q-chip>
              <q-chip v-else-if="validityResult?.valid === true" color="positive" text-color="white" icon="check_circle" size="sm">
                Valid
              </q-chip>
              <q-chip v-else-if="validityResult?.valid === false" color="negative" text-color="white" icon="cancel" size="sm">
                Invalid
              </q-chip>
              <q-chip v-else-if="validityResult?.error" color="warning" text-color="white" icon="error_outline" size="sm">
                Validity check unavailable
              </q-chip>
              <q-chip v-else-if="validityResult?.valid === null" color="warning" text-color="white" icon="help" size="sm">
                {{ validityResult?.timeout ? 'Unknown (timed out)' : 'Unknown' }}
              </q-chip>
            </div>
            <!-- Auto-prove failed message -->
            <div v-if="autoProveFailed && !autoProofResult && state.mode === 'EnterTactic'" class="q-mt-sm">
              <q-chip color="warning" text-color="white" icon="warning" size="sm" removable @remove="autoProveFailed = false">
                Could not find a proof automatically
              </q-chip>
            </div>
            <div v-if="autoProveError && state.mode === 'EnterTactic'" class="q-mt-sm">
              <q-chip color="negative" text-color="white" icon="error_outline" size="sm" removable @remove="autoProveError = null">
                Auto-prover unavailable: {{ autoProveError }}
              </q-chip>
            </div>
            <div class="text-h5" v-else-if="state.mode === 'EnterProblem'">
              Select a Problem using the Menu on the Left
            </div>
            <div v-if="state.mode === 'Finished'">
              <proof
                :key="main_problem_string"
                :proof="assert_def(state.proof)"
                :statement_to_string="ast_to_display"
                :reason_map="constant_name_ml_reason"
              ></proof>
            </div>
          </div>
        </template>

        <template v-slot:after v-if="state.mode === 'EnterTactic' || state.mode === 'Finished'">
          <div class="q-pa-md">
            <derivation-display :derivation-tree="derivation_tree" :problem-ids="expanded_derivation_ids"></derivation-display>
          </div>
        </template>

      </q-splitter>
    </q-page-container>

    <!--
    1985A1
    4C5C68
    46494C
    C5C3C6
    DCDCDD
    -->

    <q-footer elevated class="bg-grey-8 text-white">
      <q-toolbar>
        <q-toolbar-title>
          <div v-if="state.mode === 'EnterTactic'">Proving {{ main_problem_string }}</div>
          <div v-if="state.mode === 'Finished'">Finished Proving {{ main_problem_string }}</div>
        </q-toolbar-title>
        <q-btn :disable="state.mode === 'EnterProblem' || !state.can_undo" @click="restart_problem()" class="q-mr-md" label="Restart" aria-label="Restart proof" data-cy="restart" />
        <!-- If a control in the footer or main view is focused, enter should still run tactics, even though this looks weird visually. -->
        <q-btn :disable="!can_undo" @mousedown.prevent @click="ic.undo()" type="button" class="q-mr-md" label="Undo" aria-label="Undo last step" data-cy="undo" />
        <q-btn :disable="!can_redo" @mousedown.prevent @click="ic.redo()" type="button" class="q-mr-md" label="Redo" aria-label="Redo last step" data-cy="redo" />
        <q-btn ref="runTacticButton" :disable="!can_run_tactic" @click="run_tactic(selected_tactic)" class="q-mr-md" color="primary" label="Apply Rule" aria-label="Apply selected rule" data-cy="runTactic" />
        <q-btn :disable="!canAutoProve" :loading="autoProving" @click="runAutoProve()" class="q-mr-md" color="accent" label="Auto Prove" data-cy="autoProve" />
        <q-select v-model="autoProveTimeout" :options="timeoutOptions" dense options-dense borderless emit-value map-options style="width: 70px; min-width: 70px;" class="q-mr-md" />
      </q-toolbar>
    </q-footer>


  </q-layout>
</template>

<script setup lang="ts">
import { Ref, ref, shallowRef, computed, watch, nextTick, onMounted, onUnmounted, onErrorCaptured } from 'vue'

import CurrentProblemDisplay from 'src/components/MacLogicConstructor/panels/CurrentProblemDisplay.vue'
import DerivationDisplay from 'src/components/MacLogicConstructor/panels/DerivationDisplay.vue'
import Proof from 'src/components/MacLogicConstructor/panels/Proof.vue'
import ProblemBrowser from 'src/components/MacLogicConstructor/panels/ProblemBrowser.vue';

import UnusedVariableDialog from 'src/components/MacLogicConstructor/dialogs/UnusedVariableDialog.vue';
import AnyVariableDialog from 'src/components/MacLogicConstructor/dialogs/AnyVariableDialog.vue';
import UnifyingAssumptionDialog from 'src/components/MacLogicConstructor/dialogs/UnifyingAssumptionDialog.vue';
import UnifyingAssumptionOrConclusionDialog from 'src/components/MacLogicConstructor/dialogs/UnifyingAssumptionOrConclusionDialog.vue';
import SequentOrTheoremSubstitutionDialog from 'src/components/MacLogicConstructor/dialogs/SequentOrTheoremSubstitutionDialog.vue';
import NoUnifyingConclusionFoundDialog from 'src/components/MacLogicConstructor/dialogs/NoUnifyingConclusionFoundDialog.vue';
import NoUnifyingAssumptionsFoundDialog from 'src/components/MacLogicConstructor/dialogs/NoUnifyingAssumptionsFoundDialog.vue';
import NoUnifyingAssumptionsOrConclusionFoundDialog from 'src/components/MacLogicConstructor/dialogs/NoUnifyingAssumptionsOrConclusionFoundDialog.vue';

import { first, is_empty, is_string } from 'coastline/src/utilities'
import { interaction, MacLogicInput, MacLogicState, sig, TacticId } from 'src/components/MacLogicConstructor/construction_interaction'
import { defined } from 'coastline/src/utilities'
import { SubProblem } from 'coastline/src/construction/check_proof_insert'
import { apply_substitution_ast, Substitution } from 'coastline/src/unification/first_order'
import { Ast, Lambda } from 'coastline/src/lambda_pi/ast'
import { is_closed_problem, is_current_problem, is_open_problem, is_split_problem, ProblemTree } from 'src/components/MacLogicConstructor/problem_tree';
import { MacLogicIIDisplay } from 'src/components/MacLogicConstructor/interfaces/maclogic_ii_display';
import { root_directory } from 'assets/maclogic_problems'
import { InteractionController } from 'src/components/MacLogicConstructor/interaction_controller';
import { con } from 'coastline/src/lambda_pi/shorthands';
import { ProblemCommand, ProblemDescription } from 'src/components/MacLogicConstructor/problem_browser';
import { is_sequent, Sequent } from 'coastline/src/construction/sequent';
import { MacLogicIIInputerParser } from 'src/components/MacLogicConstructor/interfaces/maclogic_ii_input_parser';
import { QBtn } from 'quasar';
import QuantifierShiftSubstitutionDialog from '../components/MacLogicConstructor/dialogs/QuantifierShiftSubstitutionDialog.vue';
import AlphabeticVarianceSubstitutionDialog from 'src/components/MacLogicConstructor/dialogs/AlphabeticVarianceSubstitutionDialog.vue';
import { display_maclogic_state } from 'src/components/MacLogicConstructor/construction_interaction'
import { checkValidityAsync } from 'src/components/MacLogicConstructor/prover/tpg-async';
import { sequentToTpgInput, sequentHasQuantifiers } from 'src/components/MacLogicConstructor/prover/ast-to-tpg';
import CountermodelDisplay from 'src/components/MacLogicConstructor/dialogs/CountermodelDisplay.vue';
import { autoProveAsync } from 'src/components/MacLogicConstructor/auto-prover-async'
import type { SerializedProofLine } from 'src/components/MacLogicConstructor/auto-prover.worker'
import { AutoProofRequestGuard, getAutoProofDrawerBounds, moveAutoProofPosition } from './auto-proof-lifecycle'

const { tactic_to_display, ast_to_display, sequent_to_display, current_problem_to_display } = new MacLogicIIDisplay()
// const { tactic_to_display, ast_to_display, sequent_to_display, current_problem_to_display } = new LambdaPiDisplay()

const ip = new MacLogicIIInputerParser()

const unifying_assumption_instance_to_display = (pattern: Ast, unifier: Substitution) => {
  const instance = apply_substitution_ast(unifier, pattern)
  return ast_to_display(instance)
}

const runTacticButton: Ref<HTMLElement | null> = ref(null)

// Validity checker state
import type { ValidityResult } from 'src/components/MacLogicConstructor/prover/types';
const validityChecking = ref(false)
const validityResult = ref<ValidityResult | null>(null)
const showInvalidDialog = ref(false)
let validityCheckGeneration = 0  // Counter to ignore stale results
let validityAbortController: AbortController | null = null

// Auto-prover state
const autoProving = ref(false)
const autoProofResult = shallowRef<SerializedProofLine[] | null>(null)
const autoProveFailed = ref(false)
const autoProveError = ref<string | null>(null)
const showAutoProofDialog = ref(false)
const autoProofRequest = new AutoProofRequestGuard()

// Auto-proof window position and drag state
const autoProofPos = ref({ x: 100, y: 100 })
const autoProofZIndex = ref(1000)
const autoProofWindowRef = ref<HTMLElement | null>(null)
let dragOffset = { x: 0, y: 0 }
let autoProofNaturalSize = { w: 400, h: 200 }
const autoProofMeasuring = ref(false)

const autoProofWindowStyle = computed(() => {
  const style: Record<string, any> = {
    left: `${autoProofPos.value.x}px`,
    top: `${autoProofPos.value.y}px`,
    zIndex: autoProofZIndex.value,
  }
  if (!autoProofMeasuring.value) {
    style.width = `${autoProofNaturalSize.w}px`
    style.height = `${autoProofNaturalSize.h}px`
  }
  return style
})

const bringAutoProofToFront = () => {
  autoProofZIndex.value += 1
}

const getDrawerBounds = () => {
  return getAutoProofDrawerBounds(window.innerWidth, leftDrawerOpen.value)
}

const getAutoProofVerticalBounds = () => {
  const headerEl = document.querySelector('.q-header')
  const footerEl = document.querySelector('.q-footer')
  const headerH = headerEl ? Math.ceil(headerEl.getBoundingClientRect().height) : 50
  const footerH = footerEl ? Math.ceil(footerEl.getBoundingClientRect().height) : 50
  const top = headerH + 6
  const bottom = Math.max(top, window.innerHeight - footerH - 6)
  return { top, bottom }
}

// Removes the document listeners of the drag in progress, if there is one.
let stopDragAutoProof: (() => void) | null = null

const startDragAutoProof = (e: MouseEvent) => {
  stopDragAutoProof?.()
  dragOffset = { x: e.clientX - autoProofPos.value.x, y: e.clientY - autoProofPos.value.y }
  const onMouseMove = (ev: MouseEvent) => {
    const newX = ev.clientX - dragOffset.x
    const newY = ev.clientY - dragOffset.y
    const bounds = getDrawerBounds()
    const vBounds = getAutoProofVerticalBounds()
    autoProofPos.value = {
      x: Math.max(bounds.left, Math.min(newX, bounds.right - autoProofNaturalSize.w)),
      y: Math.max(vBounds.top, Math.min(newY, Math.max(vBounds.top, vBounds.bottom - autoProofNaturalSize.h)))
    }
  }
  const onMouseUp = () => {
    document.removeEventListener('mousemove', onMouseMove)
    document.removeEventListener('mouseup', onMouseUp)
    if (stopDragAutoProof === onMouseUp) stopDragAutoProof = null
  }
  document.addEventListener('mousemove', onMouseMove)
  document.addEventListener('mouseup', onMouseUp)
  stopDragAutoProof = onMouseUp
}

const moveAutoProofWithKeyboard = (event: KeyboardEvent) => {
  if (event.target !== event.currentTarget) return
  const distance = event.shiftKey ? 50 : 10
  const directions: Record<string, [number, number]> = {
    ArrowLeft: [-distance, 0],
    ArrowRight: [distance, 0],
    ArrowUp: [0, -distance],
    ArrowDown: [0, distance],
  }
  const direction = directions[event.key]
  if (!direction) return
  event.preventDefault()
  const bounds = getDrawerBounds()
  const vBounds = getAutoProofVerticalBounds()
  autoProofPos.value = moveAutoProofPosition(
    autoProofPos.value,
    { x: direction[0], y: direction[1] },
    bounds,
    autoProofNaturalSize,
    vBounds.bottom,
    vBounds.top
  )
}
const autoProveTimeout = ref(10)
const timeoutOptions = [
  { label: '5s', value: 5 },
  { label: '10s', value: 10 },
  { label: '30s', value: 30 },
  { label: '60s', value: 60 },
]

// Enter released in a text field, a select, a menu or anywhere inside a dialog belongs to that control.
const enter_belongs_to_target = (target: EventTarget | null): boolean =>
  target instanceof Element &&
  target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), .q-field, .q-menu, .q-dialog') !== null

// Enter applies the selected rule, but only when nothing else on screen could be meant by it.
const keyup_event_listener = (event: KeyboardEvent) => {
  if (event.code !== 'Enter') return
  if (enter_belongs_to_target(event.target)) return
  // An error or a request for input is showing: Enter must not apply a rule behind it.
  if (defined(display_error.value) || defined(state.value.error) || defined(state.value.request)) return
  // Any other dialog (custom problem entry, invalid sub-problem, ...) is open.
  if (showInvalidDialog.value || document.querySelector('.q-dialog') !== null) return
  if (runTacticButton.value !== null && can_run_tactic.value) {
    try {
      // @ts-ignore
      runTacticButton.value.click()
    } catch (error) {
      // Not raised inside a Vue handler, so onErrorCaptured never sees it.
      report_fatal_error(error, 'applying the selected rule with Enter', undefined)
    }
  }
}

onMounted(() => {
  window.addEventListener('keyup', keyup_event_listener)
})

onUnmounted(() => {
  window.removeEventListener('keyup', keyup_event_listener)
  stopDragAutoProof?.()
  autoProofRequest.cancel()
  validityAbortController?.abort()
})

const selected_tactic_rule: Ref<Ast | undefined> = computed(() => sig.lookup(con(selected_tactic.value)))
const main_problem_string_split = computed(() => main_problem_string.value.split('⊢').map((s) => s.trim()))
const main_problem_string = computed(() => defined(state.value.main_problem) ? sequent_to_display(state.value.main_problem) : '')
const current_problem_string = computed(() => current_problem_display_from_state(state.value))

const ic = ref(new InteractionController(interaction))
const state = computed(() => ic.value.state)

const maclogic_inputs_to_problem_command_string = (inputs: MacLogicInput[]): string => {
  const input_to_problem_command = (input: MacLogicInput): ProblemCommand => {
    if (input.type === 'SequentOrTheoremSubstitution')
      return { type: 'SequentOrTheoremSubstitution', value: Object.entries(input.value).map(([key, ps]) => [key, ast_to_display(ps.proof)]) }
    if (input.type === 'QuantifierShiftSubstitution') {
      const l = input.value.proof as Lambda
      return { type: 'QuantifierShiftSubstitution', value: { variable: l.bound.id, scope: ast_to_display(l.scope) } }
    }
    // Dangerous cast, but should be fine in most cases.
    return input as ProblemCommand
  }
  const problem_command_to_string = (pc: ProblemCommand): string => {
    return `{ type: '${pc.type}', value: ${pc.type === 'SequentOrTheoremSubstitution' ? `[${pc.value.map(([key, ast]) => `['${key}', '${ast}']`)}]` : is_string(pc.value) ? `'${pc.value}'` : pc.value} }`
  }
  return `[\n\t${inputs.map((input) => `${problem_command_to_string(input_to_problem_command(input))}`).join(',\n\t')}\n]`
}

const custom_problem_pressed = () => {
  show_custom_problem_dialog.value = true
  visible_tactics.value = tactic_options
  ic.value.restart()
}

const show_custom_problem_dialog = ref(false)

const restart_problem = () => {
  const [as, c] = main_problem_string_split.value
  ic.value.restart()
  start_with_text(as, c)
}

const can_undo = computed(() => state.value.can_undo)
const can_redo = computed(() => state.value.can_redo)
const can_run_tactic = computed(() =>
  selected_tactic.value !== '' &&
  state.value.mode === 'EnterTactic' &&
  validityResult.value?.valid !== false  // Disable if definitely invalid
)

const canAutoProve = computed(() =>
  state.value.mode === 'EnterTactic' &&
  defined(current_problem.value) &&
  !autoProving.value &&
  validityResult.value?.valid !== false
)

const runAutoProve = async () => {
  if (!defined(current_problem.value)) return
  const thisGeneration = autoProofRequest.begin()
  autoProving.value = true
  autoProofResult.value = null
  autoProveFailed.value = false
  autoProveError.value = null
  try {
    const [as, c] = current_problem_string.value.split('⊢').map((s) => s.trim())
    const { promise, abort } = autoProveAsync(as, c, autoProveTimeout.value * 1000)
    if (!autoProofRequest.attachAbort(thisGeneration, abort)) return
    const result = await promise
    if (!autoProofRequest.isCurrent(thisGeneration)) return
    autoProofRequest.finish(thisGeneration)
    autoProofResult.value = result
    if (result === null) {
      autoProveFailed.value = true
    } else {
      // Show window off-screen first to measure its natural size
      // Render off-screen with no max-width/max-height to measure natural size
      autoProofMeasuring.value = true
      autoProofPos.value = { x: -9999, y: -9999 }
      showAutoProofDialog.value = true
      await nextTick()
      await new Promise(resolve => requestAnimationFrame(resolve))
      if (!autoProofRequest.isCurrent(thisGeneration)) return
      const el = autoProofWindowRef.value
      const elW = el ? el.offsetWidth : 400
      const elH = el ? el.offsetHeight : 200
      // Cap natural size to available space between drawers, header, and footer
      const bounds = getDrawerBounds()
      const vBounds = getAutoProofVerticalBounds()
      const availW = Math.max(0, bounds.right - bounds.left)
      const availH = Math.max(0, vBounds.bottom - vBounds.top)
      const needsVScroll = elH > availH
      autoProofNaturalSize = {
        w: Math.max(0, Math.min(elW + (needsVScroll ? 18 : 0), availW)),
        h: Math.max(0, Math.min(elH, availH))
      }
      autoProofMeasuring.value = false
      // Align to right side of available area, always staying above the footer
      autoProofPos.value = {
        x: Math.max(bounds.left, bounds.right - autoProofNaturalSize.w),
        y: Math.max(vBounds.top, Math.min(
          Math.round(window.innerHeight * 0.15),
          Math.max(vBounds.top, vBounds.bottom - autoProofNaturalSize.h)
        )),
      }
    }
  } catch (e) {
    if (autoProofRequest.isCurrent(thisGeneration)) {
      if (e instanceof Error && e.name === 'AbortError') {
        // Cancelled by user or superseded by a newer request.
      } else if (e instanceof Error && e.name === 'TimeoutError') {
        console.warn('Auto-prove timed out:', e)
        autoProveFailed.value = true
      } else {
        console.error('Auto-prove error:', e)
        autoProveError.value = e instanceof Error ? e.message : String(e)
      }
    }
  } finally {
    if (autoProofRequest.isCurrent(thisGeneration)) {
      autoProofRequest.finish(thisGeneration)
      autoProving.value = false
    }
  }
}

const dismissAutoProof = () => {
  autoProofRequest.cancel()
  showAutoProofDialog.value = false
  autoProofResult.value = null
  autoProveFailed.value = false
  autoProveError.value = null
  autoProving.value = false
}

const start = (s: Sequent) => {
  ic.value.restart()
  visible_tactics.value = tactic_options
  start_with_sequent(s)
}

// Only plain strings are kept. The component instance handed to onErrorCaptured must never be stored
// or stringified: in a production build JSON.stringify on it throws (circular structure), and that
// exception, raised while rendering this layout, left the page frozen with no dialog at all.
type ErrorToDisplay = {
  message: string
  info: string
  component: string | undefined
  state: string | undefined
}

const display_error: Ref<ErrorToDisplay | undefined> = ref(undefined)

const describe_or_undefined = (describe: () => unknown): string | undefined => {
  try {
    const description = describe()
    return is_string(description) && description.length > 0 ? description : undefined
  } catch {
    return undefined
  }
}

const report_fatal_error = (error: unknown, info: string, vm: any) => {
  console.error('MacLogic caught an unexpected error:', error)
  display_error.value = {
    message: describe_or_undefined(() => error instanceof Error ? (error.message || error.name) : String(error)) ?? 'Unknown error',
    info: describe_or_undefined(() => info) ?? '',
    component: describe_or_undefined(() => vm?.$options?.name ?? vm?.$options?.__name),
    state: describe_or_undefined(() => JSON.stringify(display_maclogic_state(state.value), null, 2))
  }
}

// The interaction controller restores the last valid state when a step throws, so dismissing is safe.
const dismiss_fatal_error = () => {
  display_error.value = undefined
}

const restart_after_fatal_error = () => {
  display_error.value = undefined
  try {
    if (state.value.mode === 'EnterProblem' || !defined(state.value.main_problem))
      ic.value.restart()
    else
      restart_problem()
  } catch (error) {
    console.error('Could not restart the problem; returning to problem selection:', error)
    ic.value.restart()
  }
}

const reload_page = () => {
  window.location.reload()
}

// selected_tactic_rule
// main_problem_string_split
// main_problem_string
// current_problem_string
// show_custom_problem_dialog
// can_undo
// can_redo
// can_run_tactic
// display_error
// leftDrawerOpen
// selected_tactic
// visible_tactic
// display_tactic
// tactic_options
// splitter_model
// current_problem
// current_problem_display
// expanded_derivation_ids
// derivation_tree

onErrorCaptured((error: unknown, vm, info: string) => {
  report_fatal_error(error, info, vm)
  return false
})

const run_tactic = (t: TacticId) => {
  ic.value.step({ type: 'Tactic', value: t })
}

const start_with_sequent = (s: Sequent) => {
  show_custom_problem_dialog.value = false
  ic.value.step({ type: 'Problem', value: s })
}

const leftDrawerOpen = ref(true)
const toggleLeftDrawer = () => {
  leftDrawerOpen.value = !leftDrawerOpen.value
}

const start_with_text = (as: string, c: string) => {
  const s = ip.parse_and_elaborate_sequent(as, c)
  if (!is_sequent(s)) return
  start(s)
}

const problem_selected = (description: ProblemDescription) => {
  ic.value.restart()
  start_with_text(description.assumptions, description.conclusion)
  // Visible tactics are now set automatically by the watch on current_problem
  // based on whether the problem contains quantifiers
}

type TacticRow = TacticId[] | string | undefined

const selected_tactic: Ref<TacticId | ''> = ref('')
const visible_tactics: Ref<TacticRow[]> = ref([])
const tactic_display = computed(() => tactic_to_display(selected_tactic.value))

// Propositional-only tactic options (no quantifiers)
const propositional_tactic_options: TacticRow[] = [
  'Rules of Inference',
  ['impi', 'impe'],
  ['andi', 'ande', 'df'],
  ['noti', 'note', 'dn'],
  ['oril', 'orir', 'ore'],
  undefined,
  'Sequents and Theorems',
  ['lemma'],
  ['ds', 'mt', 'dn+'],
  ['lem', 'efq'],
  ['com_and', 'com_or', 'com_bic'],
  ['pmi1', 'pmi2'],
  ['dem1', 'dem2'],
  ['dem3', 'dem4'],
  ['dem5', 'dem6'],
  ['dem7', 'dem8'],
  ['imp1', 'imp2'],
  ['neg_imp1', 'neg_imp2'],
  ['dist1', 'dist2'],
  ['dist3', 'dist4'],
  ['sdn_and1', 'sdn_and2'],
  ['sdn_and3', 'sdn_and4'],
  ['sdn_and5', 'sdn_and6'],
  ['sdn_or1', 'sdn_or2'],
  ['sdn_or3', 'sdn_or4'],
  ['sdn_or5', 'sdn_or6'],
  ['sdn_con1', 'sdn_con2'],
  ['sdn_con3', 'sdn_con4'],
  ['sdn_con5', 'sdn_con6'],
  ['sdn_bic1', 'sdn_bic2'],
  ['sdn_bic3', 'sdn_bic4'],
  ['sdn_bic5', 'sdn_bic6'],
]

// Full tactic options (including quantifier rules)
const tactic_options: TacticRow[] = [
  'Rules of Inference',
  ['impi', 'impe'],
  ['andi', 'ande', 'df'],
  ['noti', 'note', 'dn'],
  ['oril', 'orir', 'ore'],
  ['foralli', 'foralle'],
  ['existsi', 'existse'],
  undefined,
  'Sequents and Theorems',
  ['lemma'],
  ['ds', 'mt', 'dn+'],
  ['lem', 'efq'],
  ['avu', 'ave'],
  ['qs1', 'qs2'],
  ['qs3', 'qs4'],
  ['com_and', 'com_or', 'com_bic'],
  ['pmi1', 'pmi2'],
  ['dem1', 'dem2'],
  ['dem3', 'dem4'],
  ['dem5', 'dem6'],
  ['dem7', 'dem8'],
  ['imp1', 'imp2'],
  ['neg_imp1', 'neg_imp2'],
  ['dist1', 'dist2'],
  ['dist3', 'dist4'],
  ['sdn_and1', 'sdn_and2'],
  ['sdn_and3', 'sdn_and4'],
  ['sdn_and5', 'sdn_and6'],
  ['sdn_or1', 'sdn_or2'],
  ['sdn_or3', 'sdn_or4'],
  ['sdn_or5', 'sdn_or6'],
  ['sdn_con1', 'sdn_con2'],
  ['sdn_con3', 'sdn_con4'],
  ['sdn_con5', 'sdn_con6'],
  ['sdn_bic1', 'sdn_bic2'],
  ['sdn_bic3', 'sdn_bic4'],
  ['sdn_bic5', 'sdn_bic6'],
]

const constant_name_ml_reason = (name: string): string => ({
    'andel': '&E',
    'ander': '&E',
    'andi': '&I',
    'impe': '→E',
    'impi': '→I',
    'note': '~E',
    'noti': '~I',
    'dn': 'DN',
    'oril': '∨I_left',
    'orir': '∨I_right',
    'ore': '∨E',
    'dfl': 'defn',
    'dfr': 'defn',
    'existse': '∃E',
    'existsi': '∃I',
    'foralle': '∀E',
    'foralli': '∀I',
    'efq': 'EFQ',
    'lem': 'LEM',
    'mt': 'MT',
    'ds': 'DS',
    'dn+': 'DN+',
    'lemma': 'Lemma',
    'qs1': 'QS',
    'qs2': 'QS',
    'qs3': 'QS',
    'qs4': 'QS',
    'avu': 'AV',
    'ave': 'AV',
    'com_and': 'Com',
    'com_or': 'Com',
    'com_bic': 'Com',
    'pmi1': 'PMI',
    'pmi2': 'PMI',
    'dem1': 'DeM',
    'dem2': 'DeM',
    'dem3': 'DeM',
    'dem4': 'DeM',
    'dem5': 'DeM',
    'dem6': 'DeM',
    'dem7': 'DeM',
    'dem8': 'DeM',
    'imp1': 'Imp',
    'imp2': 'Imp',
    'neg_imp1': 'Neg-Imp',
    'neg_imp2': 'Neg-Imp',
    'dist1': 'Dist',
    'dist2': 'Dist',
    'dist3': 'Dist',
    'dist4': 'Dist',
    'sdn_and1': 'SDN',
    'sdn_and2': 'SDN',
    'sdn_and3': 'SDN',
    'sdn_and4': 'SDN',
    'sdn_and5': 'SDN',
    'sdn_and6': 'SDN',
    'sdn_or1': 'SDN',
    'sdn_or2': 'SDN',
    'sdn_or3': 'SDN',
    'sdn_or4': 'SDN',
    'sdn_or5': 'SDN',
    'sdn_or6': 'SDN',
    'sdn_con1': 'SDN',
    'sdn_con2': 'SDN',
    'sdn_con3': 'SDN',
    'sdn_con4': 'SDN',
    'sdn_con5': 'SDN',
    'sdn_con6': 'SDN',
    'sdn_bic1': 'SDN',
    'sdn_bic2': 'SDN',
    'sdn_bic3': 'SDN',
    'sdn_bic4': 'SDN',
    'sdn_bic5': 'SDN',
    'sdn_bic6': 'SDN'
}[name] ?? name)

const splitter_model = ref(50)

const current_problem_from_state = (state: MacLogicState): SubProblem => {
  return first(state.problem_stack)
}

const current_problem_display_from_state = (state: MacLogicState): string => {
  const current_problem: SubProblem = current_problem_from_state(state)
  if (!defined(current_problem))
    return 'N/A'
  return sequent_to_display(current_problem.sequent)
}

const current_problem = computed(() => !is_empty(state.value.problem_stack) ? current_problem_from_state(state.value) : undefined)
const current_problem_display = computed(() => defined(current_problem.value) ? current_problem_to_display(current_problem.value.sequent) : {
  assumptions: [],
  conclusion: ''
})

// Keep dialog in sync with validity result - close if result is no longer invalid
watch(validityResult, (newResult) => {
  if (newResult?.valid !== false) {
    showInvalidDialog.value = false
  }
})

// Automatically check validity when current problem changes
watch(current_problem, async (newProblem) => {
  // Increment generation to invalidate any pending results
  const thisGeneration = ++validityCheckGeneration
  validityAbortController?.abort()
  validityAbortController = null
  showInvalidDialog.value = false
  autoProofRequest.cancel()
  autoProving.value = false
  showAutoProofDialog.value = false
  autoProofResult.value = null
  autoProveFailed.value = false
  autoProveError.value = null
  if (newProblem && newProblem.sequent) {
    // Update visible tactics based on whether problem has quantifiers
    const hasQuants = sequentHasQuantifiers(newProblem.sequent)
    visible_tactics.value = hasQuants ? tactic_options : propositional_tactic_options

    validityChecking.value = true
    validityResult.value = null
    const abortController = new AbortController()
    validityAbortController = abortController
    try {
      const tpgInput = sequentToTpgInput(newProblem.sequent)
      const result = await checkValidityAsync(tpgInput, 10000, abortController.signal)
      // Only apply result if this is still the current generation
      if (thisGeneration === validityCheckGeneration) {
        validityResult.value = result
        // Show invalid dialog only if definitely invalid (not timeout/unknown)
        if (result && result.valid === false && !result.error) {
          showInvalidDialog.value = true
        }
      }
    } catch (error) {
      console.error('Error checking validity:', error)
      if (thisGeneration === validityCheckGeneration) {
        validityResult.value = { valid: null, error: error instanceof Error ? error.message : String(error) }
      }
    } finally {
      if (thisGeneration === validityCheckGeneration) {
        if (validityAbortController === abortController) validityAbortController = null
        validityChecking.value = false
      }
    }
  } else {
    validityResult.value = null
    // A check that was in flight has just been aborted; its `finally` no longer owns the flag.
    validityChecking.value = false
  }
}, { immediate: true })

const problem_tree_ids = (tree: ProblemTree | undefined): number[] => {
  if (!defined(tree)) return []
  if (is_split_problem(tree)) return [tree.id, ...tree.children.flatMap(problem_tree_ids)]
  return [tree.id]
}

const expanded_derivation_ids = computed(() => problem_tree_ids(state.value.problem_tree))

const derivation_tree = computed(() => {
  return derivation_tree_from_problem_tree(state.value.problem_tree)
})

const derivation_tree_from_problem_tree = (tree: ProblemTree | undefined) => {
  if (!defined(tree))
    return []
  const seq_string = sequent_to_display(tree.seq)
  if (is_current_problem(tree))
    return [{ id: tree.id, label: `${seq_string} --- Current Problem` }]
  if (is_open_problem(tree))
    // @ts-ignore because tree is never for no reason
    return [{ id: tree.id, label: seq_string }]
  if (is_closed_problem(tree))
    // @ts-ignore because tree is never for no reason
    return [{ id: tree.id, label: `${seq_string} ■` }]
  if (is_split_problem(tree))
    return [{ 
      // @ts-ignore because tree is never for no reason
      id: tree.id,
      // @ts-ignore because tree is never for no reason
      label: `${seq_string} | Using ${tactic_to_display(tree.reason)}`,
      // @ts-ignore because tree is never for no reason
      children: tree.children.map(derivation_tree_from_problem_tree).reduce((acc, nodes) => [...acc, ...nodes]),
      expanded: true,
      expandable: true
    }]
  return []
}

const assert_def = <T>(t: T | undefined | null): T => {
  if (!defined(t) || t === null) throw new Error('Value not defined!')
  return t
}
</script>

<style scoped>
.auto-proof-window {
  position: fixed;
  min-width: 0;
  max-width: calc(100vw - 10px);
  max-height: calc(100vh - 112px);
  background: white;
  border: 1px solid #ccc;
  border-radius: 6px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.25);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.auto-proof-measuring {
  max-width: none !important;
  max-height: none !important;
  overflow: visible !important;
}

.auto-proof-measuring .auto-proof-body {
  flex: none !important;
  overflow: visible !important;
  max-height: none !important;
}

.auto-proof-titlebar {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 8px 6px 14px;
  background: #424242;
  cursor: grab;
  user-select: none;
}

.auto-proof-titlebar:active {
  cursor: grabbing;
}

.auto-proof-title {
  color: white;
  font-weight: 500;
  font-size: 14px;
}

.auto-proof-body {
  flex: 1 1 auto;
  min-height: 0;
  padding: 16px;
  overflow: auto;
}

.fatal-error-state {
  max-height: 30vh;
  overflow: auto;
  margin: 0;
  font-size: 12px;
}
</style>
