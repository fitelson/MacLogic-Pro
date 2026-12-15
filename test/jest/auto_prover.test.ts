import { try_parse_then_elaborate_sequent } from '../../src/components/MacLogicConstructor/parse_then_elaborate'
import { autoProve } from '../../src/components/MacLogicConstructor/auto_prover'
import { display_proof } from '../../src/components/MacLogicConstructor/linear_proof2'

const prove = (assumptions: string, conclusion: string) => {
    const sequent = try_parse_then_elaborate_sequent(assumptions, conclusion)
    return autoProve(sequent)
}

const expectProvable = (assumptions: string, conclusion: string) => {
    const result = prove(assumptions, conclusion)
    if (result === null) {
        throw new Error(`Expected provable: ${assumptions} ⊢ ${conclusion}`)
    }
    return result
}

const expectUnprovable = (assumptions: string, conclusion: string) => {
    const result = prove(assumptions, conclusion)
    if (result !== null) {
        throw new Error(
            `Expected unprovable: ${assumptions} ⊢ ${conclusion}\n`
            + `But got proof:\n${JSON.stringify(display_proof(result), null, 2)}`
        )
    }
}

// ── Trivial / Closure ──────────────────────────────────────────

describe('closure', () => {
    test('P ⊢ P', () => {
        expectProvable('P', 'P')
    })
    test('P, Q ⊢ P', () => {
        expectProvable('P, Q', 'P')
    })
    test('P, Q ⊢ Q', () => {
        expectProvable('P, Q', 'Q')
    })
})

// ── Conjunction ────────────────────────────────────────────────

describe('conjunction', () => {
    test('P, Q ⊢ P & Q', () => {
        expectProvable('P, Q', 'P & Q')
    })
    test('P & Q ⊢ P', () => {
        expectProvable('P & Q', 'P')
    })
    test('P & Q ⊢ Q', () => {
        expectProvable('P & Q', 'Q')
    })
    test('P & Q ⊢ Q & P', () => {
        expectProvable('P & Q', 'Q & P')
    })
    test('(P & Q) & R ⊢ P & (Q & R)', () => {
        expectProvable('(P & Q) & R', 'P & (Q & R)')
    })
})

// ── Implication ────────────────────────────────────────────────

describe('implication', () => {
    test('⊢ P → P', () => {
        expectProvable('', 'P -> P')
    })
    test('P, P → Q ⊢ Q', () => {
        expectProvable('P, P -> Q', 'Q')
    })
    test('P → Q, Q → R ⊢ P → R', () => {
        expectProvable('P -> Q, Q -> R', 'P -> R')
    })
    test('⊢ P → (Q → P)', () => {
        expectProvable('', 'P -> (Q -> P)')
    })
    test('P → (Q → R) ⊢ (P & Q) → R', () => {
        expectProvable('P -> (Q -> R)', '(P & Q) -> R')
    })
})

// ── Negation ───────────────────────────────────────────────────

describe('negation', () => {
    test('P, ~P ⊢ Q', () => {
        expectProvable('P, ~P', 'Q')
    })
    test('P → Q, ~Q ⊢ ~P', () => {
        expectProvable('P -> Q, ~Q', '~P')
    })
})

// ── Disjunction ────────────────────────────────────────────────

describe('disjunction', () => {
    test('P ⊢ P ∨ Q', () => {
        expectProvable('P', 'P \\/ Q')
    })
    test('Q ⊢ P ∨ Q', () => {
        expectProvable('Q', 'P \\/ Q')
    })
    test('P ∨ Q, P → R, Q → R ⊢ R', () => {
        expectProvable('P \\/ Q, P -> R, Q -> R', 'R')
    })
    test('P ∨ Q ⊢ Q ∨ P', () => {
        expectProvable('P \\/ Q', 'Q \\/ P')
    })
})

// ── Biconditional ──────────────────────────────────────────────

describe('biconditional', () => {
    test('P <-> Q ⊢ P -> Q', () => {
        expectProvable('P <-> Q', 'P -> Q')
    })
    test('P <-> Q ⊢ Q -> P', () => {
        expectProvable('P <-> Q', 'Q -> P')
    })
})

