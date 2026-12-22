import { createHash } from 'node:crypto'
import type { StudentGame } from 'crypto-lab-hidden-bit/experiments'
import { afterEach, describe, expect, it, vi } from 'vitest'

import fixtureText from '../../python/fixtures/two-gates.json?raw'
import { RING } from '../spdz/delayedCheck'
import {
  RUN_LIMIT,
  createTwoGatesChallenge,
  describeRun,
  evaluateGuess,
  explainGuess,
  type Bit,
  type Schedule,
} from './two-gates'

interface FixtureDeal {
  bit: Bit
  lambda1: number
  lambda2: number
  lambda3: number
  first: number
  second: number
  error: Bit
  m_d: number
  offset: number
  hashed_text: string
  delayed_hash: string
  verdict: string
}

/** Fixed deals whose results come from shell arithmetic and OpenSSL, not from this code. */
const fixture = JSON.parse(fixtureText) as { sha256_abc: string; deals: FixtureDeal[] }
const SCHEDULES: readonly Schedule[] = ['delayed', 'immediate']

interface View {
  m_d: number
  lambda2: number
  lambda3: number
  first: number
  second: number
  delayed_hash: string
  verdict: string
}

const run = async (game: StudentGame<Bit>, error: unknown): Promise<View> =>
  await game.oracles.run!(error as never) as unknown as View

function fixedDraws(...values: number[]): () => number {
  let index = 0
  return () => values[index++]!
}

const deal = (bit: Bit, lambda1: number, lambda2 = 6, lambda3 = 14, first = 9, second = 2) =>
  ({ bit, draw: fixedDraws(lambda1, lambda2, lambda3, first, second) })

/** All 34 combinations of the hidden bit and the missing mask. */
const ALL_DEALS = ([0, 1] as const).flatMap((bit) =>
  Array.from({ length: RING }, (_, lambda1) => ({ bit, lambda1 })))

const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex')

/** The worked solution. `error: 0` is the control: the same program without the injected error. */
async function attack(game: StudentGame<Bit>, error: Bit = 1): Promise<Bit> {
  const view = await run(game, error)
  for (let candidate = 0; candidate < RING; candidate += 1) {
    const held = (view.second - candidate + RING) % RING
    if (sha256(`delayed-check-teaching-v1:${view.first}:${held}`) !== view.delayed_hash) continue
    const d = (view.m_d - candidate - view.lambda2 - view.lambda3 + 3 * RING) % RING
    return d === 1 ? 1 : 0
  }
  return 0
}

/** The number of wins over all 34 deals. */
async function winsOverAllDeals(schedule: Schedule, error: Bit): Promise<number> {
  let wins = 0
  for (const { bit, lambda1 } of ALL_DEALS) {
    const game = createTwoGatesChallenge(schedule, deal(bit, lambda1))
    wins += Number((await game.finish(await attack(game, error))).won)
  }
  return wins
}

