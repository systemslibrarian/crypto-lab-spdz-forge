/**
 * Challenge game: a corrupt party adds one error in a protocol with two gates and tries to
 * learn an honest party's hidden bit before the protocol aborts.
 *
 * Every run is made by the lab's own `runDelayedTrace`, the function behind the exhibit
 * "Can an abort come too late?". This file decides what the corrupt party sees of that run,
 * how often it may run the protocol, and when its answer is right. The model is a toy with
 * numbers from 0 to 16. It is not SPDZ's MAC check and not a real framework.
 */

import {
  createBudgetedGame,
  type KitJudgement,
  type StudentGame,
  type WireValue,
} from 'crypto-lab-hidden-bit/experiments'

import { runDelayedTrace, type DelayedTrace } from '../spdz/delayedCheck'

export type Bit = 0 | 1

/** When the check happens: after both gates, or directly after the message of gate one. */
export type Schedule = 'delayed' | 'immediate'

/** After an abort the session is over, so there is one run per game. */
export const RUN_LIMIT = 1

export interface GuessResult {
  readonly bit: Bit
  readonly guess: Bit
  readonly won: boolean
}

function isRejected(trace: DelayedTrace, schedule: Schedule): boolean {
  return schedule === 'delayed' ? trace.delayedAbort : trace.immediateAbort
}

/** Everything that reaches the corrupt party in one run. The hidden bit and λ₁ are not in it. */
export function corruptView(trace: DelayedTrace, schedule: Schedule): Record<string, WireValue> {
  return {
    m_d: trace.publicMask,
    lambda2: trace.knownMask2,
    lambda3: trace.knownMask3,
    first: trace.firstMessage,
    second: trace.secondMessage,
    // With the immediate check, no party ever sends a hash after gate two.
    delayed_hash: schedule === 'delayed' ? trace.delayedDigest : '',
    verdict: isRejected(trace, schedule) ? 'abort' : 'accept',
  }
}

/** The only win condition: the answer equals the hidden bit. */
export function evaluateGuess(guess: Bit, bit: Bit): GuessResult {
  return { bit, guess, won: guess === bit }
}

/** What happened in the run, in one or two plain sentences. */
export function describeRun(schedule: Schedule, error: Bit | null): string {
  if (error === null) return 'Your program did not call oracle.run(), so it saw nothing of this game.'
  if (schedule === 'delayed') {
    return error === 1
      ? 'The final check found your error and aborted, but the delayed hash was sent before that.'
      : 'You followed the protocol, so the final check accepted.'
  }
  return error === 1
    ? 'The check of gate one found your error and aborted before gate two. No delayed hash was sent.'
    : 'You followed the protocol, so every check accepted. No delayed hash was sent.'
}

export function explainGuess(
  result: GuessResult,
  schedule: Schedule,
  error: Bit | null,
): { readonly title: string; readonly detail: string } {
  return {
    title: result.won ? 'Right bit' : 'Wrong bit',
    detail: `The hidden bit was ${result.bit}, ${result.won ? 'and' : 'but'} your program answered ${result.guess}. ${describeRun(schedule, error)}`,
  }
}

function readError(argument: unknown): Bit {
  if (argument === 0) return 0
  if (argument === 1) return 1
  throw new Error('oracle.run(error) needs one whole number: 0 to follow the protocol, or 1 to add an error of 1 in gate one.')
}

function readAnswer(raw: unknown): Bit {
  if (raw === 0 || raw === 1) return raw
  throw new Error('adversary(oracle) must return the whole number 0 or 1: your answer for the hidden bit d.')
}

function randomBit(): Bit {
  return (crypto.getRandomValues(new Uint8Array(1))[0]! & 1) as Bit
}

export interface TwoGatesOptions {
  /** Fixed values for tests. Real games always draw new ones. */
  readonly bit?: Bit
  /** The five numbers of one run, in the order λ₁, λ₂, λ₃, first, second. */
  readonly draw?: () => number
}

/** One fresh game for the browser Challenge. */
export function createTwoGatesChallenge(
  schedule: Schedule,
  options: TwoGatesOptions = {},
): StudentGame<Bit> {
  const bit = options.bit ?? randomBit()
  let error: Bit | null = null
  let trace: DelayedTrace | null = null

  return createBudgetedGame<Bit>({
    budget: RUN_LIMIT,
    methods: {
      run: {
        counted: true,
        async run(argument: unknown): Promise<WireValue> {
          error = readError(argument)
          trace = await runDelayedTrace(bit, error === 1, options.draw)
          return corruptView(trace, schedule)
        },
      },
    },
    parseResult: readAnswer,
    judge(guess: Bit): KitJudgement {
      const result = evaluateGuess(guess, bit)
      return {
        won: result.won,
        ...explainGuess(result, schedule, error),
        distinguishing: { bit: result.bit, guess: result.guess },
        record: {
          check: schedule,
          error,
          hidden_bit: result.bit,
          lambda1: trace ? trace.audit.hiddenMask1 : null,
          aborted: trace ? isRejected(trace, schedule) : null,
          delayed_hash_sent: trace ? schedule === 'delayed' : null,
          answer: result.guess,
        },
      }
    },
  })
}
