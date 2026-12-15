import { ProblemDirectory } from 'src/components/MacLogicConstructor/problem_browser';

const all_propositional_tactics = ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore', 'df', 'mt', 'ds', 'pmi1', 'pmi2', 'dn+', 'dem1', 'dem2', 'dem3', 'dem4', 'dem5', 'dem6', 'dem7', 'dem8', 'imp1', 'imp2', 'neg_imp1', 'neg_imp2', 'com_and', 'com_or', 'com_bic', 'dist1', 'dist2', 'sdn_and1', 'sdn_and2', 'sdn_and3', 'sdn_and4', 'sdn_and5', 'sdn_and6', 'sdn_or1', 'sdn_or2', 'sdn_or3', 'sdn_or4', 'sdn_or5', 'sdn_or6', 'sdn_con1', 'sdn_con2', 'sdn_con3', 'sdn_con4', 'sdn_con5', 'sdn_con6', 'sdn_bic1', 'sdn_bic2', 'sdn_bic3', 'sdn_bic4', 'sdn_bic5', 'sdn_bic6', 'lem']

export const root_directory: ProblemDirectory = {
    type: 'ProblemDirectory',
    name: 'Modern Logic',
    entries: [
        {
            type: 'ProblemDirectory',
            name: 'Chapter 4',
            entries: [
                {
                    type: 'ProblemDirectory',
                    name: 'Section 2',
                    entries: [
                        {
                            type: 'ProblemDirectory',
                            name: 'Examples',
                            entries: [
                                {
                                    type: 'ProblemDescription',
                                    name: '1',
                                    assumptions: 'A & B, C & D, (A & D) → H',
                                    conclusion: 'H',
                                    allowed_tactics: ['ande', 'andi', 'impe']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '2',
                                    assumptions: 'A & (B & C)',
                                    conclusion: 'C & (B & A)',
                                    allowed_tactics: ['ande', 'andi', 'impe']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '3',
                                    assumptions: 'A → (B → (C → D)), C & (A & B)',
                                    conclusion: 'D',
                                    allowed_tactics: ['ande', 'andi', 'impe']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '4',
                                    assumptions: 'R → (S → T), S',
                                    conclusion: 'R → T',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '5',
                                    assumptions: '((A & B) & C) → D',
                                    conclusion: 'C → (B → (A → D))',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '6',
                                    assumptions: 'A',
                                    conclusion: 'B → A',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '7',
                                    assumptions: 'A → (B → C)',
                                    conclusion: '(A → B) → (A → C)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi']
                                },
                            ]
                        },
                        {
                            type: 'ProblemDirectory',
                            name: 'Exercises',
                            entries: [
                                {
                                    type: 'ProblemDescription',
                                    name: '1',
                                    assumptions: 'A → B, B → C',
                                    conclusion: 'A → C',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '2',
                                    assumptions: 'A → B, A → C',
                                    conclusion: 'A → (B & C)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '3',
                                    assumptions: 'A',
                                    conclusion: 'B → (A & B)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '4',
                                    assumptions: 'A → B',
                                    conclusion: '(A & C) → (B & C)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '5',
                                    assumptions: '(A & B) → C',
                                    conclusion: 'A → (B → C)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '6',
                                    assumptions: 'A → (B → C)',
                                    conclusion: '(A & B) → C',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '7',
                                    assumptions: '(A & B) → C, A',
                                    conclusion: 'B → C',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '8',
                                    assumptions: 'A → B',
                                    conclusion: '(C → A) → (C → B)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '9',
                                    assumptions: 'A & (A → (A & B))',
                                    conclusion: 'B',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '10',
                                    assumptions: 'A → (A → B)',
                                    conclusion: 'A → B',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '11',
                                    assumptions: '(A & B) → (C & D)',
                                    conclusion: '[(A & B) → C] & [(A & B) → D]',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '12',
                                    assumptions: 'C → A, C → (A → B)',
                                    conclusion: 'C → (A & B)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '13',
                                    assumptions: 'A → (B → C), (A & D) → E, C → D',
                                    conclusion: '(A & B) → E',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '14',
                                    assumptions: 'A → (B → C)',
                                    conclusion: 'B → (A → C)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '15',
                                    assumptions: 'A → (B → C), D → B',
                                    conclusion: 'A → (D → C)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '16',
                                    assumptions: 'A → B',
                                    conclusion: 'A → (C → B)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '17',
                                    assumptions: 'A & (B & C)',
                                    conclusion: 'A → (B → C)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '18',
                                    assumptions: 'B & C',
                                    conclusion: '(A → B) & (A → C)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi']
                                },
                            ]
                        }
                    ]
                },
                {
                    type: 'ProblemDirectory',
                    name: 'Section 3',
                    entries: [
                        {
                            type: 'ProblemDirectory',
                            name: 'Examples',
                            entries: [
                                {
                                    type: 'ProblemDescription',
                                    name: '1',
                                    assumptions: '',
                                    conclusion: 'A → A',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '2',
                                    assumptions: '',
                                    conclusion: '(A → B) → ((B → C) → (A → C))',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi']
                                },
                            ]
                        },
                        {
                            type: 'ProblemDirectory',
                            name: 'Exercises',
                            entries: [
                                {
                                    type: 'ProblemDescription',
                                    name: '1',
                                    assumptions: '',
                                    conclusion: '(A & B) → (B & A)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '2',
                                    assumptions: '',
                                    conclusion: '(A → B) → (A → B)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '3',
                                    assumptions: '',
                                    conclusion: 'A → (B → A)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '4',
                                    assumptions: '',
                                    conclusion: '[A → (B & C)] → [(A → B) & (A → C)]',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '5',
                                    assumptions: '',
                                    conclusion: '[(A → A) → B] → B',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi']
                                }
                            ]
                        }
                    ]
                },
                {
                    type: 'ProblemDirectory',
                    name: 'Section 4',
                    entries: [
                        {
                            type: 'ProblemDirectory',
                            name: 'Examples',
                            entries: [
                                {
                                    type: 'ProblemDescription',
                                    name: '1',
                                    assumptions: 'A → B, ~B',
                                    conclusion: '~A',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '2',
                                    assumptions: '~B',
                                    conclusion: '~(A & B)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '3',
                                    assumptions: '~(A & B)',
                                    conclusion: 'A → ~B',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '4',
                                    assumptions: '~(A & ~B)',
                                    conclusion: 'A → B',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '5',
                                    assumptions: 'B, ~B',
                                    conclusion: 'A',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn']
                                }
                            ]
                        },
                        {
                            type: 'ProblemDirectory',
                            name: 'Exercises',
                            entries: [
                                {
                                    type: 'ProblemDescription',
                                    name: '1',
                                    assumptions: 'A → ~B',
                                    conclusion: 'B → ~A',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '2',
                                    assumptions: '',
                                    conclusion: '~(A & ~A)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '3',
                                    assumptions: 'A',
                                    conclusion: '~~A',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '4',
                                    assumptions: '~~A → B, ~B',
                                    conclusion: '~~~A',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '5',
                                    assumptions: 'A → B',
                                    conclusion: '~(A & ~B)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '6',
                                    assumptions: '~(A & B), A',
                                    conclusion: '~B',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '7',
                                    assumptions: 'A',
                                    conclusion: '~(B & ~(A & B))',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '8',
                                    assumptions: '',
                                    conclusion: '(A & ~A) → B',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '9',
                                    assumptions: 'B → (A & ~A)',
                                    conclusion: '~B',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '10',
                                    assumptions: 'A → B, A → ~B',
                                    conclusion: '~A',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '11',
                                    assumptions: '(A & B) → ~A',
                                    conclusion: 'A → ~B',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '12',
                                    assumptions: '(A & ~B) → B',
                                    conclusion: 'A → B',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '13',
                                    assumptions: 'A → B, B → ~A',
                                    conclusion: '~A',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '14',
                                    assumptions: 'A → (B → C)',
                                    conclusion: '~C → ~(A & B)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '15',
                                    assumptions: 'A → ~(B & C), B → C',
                                    conclusion: 'A → ~B',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '16',
                                    assumptions: 'A, A → C, ~B → ~C',
                                    conclusion: '~(A → ~B)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '17',
                                    assumptions: '',
                                    conclusion: '(~A → A) → A',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '18',
                                    assumptions: '(A & ~B) → ~A',
                                    conclusion: 'A → B',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '19',
                                    assumptions: '',
                                    conclusion: '~⋏',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '20a',
                                    assumptions: '~A',
                                    conclusion: 'A → ⋏',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '20b',
                                    assumptions: 'A → ⋏',
                                    conclusion: '~A',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '21',
                                    assumptions: '~A',
                                    conclusion: 'A → B',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '22a',
                                    assumptions: '~(A → B)',
                                    conclusion: 'A & ~B',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '22b',
                                    assumptions: 'A & ~B',
                                    conclusion: '~(A → B)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '23',
                                    assumptions: '~(A & B), ~(A & ~B)',
                                    conclusion: '~A',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '24',
                                    assumptions: '~(A → ~A), ~(B → ~B), ~(A & B)',
                                    conclusion: '⋏',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '25',
                                    assumptions: 'A → ~(B → C)',
                                    conclusion: '(A → B) & (A → ~C)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '26',
                                    assumptions: '',
                                    conclusion: '~{[~(A & B) & ~(A & ~B)] & [~(~A & B) & ~(~A & ~B)]}',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn']
                                }
                            ]
                        }
                    ]
                },
                {
                    type: 'ProblemDirectory',
                    name: 'Section 5',
                    entries: [
                        {
                            type: 'ProblemDirectory',
                            name: 'Examples',
                            entries: [
                                {
                                    type: 'ProblemDescription',
                                    name: '1',
                                    assumptions: '(A ∨ (D & E)) → B',
                                    conclusion: 'A → B',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '2',
                                    assumptions: '(A & B) ∨ (A & C)',
                                    conclusion: 'A',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '3',
                                    assumptions: 'A ∨ B, ~B',
                                    conclusion: 'A',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '4',
                                    assumptions: 'A & (B ∨ C)',
                                    conclusion: '(A & B) ∨ (A & C)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '5',
                                    assumptions: '~A & ~B',
                                    conclusion: '~(A ∨ B)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '6',
                                    assumptions: 'A ∨ (B ∨ C)',
                                    conclusion: '(A ∨ B) ∨ C',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '7',
                                    assumptions: '',
                                    conclusion: 'A ∨ ~A',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                            ]
                        },
                        {
                            type: 'ProblemDirectory',
                            name: 'Exercises',
                            entries: [
                                {
                                    type: 'ProblemDescription',
                                    name: '1',
                                    assumptions: '(A ∨ B) → C',
                                    conclusion: 'A → C',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '2',
                                    assumptions: 'A → B, (B ∨ C) → D, D → ~A',
                                    conclusion: '~A',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '3',
                                    assumptions: 'A ∨ B',
                                    conclusion: 'B ∨ A',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '4',
                                    assumptions: 'A ∨ ~~B',
                                    conclusion: 'A ∨ B',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '5',
                                    assumptions: 'A ∨ A',
                                    conclusion: 'A',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '6',
                                    assumptions: 'A → (B ∨ C), ~B & ~C',
                                    conclusion: '~A',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '7',
                                    assumptions: 'A ∨ ⋏',
                                    conclusion: 'A',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '8',
                                    assumptions: 'A ∨ B, A → B, B → A',
                                    conclusion: 'A & B',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '9',
                                    assumptions: '(A & B) ∨ (A & C)',
                                    conclusion: 'A & (B ∨ C)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '10',
                                    assumptions: 'A ∨ B',
                                    conclusion: '(A → B) → B',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '11',
                                    assumptions: '(A → ⋏) ∨ (B → ⋏), B',
                                    conclusion: '~A',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '12',
                                    assumptions: '~(A → ~A), ~(A ∨ B)',
                                    conclusion: '⋏',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '13',
                                    assumptions: 'A ∨ B',
                                    conclusion: '~(~A & ~B)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '14a',
                                    assumptions: 'A & B',
                                    conclusion: '~(~A ∨ ~B)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '14b',
                                    assumptions: '~(~A ∨ ~B)',
                                    conclusion: 'A & B',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '15',
                                    assumptions: '~(~A & ~B)',
                                    conclusion: 'A ∨ B',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '16a',
                                    assumptions: '~A ∨ ~B',
                                    conclusion: '~(A & B)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '16b',
                                    assumptions: '~(A & B)',
                                    conclusion: '~A ∨ ~B',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '17a',
                                    assumptions: 'A → B',
                                    conclusion: '~A ∨ B',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '17b',
                                    assumptions: '~A ∨ B',
                                    conclusion: 'A → B',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '18a',
                                    assumptions: '~(A → B)',
                                    conclusion: '~(~A ∨ B)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '18b',
                                    assumptions: '~(~A ∨ B)',
                                    conclusion: '~(A → B)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '19',
                                    assumptions: '(A ∨ B) ∨ C',
                                    conclusion: 'A ∨ (B ∨ C)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '20a',
                                    assumptions: 'A ∨ (B & C)',
                                    conclusion: '(A ∨ B) & (A ∨ C)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '20b',
                                    assumptions: '(A ∨ B) & (A ∨ C)',
                                    conclusion: 'A ∨ (B & C)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '21',
                                    assumptions: '~(A ∨ (B & C))',
                                    conclusion: '~(A ∨ B) ∨ ~(A ∨ C)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '22',
                                    assumptions: 'A → (~B ∨ ~C), ~C → ~D, B',
                                    conclusion: '~A ∨ ~D',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore']
                                }


                            ]
                        }
                    ]
                },
                {
                    type: 'ProblemDirectory',
                    name: 'Section 6',
                    entries: [
                        {
                            type: 'ProblemDirectory',
                            name: 'Examples',
                            entries: [
                                {
                                    type: 'ProblemDescription',
                                    name: '1',
                                    assumptions: '',
                                    conclusion: 'A ↔ A',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore', 'df']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '2',
                                    assumptions: 'A ↔ ~B',
                                    conclusion: '~(A ↔ B)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore', 'df']
                                }
                            ]
                        },
                        {
                            type: 'ProblemDirectory',
                            name: 'Exercises',
                            entries: [
                                {
                                    type: 'ProblemDescription',
                                    name: '1',
                                    assumptions: 'A, A ↔ B',
                                    conclusion: 'B',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore', 'df']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '2',
                                    assumptions: 'A ↔ B',
                                    conclusion: 'B ↔ A',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore', 'df']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '3',
                                    assumptions: '(A & B) ↔ A',
                                    conclusion: 'A → B',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore', 'df']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '4',
                                    assumptions: '(A ∨ B) ↔ A',
                                    conclusion: 'B → A',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore', 'df']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '5',
                                    assumptions: '~A, A ↔ B',
                                    conclusion: '~B',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore', 'df']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '6a',
                                    assumptions: '~A ↔ ~B',
                                    conclusion: 'A ↔ B',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore', 'df']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '6b',
                                    assumptions: 'A ↔ B',
                                    conclusion: '~A ↔ ~B',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore', 'df']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '7a',
                                    assumptions: '~(A ↔ B)',
                                    conclusion: '~A ↔ B',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore', 'df']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '7b',
                                    assumptions: '~A ↔ B',
                                    conclusion: '~(A ↔ B)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore', 'df']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '8',
                                    assumptions: 'A & B',
                                    conclusion: 'A ↔ B',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore', 'df']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '9a',
                                    assumptions: 'A ↔ ~A',
                                    conclusion: 'A & ~A',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore', 'df']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '9b',
                                    assumptions: 'A & ~A',
                                    conclusion: 'A ↔ ~A',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore', 'df']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '10',
                                    assumptions: '(A ∨ B) ∨ C, B ↔ C',
                                    conclusion: 'C ∨ A',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore', 'df']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '11',
                                    assumptions: 'A → B, B → C, C → A',
                                    conclusion: '(A ↔ B) & ((B ↔ C) & (C ↔ A))',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore', 'df']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '12',
                                    assumptions: 'A ↔ (B ∨ C), B → D, C → E',
                                    conclusion: 'D ∨ (E ∨ ~A)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore', 'df']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '13a',
                                    assumptions: '(A & B) ↔ (A & C)',
                                    conclusion: 'A → (B ↔ C)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore', 'df']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '13b',
                                    assumptions: 'A → (B ↔ C)',
                                    conclusion: '(A & B) ↔ (A & C)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore', 'df']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '14',
                                    assumptions: '~A ∨ C, ~B ∨ ~C',
                                    conclusion: 'A → ~(A ↔ B)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore', 'df']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '15a',
                                    assumptions: 'A ↔ (B ↔ C)',
                                    conclusion: '(A ↔ B) ↔ C',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore', 'df']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '15b',
                                    assumptions: '(A ↔ B) ↔ C',
                                    conclusion: 'A ↔ (B ↔ C)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore', 'df']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '16a',
                                    assumptions: 'A ↔ B',
                                    conclusion: '(A & B) ∨ (~A & ~B)',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore', 'df']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '16b',
                                    assumptions: '(A & B) ∨ (~A & ~B)',
                                    conclusion: 'A ↔ B',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore', 'df']
                                }
                            ]
                        }
                    ]
                },
                {
                    type: 'ProblemDirectory',
                    name: 'Section 8',
                    entries: [
                        {
                            type: 'ProblemDirectory',
                            name: 'Examples',
                            entries: [
                                {
                                    type: 'ProblemDescription',
                                    name: '1',
                                    assumptions: 'A → B, ~B',
                                    conclusion: '~A',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore', 'df', 'mt']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '2',
                                    assumptions: 'C → D, ~D',
                                    conclusion: '~C',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore', 'df', 'mt']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '3',
                                    assumptions: 'R → (V → (S ∨ T)), ~(S ∨ T)',
                                    conclusion: 'R → ~V',
                                    allowed_tactics: ['ande', 'andi', 'impe', 'impi', 'note', 'noti', 'dn', 'oril', 'orir', 'ore', 'df', 'mt']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '4',
                                    assumptions: 'R → ((S → T) ∨ V), ~(S → T), R → ~V',
                                    conclusion: '~R',
                                    allowed_tactics: all_propositional_tactics
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '5',
                                    assumptions: '',
                                    conclusion: '(A → B) ∨ (B → A)',
                                    allowed_tactics: all_propositional_tactics
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '6',
                                    assumptions: 'O → (S & (B ∨ R)), (~S ∨ X) & ((~B ∨ Y) & (~R ∨ Z)), ~X ∨ ~Y, O',
                                    conclusion: 'R',
                                    allowed_tactics: all_propositional_tactics
                                }
                            ]
                        },
                        {
                            type: 'ProblemDirectory',
                            name: 'Exercises',
                            entries: [
                                {
                                    type: 'ProblemDescription',
                                    name: '1',
                                    assumptions: '~A',
                                    conclusion: '~B → ~(A ∨ B)',
                                    allowed_tactics: all_propositional_tactics
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '2',
                                    assumptions: 'A → (B ∨ ~C), ~A → (B ∨ ~C), ~B',
                                    conclusion: '~C',
                                    allowed_tactics: all_propositional_tactics
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '3',
                                    assumptions: '',
                                    conclusion: 'A ∨ (A → B)',
                                    allowed_tactics: all_propositional_tactics
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '4',
                                    assumptions: '~B → A',
                                    conclusion: '(B → A) → A',
                                    allowed_tactics: all_propositional_tactics
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '5',
                                    assumptions: '',
                                    conclusion: '(A → B) → [(A → ~B) → ~A]',
                                    allowed_tactics: all_propositional_tactics
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '6',
                                    assumptions: '~[A → (B ∨ C)]',
                                    conclusion: '(B ∨ C) → A',
                                    allowed_tactics: all_propositional_tactics
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '7',
                                    assumptions: 'A → B, (~B → ~A) → (C → D), ~D',
                                    conclusion: '~C',
                                    allowed_tactics: all_propositional_tactics
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '8',
                                    assumptions: '(A ∨ B) → (A ∨ C)',
                                    conclusion: 'A ∨ (B → C)',
                                    allowed_tactics: all_propositional_tactics
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '9',
                                    assumptions: '(A & B) ↔ C, ~(C ∨ ~A)',
                                    conclusion: '~B',
                                    allowed_tactics: all_propositional_tactics
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '10a',
                                    assumptions: 'A → (B ∨ C)',
                                    conclusion: '(A → B) ∨ (A → C)',
                                    allowed_tactics: all_propositional_tactics
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '10b',
                                    assumptions: '(A → B) ∨ (A → C)',
                                    conclusion: 'A → (B ∨ C)',
                                    allowed_tactics: all_propositional_tactics
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '11',
                                    assumptions: '~(A & ~B) ∨ ~(~D & ~E), ~(E ∨ B), C → (~E → (~D & A))',
                                    conclusion: '~C',
                                    allowed_tactics: all_propositional_tactics
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '12',
                                    assumptions: '(A ∨ B) → (C & D), (~E ∨ C) → [(F ∨ G) → H], (~I→J)→[G&(H→~K)]',
                                    conclusion: 'K → (~A ∨ ~I)',
                                    allowed_tactics: all_propositional_tactics
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '13',
                                    assumptions: '(A ↔ B) ↔ (C ↔ D)',
                                    conclusion: '(A ↔ C) ↔ (B ↔ D)',
                                    allowed_tactics: all_propositional_tactics
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '14',
                                    assumptions: '(A ∨ B) & (C ∨ D)',
                                    conclusion: '(B ∨ C) ∨ (A & D)',
                                    allowed_tactics: all_propositional_tactics
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '15',
                                    assumptions: '~(A ↔ B), ~(B ↔ C), ~(C ↔ A)',
                                    conclusion: '⋏',
                                    allowed_tactics: all_propositional_tactics
                                },
                            ]
                        }
                    ]
                }
            ]
        },
        {
            type: 'ProblemDirectory',
            name: 'Chapter 6',
            entries: [
                {
                    type: 'ProblemDirectory',
                    name: 'Section 3',
                    entries: [
                        {
                            type: 'ProblemDirectory',
                            name: 'Examples',
                            entries: [
                                {
                                    type: 'ProblemDescription',
                                    name: '1',
                                    assumptions: 'A → Gb',
                                    conclusion: 'A → (∃x)Gx',
                                    allowed_tactics: [...all_propositional_tactics, 'existsi', 'foralle']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '2',
                                    assumptions: '(∀x)(Fx → Gx), Fa',
                                    conclusion: '(∃x)(~Gx → Hx)',
                                    allowed_tactics: [...all_propositional_tactics, 'existsi', 'foralle']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '3',
                                    assumptions: '(∀x)(Fx → Gx), (∀x)Fx',
                                    conclusion: '(∀x)Gx',
                                    allowed_tactics: [...all_propositional_tactics, 'existsi', 'foralle', 'foralli']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '5',
                                    assumptions: '~(∃x)(Fx & Gx)',
                                    conclusion: '(∀x)(Fx → ~Gx)',
                                    allowed_tactics: [...all_propositional_tactics, 'existsi', 'foralle', 'foralli']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '6',
                                    assumptions: '~(∀x)Fx',
                                    conclusion: '(∃x)~Fx',
                                    allowed_tactics: [...all_propositional_tactics, 'existsi', 'foralle', 'foralli']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '7',
                                    assumptions: '(∀x)(Fx → (∀y)Gy)',
                                    conclusion: '(∀x)(∀y)(Fx → Gy)',
                                    allowed_tactics: [...all_propositional_tactics, 'existsi', 'foralle', 'foralli']
                                }
                            ]
                        },
                        {
                            type: 'ProblemDirectory',
                            name: 'Exercises',
                            entries: [
                                {
                                    type: 'ProblemDescription',
                                    name: '1a',
                                    assumptions: '(∀x)Fx & (∀x)Gx',
                                    conclusion: '(∀x)(Fx & Gx)',
                                    allowed_tactics: [...all_propositional_tactics, 'existsi', 'foralle', 'foralli']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '1b',
                                    assumptions: '(∀x)(Fx & Gx)',
                                    conclusion: '(∀x)Fx & (∀x)Gx',
                                    allowed_tactics: [...all_propositional_tactics, 'existsi', 'foralle', 'foralli']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '2',
                                    assumptions: '(∀x)~Fx',
                                    conclusion: '(∃x)(Fx → Gx)',
                                    allowed_tactics: [...all_propositional_tactics, 'existsi', 'foralle', 'foralli']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '3',
                                    assumptions: '(∀x)(Fx → Gx)',
                                    conclusion: '(∀x)Fx → (∀x)Gx',
                                    allowed_tactics: [...all_propositional_tactics, 'existsi', 'foralle', 'foralli']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '4',
                                    assumptions: '(∀x)Fx ∨ (∀x)Gx',
                                    conclusion: '(∀x)(Fx ∨ Gx)',
                                    allowed_tactics: [...all_propositional_tactics, 'existsi', 'foralle', 'foralli']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '5',
                                    assumptions: '~(∃x)Fx',
                                    conclusion: '(∀x)~Fx',
                                    allowed_tactics: [...all_propositional_tactics, 'existsi', 'foralle', 'foralli']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '6',
                                    assumptions: '(∃x)Fx → (∀x)Gx',
                                    conclusion: '(∀x)(Fx → Gx)',
                                    allowed_tactics: [...all_propositional_tactics, 'existsi', 'foralle', 'foralli']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '7',
                                    assumptions: '(∃x)Fx → Ga',
                                    conclusion: '(∃x)(Fx → Gx)',
                                    allowed_tactics: [...all_propositional_tactics, 'existsi', 'foralle', 'foralli']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '8',
                                    assumptions: '(∀x)(~Fx → ~Kx)',
                                    conclusion: '(∃x)((Fx & Kx) ∨ ~Kx)',
                                    allowed_tactics: [...all_propositional_tactics, 'existsi', 'foralle', 'foralli']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '9a',
                                    assumptions: '(∀x)(A & Fx)',
                                    conclusion: 'A & (∀x)Fx',
                                    allowed_tactics: [...all_propositional_tactics, 'existsi', 'foralle', 'foralli']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '9b',
                                    assumptions: 'A & (∀x)Fx',
                                    conclusion: '(∀x)(A & Fx)',
                                    allowed_tactics: [...all_propositional_tactics, 'existsi', 'foralle', 'foralli']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '10a',
                                    assumptions: '(∀x)(A → Fx)',
                                    conclusion: 'A → (∀x)Fx',
                                    allowed_tactics: [...all_propositional_tactics, 'existsi', 'foralle', 'foralli']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '10b',
                                    assumptions: 'A → (∀x)Fx',
                                    conclusion: '(∀x)(A → Fx)',
                                    allowed_tactics: [...all_propositional_tactics, 'existsi', 'foralle', 'foralli']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '11',
                                    assumptions: '(∀x)(∀y)(Fx → Gy)',
                                    conclusion: '(∀x)(Fx → (∀y)Gy)',
                                    allowed_tactics: [...all_propositional_tactics, 'existsi', 'foralle', 'foralli']
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '12',
                                    assumptions: '(∀x)(∀y)(Gy → Fx)',
                                    conclusion: '(∀x)((∀y)Gy → Fx)',
                                    allowed_tactics: [...all_propositional_tactics, 'existsi', 'foralle', 'foralli']
                                }
                            ]
                        }
                    ]
                },
                {
                    type: 'ProblemDirectory',
                    name: 'Section 4',
                    entries: [
                        {
                            type: 'ProblemDirectory',
                            name: 'Examples',
                            entries: [
                                {
                                    type: 'ProblemDescription',
                                    name: '1',
                                    assumptions: '(∃x)(Fx & Gx)',
                                    conclusion: '(∃x)Fx',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '4',
                                    assumptions: '(∀x)(Fx → Gx), (∃x)~Gx',
                                    conclusion: '(∃x)~Fx',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '5',
                                    assumptions: '(∃x)~Fx',
                                    conclusion: '~(∀x)Fx',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '6',
                                    assumptions: '(∃x)(Fx → A)',
                                    conclusion: '(∀x)Fx → A',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '7',
                                    assumptions: '(∃x)(∃y)(Fx & Gy)',
                                    conclusion: '(∃y)(∃x)(Gy & Fx)',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '8',
                                    assumptions: '(∀x)(∃y)(Fx & Gy)',
                                    conclusion: '(∃y)(∀x)(Fx & Gy)',
                                    allowed_tactics: []
                                }
                            ]
                        },
                        {
                            type: 'ProblemDirectory',
                            name: 'Exercises',
                            entries: [
                                {
                                    type: 'ProblemDirectory',
                                    name: 'I',
                                    entries: [
                                        {
                                            type: 'ProblemDescription',
                                            name: '1',
                                            assumptions: '(∃x)Fx, (∀x)(Fx → Gx)',
                                            conclusion: '(∃x)Gx',
                                            allowed_tactics: []
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '2a',
                                            assumptions: '(∃x)Fx ∨ (∃x)Gx',
                                            conclusion: '(∃x)(Fx ∨ Gx)',
                                            allowed_tactics: []
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '2b',
                                            assumptions: '(∃x)(Fx ∨ Gx)',
                                            conclusion: '(∃x)Fx ∨ (∃x)Gx',
                                            allowed_tactics: []
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '3',
                                            assumptions: '(∃x)(Fx & ~Gx), (∀x)(Hx → Gx)',
                                            conclusion: '(∃x)(Fx & ~Hx)',
                                            allowed_tactics: []
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '4',
                                            assumptions: '(∀x)~Fx',
                                            conclusion: '~(∃x)Fx',
                                            allowed_tactics: [],
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '5',
                                            assumptions: '(∀x)(Fx → (∀y)~Fy)',
                                            conclusion: '~(∃x)Fx',
                                            allowed_tactics: [],
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '6',
                                            assumptions: '(∃x)(Fx & ~Gx)',
                                            conclusion: '~(∀x)(Fx → Gx)',
                                            allowed_tactics: []
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '7',
                                            assumptions: '(∃x)(Fx & Gx), (∀x)[(∃y)Fy → Rx], (∀x)[(∃y)Gy → Sx]',
                                            conclusion: '(∀x)(Rx & Sx)',
                                            allowed_tactics: []
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '8',
                                            assumptions: '(∃x)(Fx ∨ (Gx & Hx)), (∀x)(~Gx ∨ ~Hx)',
                                            conclusion: '(∃x)Fx',
                                            allowed_tactics: [],
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '9',
                                            assumptions: '(∃x)(Fx & (Gx ∨ Hx))',
                                            conclusion: '(∃x)(Fx & Gx) ∨ (∃x)(Fx & Hx)',
                                            allowed_tactics: []
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '10',
                                            assumptions: '(∃x)(Fx ↔ Gx), (∀x)(Gx → (Hx → Jx))',
                                            conclusion: '(∃x)Jx ∨ ((∀x)Fx → (∃x)(Gx & ~Hx))',
                                            allowed_tactics: []
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '11',
                                            assumptions: '(∀x)(Fx & (∃y)Gy)',
                                            conclusion: '(∃x)(Fx & Gx)',
                                            allowed_tactics: []
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '12a',
                                            assumptions: '(∃x)(Fx & ~Fx)',
                                            conclusion: '(∀x)(Gx & ~Gx)',
                                            allowed_tactics: []
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '12b',
                                            assumptions: '(∀x)(Gx & ~Gx)',
                                            conclusion: '(∃x)(Fx & ~Fx)',
                                            allowed_tactics: []
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '13',
                                            assumptions: '(∃x)Gx',
                                            conclusion: '(∀x)(∃y)(Fx → Gy)',
                                            allowed_tactics: []
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '14',
                                            assumptions: '(∀x)(Fx → (∃y)Gy), (∀x)(~Fx → (∃y)Gy)',
                                            conclusion: '(∃z)Gz',
                                            allowed_tactics: []
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '15',
                                            assumptions: '',
                                            conclusion: '(∀x)((Fx → Gx) ∨ (Gx → Fx))',
                                            allowed_tactics: []
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '16',
                                            assumptions: '(∃x)Fx → (∃x)Gx',
                                            conclusion: '(∃x)(Fx → Gx)',
                                            allowed_tactics: []
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '17',
                                            assumptions: '',
                                            conclusion: '(∃x)(∀y)(Fx → Fy)',
                                            allowed_tactics: []
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '18',
                                            assumptions: '(∀x)(∃y)(Fx → Gy), (∀x)(∃y)(~Fx → Gy)',
                                            conclusion: '(∃z)Gz',
                                            allowed_tactics: []
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '19a',
                                            assumptions: '(∀x)(∀y)(Gy → Fx)',
                                            conclusion: '(∀x)((∃y)Gy → Fx)',
                                            allowed_tactics: []
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '19b',
                                            assumptions: '(∀x)((∃y)Gy → Fx)',
                                            conclusion: '(∀x)(∀y)(Gy → Fx)',
                                            allowed_tactics: []
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '20a',
                                            assumptions: '(∃x)(∀y)(Fx → Gy)',
                                            conclusion: '(∃x)(Fx → (∀y)Gy)',
                                            allowed_tactics: []
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '20b',
                                            assumptions: '(∃x)(Fx → (∀y)Gy)',
                                            conclusion: '(∃x)(∀y)(Fx → Gy)',
                                            allowed_tactics: []
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '21',
                                            assumptions: '(∃x)(∀y)(Fy → Gx)',
                                            conclusion: '(∀x)(∃y)(Fx → Gy)',
                                            allowed_tactics: []
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '22a',
                                            assumptions: '(∃x)(∀y)(Fx → Gy)',
                                            conclusion: '(∀x)Fx → (∀x)Gx',
                                            allowed_tactics: []
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '22b',
                                            assumptions: '(∀x)Fx → (∀x)Gx',
                                            conclusion: '(∃x)(∀y)(Fx → Gy)',
                                            allowed_tactics: []
                                        }
                                    ]
                                },
                                {
                                    type: 'ProblemDirectory',
                                    name: 'II',
                                    entries: [
                                        {
                                            type: 'ProblemDescription',
                                            name: '1a',
                                            assumptions: '(∃x)(A & Fx)',
                                            conclusion: 'A & (∃x)Fx',
                                            allowed_tactics: []
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '1b',
                                            assumptions: 'A & (∃x)Fx',
                                            conclusion: '(∃x)(A & Fx)',
                                            allowed_tactics: []
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '2a',
                                            assumptions: '(∃x)(A ∨ Fx)',
                                            conclusion: 'A ∨ (∃x)Fx',
                                            allowed_tactics: []
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '2b',
                                            assumptions: 'A ∨ (∃x)Fx',
                                            conclusion: '(∃x)(A ∨ Fx)',
                                            allowed_tactics: []
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '3a',
                                            assumptions: '(∀x)(A ∨ Fx)',
                                            conclusion: 'A ∨ (∀x)Fx',
                                            allowed_tactics: []
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '3b',
                                            assumptions: 'A ∨ (∀x)Fx',
                                            conclusion: '(∀x)(A ∨ Fx)',
                                            allowed_tactics: []
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '4',
                                            assumptions: '(∀x)Fx → A',
                                            conclusion: '(∃x)(Fx → A)',
                                            allowed_tactics: []
                                        }

                                    ]
                                },
                                {
                                    type: 'ProblemDirectory',
                                    name: 'III',
                                    entries: [
                                        {
                                            type: 'ProblemDescription',
                                            name: '1',
                                            assumptions: '',
                                            conclusion: '(∃x)[(∃y)Fy → Fx]',
                                            allowed_tactics: []
                                        },
                                        {
                                            type: 'ProblemDescription',
                                            name: '2',
                                            assumptions: '',
                                            conclusion: '(∃x)(Fx → (∀y)Fy)',
                                            allowed_tactics: []
                                        }
                                    ]
                                }
                            ]
                        }
                    ]
                },
                {
                    type: 'ProblemDirectory',
                    name: 'Section 5',
                    entries: [
                        {
                            type: 'ProblemDirectory',
                            name: 'Examples',
                            entries: [
                                {
                                    type: 'ProblemDescription',
                                    name: '1',
                                    assumptions: '~(∃x)(Fx & Gx) ∨ (∃x)~Gx, (∀y)Gy',
                                    conclusion: '(∀z)(Fz → ~Gz)',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '2',
                                    assumptions: '(∀x)Fx → A ',
                                    conclusion: '(∃x)(Fx → A)',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '3',
                                    assumptions: '(∀x)Fx, (∀y)Fy → (∀y)Gy',
                                    conclusion: '(∀z)Gz',
                                    allowed_tactics: []
                                }
                            ]
                        },
                        {
                            type: 'ProblemDirectory',
                            name: 'Exercises',
                            entries: [
                                {
                                    type: 'ProblemDescription',
                                    name: '1',
                                    assumptions: '~(∀x)(Fx → Gx)',
                                    conclusion: '(∃x)(Fx & ~Gx)',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '2',
                                    assumptions: '(∀x)(Fx → ~Gx)',
                                    conclusion: '~(∃x)(Fx & Gx)',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '3',
                                    assumptions: '(∃x)(Fx → (∃y)~Fy)',
                                    conclusion: '~(∀x)Fx',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '4',
                                    assumptions: '(∃x)Fx → ~(∀y)Gy, (∀x)(Kx → (∃y)Jy), (∃y)~Gy → (∃x)Kx',
                                    conclusion: '~(∃x)Fx ∨ (∃y)Jy',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '5',
                                    assumptions: '(∃x)Fx → (∀y)Gy',
                                    conclusion: '(∃x)(Fx → (∀y)Gy)',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '6a',
                                    assumptions: '(∀x)Fx',
                                    conclusion: '~(∃x)~Fx',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '6b',
                                    assumptions: '~(∃x)~Fx',
                                    conclusion: '(∀x)Fx',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '7a',
                                    assumptions: '(∃x)Fx',
                                    conclusion: '~(∀x)~Fx',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '7b',
                                    assumptions: '~(∀x)~Fx',
                                    conclusion: '(∃x)Fx',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '8',
                                    assumptions: '',
                                    conclusion: '(∃x)(∀y)(Fx → Fy)',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '9',
                                    assumptions: '',
                                    conclusion: '(∃x)(∀y)(∀z)((Fy → Gz) → (Fx → Gx))',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '10',
                                    assumptions: '(∀x)(∃y)(Fx → Gy)',
                                    conclusion: '(∃x)(∀y)(Fy → Gx)',
                                    allowed_tactics: []
                                }
                            ]
                        }
                    ]
                }
            ]
        },
        {
            type: 'ProblemDirectory',
            name: 'Chapter 8',
            entries: [
                {
                    type: 'ProblemDirectory',
                    name: 'Section 3',
                    entries: [
                        {
                            type: 'ProblemDirectory',
                            name: 'Examples',
                            entries: [
                                {
                                    type: 'ProblemDescription',
                                    name: '1',
                                    assumptions: '(∃x)(∀y)Lxy',
                                    conclusion: '(∀y)(∃x)Lxy',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '2',
                                    assumptions: '(∀x)(∃y)Rxy, (∀x)(∀y)(Rxy → Ryx)',
                                    conclusion: '(∀x)(∃y)(Rxy & Ryx)',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '3',
                                    assumptions: '(∀x)(Fx → Gx), (∀x)(∀y)(Rxy → Syx), (∀x)(∀y)(Sxy → Syx)',
                                    conclusion: '(∀x)[(∃y)(Fx & Rxy) → (∃y)(Gx & Sxy)]',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '4',
                                    assumptions: '(∀x)[(∃y)Tyx → (∀z)~Txz], (∀x)(∀y)(Tyx → Txx)',
                                    conclusion: '(∀x)(∀y)~Txy',
                                    allowed_tactics: []
                                }
                            ]
                        },
                        {
                            type: 'ProblemDirectory',
                            name: 'Exercises',
                            entries: [
                                {
                                    type: 'ProblemDescription',
                                    name: '1',
                                    assumptions: '(∀x)(Fx → (∀y)Rxy), ~Rab',
                                    conclusion: '~Fa',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '2',
                                    assumptions: '(∀x)(Fx → (∀y)(Gy → Rxy)), (∀x)(Hx → Gx)',
                                    conclusion: '(∀x)(∀y)((Fx & Hy) → Rxy)',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '3',
                                    assumptions: '(∃x)Fx → (∀x)(Fx → Gxa), (∃x)Hx → (∀x)(Hx → Jxa)',
                                    conclusion: '(∃x)(Fx & Hx) → (∃x)(∃y)(Gxy & Jxy)',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '4',
                                    assumptions: '(∀y)(∃x)((Fyy & Fyx) ∨ Fxy)',
                                    conclusion: '(∀y)(∃x)Fxy',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '5',
                                    assumptions: '(∀x)(∀y)(Rxy ↔ (Fy → Gx)), (∀z)Raz',
                                    conclusion: '(∃x)Fx → (∃x)Gx',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '6',
                                    assumptions: '(∀x)[(∃y)Rxy → (∀z)Rzx]',
                                    conclusion: '(∀x)(∀y)(Rxy → Ryx)',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '7',
                                    assumptions: '(∀x)(∀y)(Exy → Eyx), (∀x)(∀y)(Exy → Exx)',
                                    conclusion: '(∀x)[(∃y)Eyx → Exx]',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '8',
                                    assumptions: '(∀x)(Fx → Gx)',
                                    conclusion: '(∀x)[(∀y)(Gy → Rxy) → (∀z)(Fz → Rxz)]',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '9',
                                    assumptions: '(∃y)(∀x)Rxy, (∀x)(Fx → (∃y)Syx), (∀x)(∀y)(Rxy → ~Sxy)',
                                    conclusion: '(∃x)~Fx',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '10',
                                    assumptions: '(∃x)(∀y)((∃z)Ryz → Ryx), (∀x)(∃y)Rxy',
                                    conclusion: '(∃x)(∀y)Ryx',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '11',
                                    assumptions: '(∃x)(Fx & (∀y)(Gy → Rxy)), (∀x)(Fx → (∀y)(Ky → ~Rxy))',
                                    conclusion: '(∀x)(Gx → ~Kx)',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '12',
                                    assumptions: '(∃x)(∀y)((Fx ∨ Gy) → (∀z)(Hxy → Hyz)), (∃z)(∀x)~Hxz',
                                    conclusion: '(∃y)(∀x)(Fy → ~Hyx)',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '13',
                                    assumptions: '(∀x)[(∃y)Tyx → (∀z)~Txz], (∀x)[(∃y)Tyx → Txx]',
                                    conclusion: '(∀x)(∀y)~Txy',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '14',
                                    assumptions: '(∃x)[Sx & (∀y)((Py & (∃z)(Sz & Dyz)) → Dyx)], (∀x)(Px → (∃y)(Sy & Dxy))',
                                    conclusion: '(∃x)(Sx & (∀y)(Py → Dyx))',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '15',
                                    assumptions: '(∀x)(∀y)[(∃z)Hyz → Hxy]',
                                    conclusion: '(∃x)(∃y)Hxy → (∀x)(∀y)Hxy',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '16',
                                    assumptions: '(∃x)(Fx & (∀y)((Gy & Hy) → ~Sxy)), (∀x)(∀y)(((Fx & Gy) & Jy) → ~Sxy), (∀x)(∀y)(((Fx & Gy) & Rxy) → Sxy), (∃x)(Gx & (Jx ∨ Hx))',
                                    conclusion: '(∃x)(∃y)((Fx & Gy) & ~Rxy)',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '17',
                                    assumptions: '(∀x)(∀y)(∀z)(Rxy → ~Ryz)',
                                    conclusion: '(∃y)(∀x)~Rxy',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '18',
                                    assumptions: '(∀x)Fx ↔ ~(∃x)(∃y)Rxy',
                                    conclusion: '(∃x)(∀y)(∀z)(Fx → ~Ryz)',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '19',
                                    assumptions: '(∃x)(∀y)[(∃z)(Fzy → (∃w)Fyw) → Fxy]',
                                    conclusion: '(∃x)Fxx',
                                    allowed_tactics: []
                                },
                                {
                                    type: 'ProblemDescription',
                                    name: '20',
                                    assumptions: '',
                                    conclusion: '(∀x)(∃y)(∀z)[(∃u)Txyu → (∃v)Txzv]',
                                    allowed_tactics: []
                                }
                            ]
                        }
                    ]
                }
            ]
        }
    ]
}