// ── Classical (requires DN) ────────────────────────────────────

describe('classical', () => {
    test('⊢ P ∨ ~P (excluded middle)', () => {
        expectProvable('', 'P \\/ ~P')
    })
    test('⊢ ~~P → P', () => {
        expectProvable('', '~~P -> P')
    })
    test('((P → Q) → P) → P (Peirce)', () => {
        expectProvable('', '((P -> Q) -> P) -> P')
    })
})

// ── De Morgan's Laws ─────────────────────────────────────────

describe('De Morgan', () => {
    test('~(P & Q) ⊢ ~P ∨ ~Q', () => {
        expectProvable('~(P & Q)', '~P \\/ ~Q')
    })
    test('~P ∨ ~Q ⊢ ~(P & Q)', () => {
        expectProvable('~P \\/ ~Q', '~(P & Q)')
    })
    test('~(P ∨ Q) ⊢ ~P & ~Q', () => {
        expectProvable('~(P \\/ Q)', '~P & ~Q')
    })
    test('~P & ~Q ⊢ ~(P ∨ Q)', () => {
        expectProvable('~P & ~Q', '~(P \\/ Q)')
    })
})

// ── Contraposition ───────────────────────────────────────────

describe('contraposition', () => {
    test('P → Q ⊢ ~Q → ~P', () => {
        expectProvable('P -> Q', '~Q -> ~P')
    })
    test('~Q → ~P ⊢ P → Q', () => {
        expectProvable('~Q -> ~P', 'P -> Q')
    })
    test('P → ~Q ⊢ Q → ~P', () => {
        expectProvable('P -> ~Q', 'Q -> ~P')
    })
    test('~P → Q ⊢ ~Q → P', () => {
        expectProvable('~P -> Q', '~Q -> P')
    })
})

// ── Distribution ─────────────────────────────────────────────

describe('distribution', () => {
    test('P & (Q ∨ R) ⊢ (P & Q) ∨ (P & R)', () => {
        expectProvable('P & (Q \\/ R)', '(P & Q) \\/ (P & R)')
    })
    test('(P & Q) ∨ (P & R) ⊢ P & (Q ∨ R)', () => {
        expectProvable('(P & Q) \\/ (P & R)', 'P & (Q \\/ R)')
    })
    test('P ∨ (Q & R) ⊢ (P ∨ Q) & (P ∨ R)', () => {
        expectProvable('P \\/ (Q & R)', '(P \\/ Q) & (P \\/ R)')
    })
    test('(P ∨ Q) & (P ∨ R) ⊢ P ∨ (Q & R)', () => {
        expectProvable('(P \\/ Q) & (P \\/ R)', 'P \\/ (Q & R)')
    })
})

// ── Material Conditional ────────────────────────────────────

describe('material conditional', () => {
    test('P → Q ⊢ ~P ∨ Q', () => {
        expectProvable('P -> Q', '~P \\/ Q')
    })
    test('~P ∨ Q ⊢ P → Q', () => {
        expectProvable('~P \\/ Q', 'P -> Q')
    })
    test('~(P → Q) ⊢ P & ~Q', () => {
        expectProvable('~(P -> Q)', 'P & ~Q')
    })
    test('P & ~Q ⊢ ~(P → Q)', () => {
        expectProvable('P & ~Q', '~(P -> Q)')
    })
})

// ── Tautologies (no premises) ───────────────────────────────

describe('tautologies', () => {
    test('⊢ P → (Q → (P & Q))', () => {
        expectProvable('', 'P -> (Q -> (P & Q))')
    })
    test('⊢ (P & Q) → (Q & P)', () => {
        expectProvable('', '(P & Q) -> (Q & P)')
    })
    test('⊢ (P → Q) → ((Q → R) → (P → R))', () => {
        expectProvable('', '(P -> Q) -> ((Q -> R) -> (P -> R))')
    })
    test('⊢ (P → (Q → R)) → ((P & Q) → R)', () => {
        expectProvable('', '(P -> (Q -> R)) -> ((P & Q) -> R)')
    })
    test('⊢ ((P & Q) → R) → (P → (Q → R))', () => {
        expectProvable('', '((P & Q) -> R) -> (P -> (Q -> R))')
    })
    test('⊢ (P ∨ Q) → (Q ∨ P)', () => {
        expectProvable('', '(P \\/ Q) -> (Q \\/ P)')
    })
    test('⊢ ~~P <-> P', () => {
        expectProvable('', '~~P <-> P')
    })
    test('⊢ ~(P & ~P)', () => {
        expectProvable('', '~(P & ~P)')
    })
    test('⊢ P ∨ ~P ∨ Q', () => {
        expectProvable('', '(P \\/ ~P) \\/ Q')
    })
})

