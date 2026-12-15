import { Input, RunnableInteraction, PossibleUserInput, Undo, Redo, ForgetfulUndo, run_interaction } from 'coastline/src/interaction/interaction';

export class InteractionController<State, UserInput> {
    private generator: Generator<State, State, PossibleUserInput<UserInput>>
    private it: IteratorResult<State, State>
    // Every command the interaction has accepted since the last (re)start, in order.
    // Replaying it rebuilds the interaction, including its undo and redo stacks.
    private history: PossibleUserInput<UserInput>[] = []
    public state: State
    // The error thrown by the most recent command, if it threw. Cleared by the next successful command.
    public last_error: unknown = undefined

    constructor(readonly interaction: RunnableInteraction<State, UserInput>) {
        this.generator = run_interaction(this.interaction)
        this.it = this.generator.next()
        this.state = this.it.value
    }

    step(input: UserInput): State {
        return this.send(Input(input))
    }

    undo(): State {
        return this.send(Undo)
    }

    redo(): State {
        return this.send(Redo)
    }

    forgetful_undo(): State {
        return this.send(ForgetfulUndo)
    }

    restart(): State {
        this.generator = run_interaction(this.interaction)
        this.it = this.generator.next()
        this.state = this.it.value
        this.history = []
        this.last_error = undefined
        return this.state
    }

    // Sends one command to the interaction. If the interaction throws, the generator is finished for good,
    // so it is rebuilt at the last valid state before the error is rethrown: the controller stays usable and
    // `state` is never assigned from a finished generator.
    private send(command: PossibleUserInput<UserInput>): State {
        if (this.it.done) return this.state
        let next: IteratorResult<State, State>
        try {
            next = this.generator.next(command)
        } catch (error) {
            this.recover()
            this.last_error = error
            throw error
        }
        this.it = next
        this.state = next.value
        this.history.push(command)
        this.last_error = undefined
        return this.state
    }

    private recover(): void {
        const last_valid_state = this.state
        try {
            const generator = run_interaction(this.interaction)
            let it = generator.next()
            for (const command of this.history) {
                if (it.done) break
                it = generator.next(command)
            }
            this.generator = generator
            this.it = it
            this.state = it.value
        } catch {
            // The interaction is deterministic, so replaying accepted commands should not throw.
            // If it does anyway, stay on the last valid state and accept no further commands.
            this.it = { done: true, value: last_valid_state }
            this.state = last_valid_state
        }
    }
}
