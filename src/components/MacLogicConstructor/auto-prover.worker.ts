/**
 * Web Worker for auto-prover — runs proof search off the main thread.
 *
 * Input:  { assumptions: string, conclusion: string, timeoutMs: number }
 * Output: { proof: SerializedProofLine[] | null, error?: string }
 */

import { autoProve } from './auto_prover'
import { MacLogicIIInputerParser } from './interfaces/maclogic_ii_input_parser'
import { is_sequent } from 'coastline/src/construction/sequent'
import { MacLogicIIDisplay } from './interfaces/maclogic_ii_display'
import type { ProofLine } from './linear_proof2'

export interface SerializedProofLine {
    assumption_lines: number[]
    line_number: number
    statement: string
    reason: string
    dependencies: number[]
}

export interface AutoProveRequest {
    requestId: number
    assumptions: string
    conclusion: string
    timeoutMs: number
}

export interface AutoProveResponse {
    requestId: number
    proof: SerializedProofLine[] | null
    error?: string
}

const ip = new MacLogicIIInputerParser()
const display = new MacLogicIIDisplay()

function serializeProofLine(line: ProofLine): SerializedProofLine {
    return {
        assumption_lines: line.assumption_lines,
        line_number: line.line_number,
        statement: display.ast_to_display(line.statement),
        reason: line.reason,
        dependencies: line.dependencies
    }
}

self.onmessage = (e: MessageEvent<AutoProveRequest>) => {
    const { requestId, assumptions, conclusion, timeoutMs } = e.data
    try {
        const parsed = ip.parse_and_elaborate_sequent(assumptions, conclusion)
        if (!is_sequent(parsed)) {
            self.postMessage({ requestId, proof: null, error: 'Failed to parse sequent' } as AutoProveResponse)
            return
        }
        const result = autoProve(parsed, timeoutMs)
        const response: AutoProveResponse = {
            requestId,
            proof: result !== null ? result.map(serializeProofLine) : null
        }
        self.postMessage(response)
    } catch (err) {
        self.postMessage({
            requestId,
            proof: null,
            error: err instanceof Error ? err.message : String(err)
        } as AutoProveResponse)
    }
}