// ── Harder classical theorems ───────────────────────────────

describe('harder classical', () => {
    test('⊢ ((P → Q) ∨ (Q → P))', () => {
        expectProvable('', '(P -> Q) \\/ (Q -> P)')
    })
    test('⊢ (P → Q) ∨ (P → ~Q)', () => {
        expectProvable('', '(P -> Q) \\/ (P -> ~Q)')
    })
    test('⊢ ~(P <-> ~P)', () => {
        expectProvable('', '~(P <-> ~P)')
    })
    test('⊢ ((P → Q) → P) → P (Peirce, again)', () => {
        expectProvable('', '((P -> Q) -> P) -> P')
    })
    test('⊢ (P → Q) → (~P ∨ Q)', () => {
        expectProvable('', '(P -> Q) -> (~P \\/ Q)')
    })
    test('⊢ (~P → P) → P', () => {
        expectProvable('', '(~P -> P) -> P')
    })
    test('⊢ (P → Q) ∨ (Q → R)', () => {
        expectProvable('', '(P -> Q) \\/ (Q -> R)')
    })
})

// ── Multi-step / complex ────────────────────────────────────

describe('multi-step', () => {
    test('P → Q, Q → R, R → S ⊢ P → S', () => {
        expectProvable('P -> Q, Q -> R, R -> S', 'P -> S')
    })
    test('P ∨ Q, ~P ⊢ Q (disjunctive syllogism)', () => {
        expectProvable('P \\/ Q, ~P', 'Q')
    })
    test('P → Q, P → ~Q ⊢ ~P', () => {
        expectProvable('P -> Q, P -> ~Q', '~P')
    })
    test('P ∨ (Q ∨ R) ⊢ (P ∨ Q) ∨ R (or-assoc)', () => {
        expectProvable('P \\/ (Q \\/ R)', '(P \\/ Q) \\/ R')
    })
    test('(P ∨ Q) ∨ R ⊢ P ∨ (Q ∨ R) (or-assoc reverse)', () => {
        expectProvable('(P \\/ Q) \\/ R', 'P \\/ (Q \\/ R)')
    })
    test('P <-> Q ⊢ (P & Q) ∨ (~P & ~Q)', () => {
        expectProvable('P <-> Q', '(P & Q) \\/ (~P & ~Q)')
    })
    test('(P → R) & (Q → R) ⊢ (P ∨ Q) → R', () => {
        expectProvable('(P -> R) & (Q -> R)', '(P \\/ Q) -> R')
    })
    test('(A ∨ B) & (C ∨ D) ⊢ (B ∨ C) ∨ (A & D)', () => {
        expectProvable('(A \\/ B) & (C \\/ D)', '(B \\/ C) \\/ (A & D)')
    })
    test('~(A ↔ B), ~(B ↔ C), ~(C ↔ A) ⊢ ⊥ (pigeonhole)', () => {
        const sequent = try_parse_then_elaborate_sequent(
            '~(A <-> B), ~(B <-> C), ~(C <-> A)', 'absurd')
        const result = autoProve(sequent, 10000)
        expect(result).not.toBeNull()
    }, 15000)
    test('4-atom biconditional', () => {
        const sequent = try_parse_then_elaborate_sequent(
            '(A <-> B) <-> (C <-> D)', '(A <-> C) <-> (B <-> D)')
        const result = autoProve(sequent, 10000)
        expect(result).not.toBeNull()
    }, 15000)
})

// ── Hard multi-premise ──────────────────────────────────────

