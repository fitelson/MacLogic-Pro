// Which constants of a countermodel need their denotation spelled out.
// Kept free of Vue and of the TPG library so it can be unit tested and loaded on the main thread.

const CONVENTIONAL_ELEMENT_NAMES = ['α', 'β', 'γ', 'δ', 'ε', 'ζ', 'η', 'θ', 'ι', 'κ', 'λ', 'μ', 'ν', 'ξ', 'ο', 'π', 'ρ', 'σ', 'τ', 'υ', 'φ', 'χ', 'ψ', 'ω'];

/**
 * The element a constant denotes by the display convention a ↦ α, b ↦ β, c ↦ γ, ...
 * Only plain single letters have one; a primed constant such as a' does not.
 */
export function conventionalElementName(constant: string): string | undefined {
  if (!/^[a-z]$/.test(constant)) return undefined;
  return CONVENTIONAL_ELEMENT_NAMES[constant.charCodeAt(0) - 97];
}

export interface ConstantDenotation {
  name: string;
  element: string;
}

/**
 * The constants whose denotation a reader cannot infer from the a ↦ α convention: primed constants,
 * and plain letters that share their element with an earlier constant. `elementName` is the display
 * name of a domain element (the same function the tables use for their row and column headers).
 */
export function constantsNeedingExplanation(
  constants: Record<string, number>,
  elementName: (element: number) => string
): ConstantDenotation[] {
  return Object.entries(constants)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, value]) => ({ name, element: elementName(value) }))
    .filter(({ name, element }) => element !== conventionalElementName(name));
}