describe('two-gate challenge game', () => {
  afterEach(() => { vi.restoreAllMocks() })

  it('allows one run per game and gives exactly the seven values of the corrupt party', async () => {
    expect([RUN_LIMIT, RING]).toEqual([1, 17])
    for (const schedule of SCHEDULES) {
      const game = createTwoGatesChallenge(schedule)
      expect(Object.keys(game.oracles)).toEqual(['run'])
      expect(Object.keys(await run(game, 1))).toEqual(['m_d', 'lambda2', 'lambda3', 'first', 'second', 'delayed_hash', 'verdict'])
    }
  })

  it('shows the values, the hashes and the verdicts that the OpenSSL fixture requires', async () => {
    expect(sha256('abc')).toBe(fixture.sha256_abc)
    expect(fixture.deals.length).toBeGreaterThanOrEqual(10)
    for (const row of fixture.deals) {
      const seen = { m_d: row.m_d, lambda2: row.lambda2, lambda3: row.lambda3, first: row.first, second: row.second, verdict: row.verdict }
      const fixed = () => deal(row.bit, row.lambda1, row.lambda2, row.lambda3, row.first, row.second)
      expect(sha256(row.hashed_text)).toBe(row.delayed_hash)
      expect(await run(createTwoGatesChallenge('delayed', fixed()), row.error)).toEqual({ ...seen, delayed_hash: row.delayed_hash })
      expect(await run(createTwoGatesChallenge('immediate', fixed()), row.error)).toEqual({ ...seen, delayed_hash: '' })
    }
  })

  it('is always won by the solution when the check is delayed', async () => {
    expect(await winsOverAllDeals('delayed', 1)).toBe(34)
  })

  it('is won in exactly half of all deals without the error, and with the immediate check', async () => {
    expect(await winsOverAllDeals('delayed', 0)).toBe(17)
    expect(await winsOverAllDeals('immediate', 1)).toBe(17)
    expect(await winsOverAllDeals('immediate', 0)).toBe(17)
  })

  it('shows both hidden bits equally often in the same way, except after an error with a delayed check', async () => {
    // The mask λ₁ has 17 equally likely values. Collect what the program sees for each bit, over all of them.
    const views = async (schedule: Schedule, error: Bit, bit: Bit): Promise<string[]> => (await Promise.all(
      Array.from({ length: RING }, async (_, lambda1) =>
        JSON.stringify(await run(createTwoGatesChallenge(schedule, deal(bit, lambda1)), error))),
    )).sort()
    expect(await views('delayed', 0, 1)).toEqual(await views('delayed', 0, 0))
    expect(await views('immediate', 0, 1)).toEqual(await views('immediate', 0, 0))
    expect(await views('immediate', 1, 1)).toEqual(await views('immediate', 1, 0))
    // After the error, no view of one bit is ever a view of the other bit.
    const zero = new Set(await views('delayed', 1, 0))
    expect((await views('delayed', 1, 1)).filter((view) => zero.has(view))).toEqual([])
  })

  it('counts an answer as a win exactly when it equals the hidden bit', async () => {
    for (const bit of [0, 1] as const) {
      for (const guess of [0, 1] as const) {
        expect(evaluateGuess(guess, bit)).toEqual({ bit, guess, won: bit === guess })
        const outcome = await createTwoGatesChallenge('delayed', deal(bit, 5)).finish(guess)
        expect(outcome.won).toBe(bit === guess)
        expect(outcome.distinguishing).toEqual({ bit, guess })
      }
    }
  })

  it('names the hidden bit, the answer and what the check did, in plain words', async () => {
    expect(explainGuess(evaluateGuess(1, 1), 'delayed', 1)).toEqual({
      title: 'Right bit',
      detail: 'The hidden bit was 1, and your program answered 1. The final check found your error and aborted, but the delayed hash was sent before that.',
    })
    expect(explainGuess(evaluateGuess(0, 1), 'delayed', 0)).toEqual({
      title: 'Wrong bit',
      detail: 'The hidden bit was 1, but your program answered 0. You followed the protocol, so the final check accepted.',
    })
    expect(describeRun('immediate', 1)).toBe('The check of gate one found your error and aborted before gate two. No delayed hash was sent.')
    expect(describeRun('immediate', 0)).toBe('You followed the protocol, so every check accepted. No delayed hash was sent.')
    for (const schedule of SCHEDULES) {
      expect(describeRun(schedule, null)).toBe('Your program did not call oracle.run(), so it saw nothing of this game.')
      const game = createTwoGatesChallenge(schedule, deal(0, 5))
      await run(game, 1)
      expect((await game.finish(0)).detail).toBe(`The hidden bit was 0, and your program answered 0. ${describeRun(schedule, 1)}`)
    }
  })

  it('writes the hidden values and the run into the record after the game', async () => {
    const record = async (schedule: Schedule, error: Bit | null, answer: Bit): Promise<unknown> => {
      const game = createTwoGatesChallenge(schedule, deal(1, 5))
      if (error !== null) await run(game, error)
      return (await game.finish(answer)).record
    }
    expect(await record('delayed', 1, 1)).toEqual({ check: 'delayed', error: 1, hidden_bit: 1, lambda1: 5, aborted: true, delayed_hash_sent: true, answer: 1 })
    expect(await record('delayed', 0, 0)).toEqual({ check: 'delayed', error: 0, hidden_bit: 1, lambda1: 5, aborted: false, delayed_hash_sent: true, answer: 0 })
    expect(await record('immediate', 1, 0)).toEqual({ check: 'immediate', error: 1, hidden_bit: 1, lambda1: 5, aborted: true, delayed_hash_sent: false, answer: 0 })
    expect(await record('immediate', null, 0)).toEqual({ check: 'immediate', error: null, hidden_bit: 1, lambda1: null, aborted: null, delayed_hash_sent: null, answer: 0 })
  })

  it('draws a new hidden bit, new masks and new gate values for every game', async () => {
    const seen: Record<string, Set<unknown>> = {}
    for (let index = 0; index < 64; index += 1) {
      const game = createTwoGatesChallenge('delayed')
      const view = await run(game, 1)
      const { hidden_bit, lambda1 } = (await game.finish(0)).record as { hidden_bit: number; lambda1: number }
      const all = { hidden_bit, lambda1, lambda2: view.lambda2, lambda3: view.lambda3, first: view.first, second: view.second }
      for (const [name, value] of Object.entries(all)) (seen[name] ??= new Set()).add(value)
    }
    // Both bits appear except with probability 2 to the power -63. Four or fewer different masks in
    // 64 games have a probability below 2380 times (4/17) to the power 64, which is less than 10^-36.
    expect(seen.hidden_bit).toEqual(new Set([0, 1]))
    for (const name of ['lambda1', 'lambda2', 'lambda3', 'first', 'second']) expect(seen[name]!.size, name).toBeGreaterThan(4)
  })

  it('takes the hidden bit from the last bit of one random byte', async () => {
    for (const byte of [0, 1, 2, 3, 128, 253]) {
      vi.spyOn(globalThis.crypto, 'getRandomValues').mockImplementation((target) => {
        (target as Uint8Array).fill(byte)
        return target
      })
      const outcome = await createTwoGatesChallenge('delayed').finish(0)
      expect(outcome.distinguishing!.bit, `byte ${byte}`).toBe(byte % 2)
      vi.restoreAllMocks()
    }
  })

  it('gives the hidden bit and each of the five numbers its own random byte', async () => {
    // If two of these values came from one byte, a program could calculate the mask λ₁ without the hash.
    for (const bytes of [[1, 3, 6, 14, 9, 2], [0, 16, 0, 5, 1, 12]]) {
      const left = [...bytes]
      vi.spyOn(globalThis.crypto, 'getRandomValues').mockImplementation((target) => {
        (target as Uint8Array).fill(left.shift()!)
        return target
      })
      const game = createTwoGatesChallenge('delayed')
      const view = await run(game, 1)
      const { hidden_bit, lambda1 } = (await game.finish(0)).record as { hidden_bit: number; lambda1: number }
      expect([hidden_bit, lambda1, view.lambda2, view.lambda3, view.first, view.second]).toEqual(bytes)
      expect(left).toEqual([])
      vi.restoreAllMocks()
    }
  })

  it('stops the game on another error value or a second run', async () => {
    for (const schedule of SCHEDULES) {
      for (const wrong of [[], null, true, false, '1', 2, -1, 0.5, [1], [1, 1], new Uint8Array([1])]) {
        const game = createTwoGatesChallenge(schedule)
        await expect(run(game, wrong)).rejects.toThrow('needs one whole number: 0 to follow the protocol, or 1')
        await expect(async () => game.finish(0)).rejects.toThrow('This game has ended')
      }
      const game = createTwoGatesChallenge(schedule)
      await run(game, 0)
      await expect(run(game, 1)).rejects.toThrow('allows 1 oracle call')
      await expect(async () => game.finish(0)).rejects.toThrow('This game has ended')
    }
  })

  it('refuses every answer that is not the number 0 or 1', () => {
    const { parseResult } = createTwoGatesChallenge('delayed')
    expect([parseResult(0), parseResult(1)]).toEqual([0, 1])
    for (const wrong of [undefined, null, true, false, '1', 2, -1, 0.5, [1], { d: 1 }]) {
      expect(() => parseResult(wrong)).toThrow('must return the whole number 0 or 1')
    }
  })
})