describe('hard multi-premise', () => {
    test('(A∨B)→(C&D), (~E∨C)→((F∨G)→H), (~I→J)→(G&(H→~K)) ⊢ K→(~A∨~I)', () => {
        const sequent = try_parse_then_elaborate_sequent(
            '(A \\/ B) -> (C & D), (~E \\/ C) -> ((F \\/ G) -> H), (~I -> J) -> (G & (H -> ~K))',
            'K -> (~A \\/ ~I)')
        const result = autoProve(sequent, 10000)
        expect(result).not.toBeNull()
    }, 15000)

    test('A→B, (B∨C)→D, D→~A ⊢ ~A', () => {
        expectProvable('A -> B, (B \\/ C) -> D, D -> ~A', '~A')
    })

    test('R→(V→(S∨T)), ~(S∨T) ⊢ R→~V', () => {
        expectProvable('R -> (V -> (S \\/ T)), ~(S \\/ T)', 'R -> ~V')
    })

    test('⊢ ((P&(Q→R))→S)↔((¬P∨(Q∨S))&(¬P∨(¬R∨S)))', () => {
        const sequent = try_parse_then_elaborate_sequent(
            '', '((P & (Q -> R)) -> S) <-> ((~P \\/ (Q \\/ S)) & (~P \\/ (~R \\/ S)))')
        const result = autoProve(sequent, 10000)
        expect(result).not.toBeNull()
    }, 15000)
})

// ══════════════════════════════════════════════════════════════
// FOL (First-Order Logic) Tests
// ══════════════════════════════════════════════════════════════

// ── Universal Elimination ────────────────────────────────────

describe('foralle', () => {
    test('∀xFx ⊢ Fa', () => {
        expectProvable('\\AxFx', 'Fa')
    })
    test('∀x(Fx→Gx), Fa ⊢ Ga', () => {
        expectProvable('\\Ax(Fx -> Gx), Fa', 'Ga')
    })
    test('∀x(Fx→Gx), ∀x(Gx→Hx), Fa ⊢ Ha', () => {
        expectProvable('\\Ax(Fx -> Gx), \\Ax(Gx -> Hx), Fa', 'Ha')
    })
})

// ── Universal Introduction ───────────────────────────────────

describe('foralli', () => {
    test('∀xFx ⊢ ∀xFx', () => {
        expectProvable('\\AxFx', '\\AxFx')
    })
    test('∀x(Fx→Gx), ∀xFx ⊢ ∀xGx', () => {
        expectProvable('\\Ax(Fx -> Gx), \\AxFx', '\\AxGx')
    })
    test('∀x(Fx→Gx) ⊢ ∀x(Fx→Gx)', () => {
        expectProvable('\\Ax(Fx -> Gx)', '\\Ax(Fx -> Gx)')
    })
})

// ── Existential Introduction ─────────────────────────────────

describe('existsi', () => {
    test('Fa ⊢ ∃xFx', () => {
        expectProvable('Fa', '\\ExFx')
    })
    test('Fa, Ga ⊢ ∃x(Fx & Gx)', () => {
        expectProvable('Fa, Ga', '\\Ex(Fx & Gx)')
    })
})

// ── Existential Elimination ──────────────────────────────────

describe('existse', () => {
    test('∃xFx, ∀x(Fx→Gx) ⊢ ∃xGx', () => {
        expectProvable('\\ExFx, \\Ax(Fx -> Gx)', '\\ExGx')
    })
    test('∃x(Fx & Gx) ⊢ ∃xFx', () => {
        expectProvable('\\Ex(Fx & Gx)', '\\ExFx')
    })
})

// ── Mixed FOL ────────────────────────────────────────────────

describe('mixed FOL', () => {
    test('∀x(Fx→Gx), ∀x(Gx→Hx) ⊢ ∀x(Fx→Hx) (syllogism)', () => {
        expectProvable('\\Ax(Fx -> Gx), \\Ax(Gx -> Hx)', '\\Ax(Fx -> Hx)')
    })
    test('∃xFx ⊢ ∃xFx', () => {
        expectProvable('\\ExFx', '\\ExFx')
    })
    test('∀x~Fx ⊢ ~∃xFx', () => {
        expectProvable('\\Ax~Fx', '~\\ExFx')
    })
    test('~∃xFx ⊢ ∀x~Fx (classical)', () => {
        expectProvable('~\\ExFx', '\\Ax~Fx')
    })
})

