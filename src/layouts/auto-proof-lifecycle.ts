export type AbortSearch = () => void

/**
 * Owns the lifecycle of the one auto-proof request whose result may update the UI.
 * Each cancellation invalidates all earlier request tokens before aborting work.
 */
export class AutoProofRequestGuard {
  private generation = 0
  private abortSearch: AbortSearch | null = null

  begin(): number {
    this.cancel()
    return this.generation
  }

  attachAbort(generation: number, abort: AbortSearch): boolean {
    if (!this.isCurrent(generation)) {
      abort()
      return false
    }
    this.abortSearch = abort
    return true
  }

  isCurrent(generation: number): boolean {
    return generation === this.generation
  }

  finish(generation: number): void {
    if (this.isCurrent(generation)) this.abortSearch = null
  }

  cancel(): void {
    this.generation += 1
    const abort = this.abortSearch
    this.abortSearch = null
    abort?.()
  }
}

export type HorizontalBounds = { left: number; right: number }

export function getAutoProofDrawerBounds(
  viewportWidth: number,
  leftDrawerOpen: boolean,
  breakpoint = 700,
  drawerWidth = 300
): HorizontalBounds {
  const width = Math.max(0, viewportWidth)
  if (width < breakpoint) return { left: 0, right: width }

  const left = leftDrawerOpen ? Math.min(drawerWidth, width) : 0
  const right = Math.max(left, width - drawerWidth)
  return { left, right }
}