// ── No-constant edge case ──────────────────────────────────

describe('no-constant edge case', () => {
    test('∀xFx ⊢ ∃xFx', () => {
        expectProvable('\\AxFx', '\\ExFx')
    })
    test('∀x(Fx→Gx), ∀xFx ⊢ ∃xGx', () => {
        expectProvable('\\Ax(Fx -> Gx), \\AxFx', '\\ExGx')
    })
})

// ── More complex FOL ──────────────────────────────────────────

describe('complex FOL', () => {
    test('∀x(Fx→Gx), ∀x(Gx→Hx), Fa ⊢ Ha & Ga', () => {
        expectProvable('\\Ax(Fx -> Gx), \\Ax(Gx -> Hx), Fa', 'Ha & Ga')
    })
    test('∀xFx ⊢ Fa & Fb', () => {
        expectProvable('\\AxFx', 'Fa & Fb')
    })
    test('∃x(Fx & Gx) ⊢ ∃xFx & ∃xGx', () => {
        expectProvable('\\Ex(Fx & Gx)', '\\ExFx & \\ExGx')
    })
    test('∀x(Fx ∨ Gx), ∀x~Fx ⊢ ∀xGx', () => {
        expectProvable('\\Ax(Fx \\/ Gx), \\Ax~Fx', '\\AxGx')
    })
    test('Fa, ∀x(Fx→Gx) ⊢ Ga & ∃xGx', () => {
        expectProvable('Fa, \\Ax(Fx -> Gx)', 'Ga & \\ExGx')
    })
    test('∀x(Fx↔Gx), Fa ⊢ Ga', () => {
        expectProvable('\\Ax(Fx <-> Gx), Fa', 'Ga')
    })
    test('∀x(Fx↔Gx) ⊢ ∀x(Gx→Fx)', () => {
        expectProvable('\\Ax(Fx <-> Gx)', '\\Ax(Gx -> Fx)')
    })
})

// ── Hard classical FOL ──────────────────────────────────────

describe('hard classical FOL', () => {
    test('∀x∀y∀z(Rxy→~Ryz) ⊢ ∃y∀x~Rxy', () => {
        const sequent = try_parse_then_elaborate_sequent(
            '\\Ax\\Ay\\Az(Rxy -> ~Ryz)', '\\Ey\\Ax~Rxy')
        const result = autoProve(sequent, 30000)
        expect(result).not.toBeNull()
    }, 35000)
    test('⊢ ∀x∃y∀z(∃uTxyu → ∃vTxzv) (hard pure FOL tautology)', () => {
        const sequent = try_parse_then_elaborate_sequent(
            '', '\\Ax\\Ey\\Az(\\EuTxyu -> \\EvTxzv)')
        const result = autoProve(sequent, 30000)
        expect(result).not.toBeNull()
    }, 35000)
    test('multi-premise FOL with existentials and universals', () => {
        const sequent = try_parse_then_elaborate_sequent(
            '\\Ex(Fx & \\Ay((Gy & Hy) -> ~Sxy)), \\Ax\\Ay(((Fx & Gy) & Jy) -> ~Sxy), \\Ax\\Ay(((Fx & Gy) & Rxy) -> Sxy), \\Ex(Gx & (Jx \\/ Hx))',
            '\\Ex\\Ey((Fx & Gy) & ~Rxy)')
        const result = autoProve(sequent, 60000)
        expect(result).not.toBeNull()
    }, 65000)
})

// ── Hard classical FOL requiring deep existsi/foralli nesting ──────────

describe('hard classical FOL (deep)', () => {
    test('∀x∃y(Fx→Gy) ⊢ ∃x∀y(Fy→Gx)', () => {
        const sequent = try_parse_then_elaborate_sequent(
            '\\Ax\\Ey(Fx -> Gy)', '\\Ex\\Ay(Fy -> Gx)')
        const result = autoProve(sequent, 60000)
        expect(result).not.toBeNull()
    }, 65000)
})

// ── Alpha-equivalent existential conversion ──────────────────────────

describe('alpha-equivalent existential', () => {
    test('∃x(Sx & ∀y((Py & ∃z(Sz & Dyz))→Dyx)), ∀x(Px→∃y(Sy & Dxy)) ⊢ ∃x(Sx & ∀y(Py→Dyx))', () => {
        const sequent = try_parse_then_elaborate_sequent(
            '\\Ex(Sx & \\Ay((Py & \\Ez(Sz & Dyz)) -> Dyx)), \\Ax(Px -> \\Ey(Sy & Dxy))',
            '\\Ex(Sx & \\Ay(Py -> Dyx))')
        const result = autoProve(sequent, 10000)
        expect(result).not.toBeNull()
    }, 15000)
})

// ── User test problems ──────────────────────────────────────
describe('user test problems', () => {
    test('∃xFx→~∀yGy, ∀x(Kx→∃yJy), ∃y~Gy→∃xKx ⊢ ~∃xFx ∨ ∃yJy', () => {
        const sequent = try_parse_then_elaborate_sequent(
            '\\ExFx -> ~\\AyGy, \\Ax(Kx -> \\EyJy), \\Ey~Gy -> \\ExKx',
            '~\\ExFx \\/ \\EyJy')
        const result = autoProve(sequent, 30000)
        expect(result).not.toBeNull()
    }, 35000)
})

// ── Disjunction DN (classical disjunction requiring DN before elimination) ────
describe('disjunction DN', () => {
    test('∀x∀y∀z(~Rzy → Fxy) ⊢ ∀x∀y((∀z)Rzy ∨ Fxy)', () => {
        const sequent = try_parse_then_elaborate_sequent(
            '\\Ax\\Ay\\Az(~Rzy -> Fxy)', '\\Ax\\Ay(\\AzRzy \\/ Fxy)')
        const start = Date.now()
        const result = autoProve(sequent, 30000)
        const elapsed = Date.now() - start
        console.log(`Disjunction DN test: ${elapsed}ms`)
        expect(result).not.toBeNull()
    }, 35000)
})

// ── Unprovable FOL ──────────────────────────────────────────

describe('unprovable FOL', () => {
    test('∃xFx ⊬ ∀xFx', () => {
        expectUnprovable('\\ExFx', '\\AxFx')
    })
    test('∃xFx ⊬ Fa', () => {
        expectUnprovable('\\ExFx', 'Fa')
    })
    test('∀xFx ⊬ ∀xGx', () => {
        expectUnprovable('\\AxFx', '\\AxGx')
    })
    test('∃xFx ⊬ ∃xGx', () => {
        expectUnprovable('\\ExFx', '\\ExGx')
    })
})

// ── Completeness & timeout regressions ──────────────────────

describe('completeness and timeout regressions', () => {
    test('(((~~P & Q) → R) ∨ R) ⊢ ((~~P & Q) → R) (elim fallback after invertible intro)', () => {
        expectProvable('(((~~P & Q) -> R) \\/ R)', '((~~P & Q) -> R)')
    })
    test('P, (~(P & Q) & P) → Q ⊢ P & Q (whole-goal DN on conjunction)', () => {
        expectProvable('P, (~(P & Q) & P) -> Q', 'P & Q')
    })
    test('P, (~(P → Q) & P) → Q ⊢ P → Q (whole-goal DN on implication)', () => {
        expectProvable('P, (~(P -> Q) & P) -> Q', 'P -> Q')
    })
    test('Fa, (~∀xFx & Fa) → ∀xFx ⊢ ∀xFx (whole-goal DN on universal)', () => {
        expectProvable('Fa, (~\\AxFx & Fa) -> \\AxFx', '\\AxFx')
    })
    test('∀x∀yPxy, ∀x∀zPxz, (∀zPaz & Q) → R, Q ⊢ R (alpha-variant universal instances)', () => {
        expectProvable('\\Ax\\AyPxy, \\Ax\\AzPxz, (\\AzPaz & Q) -> R, Q', 'R')
    })
    test('∀x(Fx → ~~Q), Fa, ∀x(((Fx → ~~Q) & Fx) → R), ~R ⊢ ⊥ (saturation reuse after MP)', () => {
        expectProvable('\\Ax(Fx -> ~~Q), Fa, \\Ax(((Fx -> ~~Q) & Fx) -> R), ~R', 'absurd')
    })
    test('~(P & Q) → P, ((~(P & Q) → P) ∨ Q) → ~~(P & Q), R ⊢ P & Q (direct ~~G implication via DN)', () => {
        expectProvable('~(P & Q) -> P, ((~(P & Q) -> P) \\/ Q) -> ~~(P & Q), R', 'P & Q')
    })
    test('∀x(Fx → ~~Q), Fa → ~~Q, Fa, ((Fa → ~~Q) & Fa) → R, ~R ⊢ ⊥ (existing universal instance consumed)', () => {
        expectProvable('\\Ax(Fx -> ~~Q), Fa -> ~~Q, Fa, ((Fa -> ~~Q) & Fa) -> R, ~R', 'absurd')
    })
    test('~(∀xFx → A), ~(∀yFy → A), Q, (∀yFy & Q) → A ⊢ ⊥ (preserve binder names in negative cache)', () => {
        expectProvable('~(\\AxFx -> A), ~(\\AyFy -> A), Q, (\\AyFy & Q) -> A', 'absurd')
    })
    test('timeout stops promptly on branching disjunctions', () => {
        const sequent = try_parse_then_elaborate_sequent(
            'A \\/ B, C \\/ D, E \\/ F, G \\/ H, I \\/ J, K \\/ L, M \\/ N, O \\/ P, Q \\/ R',
            'Z'
        )
        const start = Date.now()
        const result = autoProve(sequent, 50)
        const elapsed = Date.now() - start
        expect(result).toBeNull()
        expect(elapsed).toBeLessThan(500)
    })
    test('eigenvariable renaming overflows to primed MacLogic constants (a\', b\', ...)', () => {
        const all16 = 'Fa, Fb, Fc, Fd, Fe, Ff, Fg, Fh, Fi, Fj, Fk, Fl, Fm, Fn, Fo, Fp'
        const result = expectProvable(all16, '\\Ax(Gx -> Gx)')
        const displayed = display_proof(result).map(l => l.statement).join('\n')
        expect(displayed).toContain("a'")
        expect(displayed).not.toMatch(/v\d+/)
    })
    test('Pelletier #71 n=3 (3-atom biconditional) proves and linearizes quickly', () => {
        const start = Date.now()
        expectProvable('', 'A <-> (B <-> (C <-> (A <-> (B <-> C))))')
        expect(Date.now() - start).toBeLessThan(2000)
    })
    test('Pelletier #71 n=4 (4-atom biconditional) proves and linearizes quickly', () => {
        const start = Date.now()
        expectProvable('', 'A <-> (B <-> (C <-> (D <-> (A <-> (B <-> (C <-> D))))))')
        expect(Date.now() - start).toBeLessThan(2000)
    })
    test('Pelletier #71 n=5 (5-atom biconditional) proves and linearizes quickly', () => {
        const start = Date.now()
        expectProvable('', 'A <-> (B <-> (C <-> (D <-> (E <-> (A <-> (B <-> (C <-> (D <-> E))))))))')
        expect(Date.now() - start).toBeLessThan(5000)
    })
    test('alpha-variant let binder does not break quantified premise lookup (H1)', () => {
        expectProvable('\\AxFx, \\AyFy & A', '\\AxFx & A')
        expectProvable('\\AyFy & A, \\AxFx', '\\AxFx & A')
        expectProvable('\\AxFx, ~~\\AyFy', '\\AxFx & \\AyFy')
        expectProvable('\\ExFx, \\EyFy & A', '\\ExFx & A')
        expectProvable('\\AxFx, A -> \\AyFy, A', '\\AxFx & A')
        expectProvable('\\Ax(Fx -> Gx), \\Ay(Fy -> Gy) & Fa', '\\Ax(Fx -> Gx) & Ga')
    })
})
