/**
 * Protocol-level flows the panels and tests share: opening a value under the
 * two trust models, and the hospital-variance application circuit.
 *
 * The two open paths embody the lab's thesis:
 * - semi-honest open: sum the shares, accept whatever comes out.
 * - SPDZ open: sum the shares, then run the MAC check; on failure the honest
 *   parties abort instead of accepting the reconstructed candidate. The
 *   failed check indicates an inconsistency without attributing it.
 */

import { randFieldElement, type RandFn } from './field'
import { beaverMulChecked, sumShares } from './beaver'
import { macCheck, mulPublic, openValue, shareSecret, subShares } from './sharing'
import type { AuthShares, MacCheckResult, Triple } from './types'

/** Semi-honest open: no authentication. Whatever the shares sum to is accepted. */
export interface SemiHonestOpen {
  kind: 'accepted'
  value: bigint
}

/** SPDZ open: the returned result includes a value only after it passes the MAC check. */
export type SpdzOpen =
  | { kind: 'accepted'; value: bigint; check: MacCheckResult }
  | { kind: 'abort'; check: MacCheckResult }

export function openSemiHonest(shares: AuthShares): SemiHonestOpen {
  return { kind: 'accepted', value: openValue(shares) }
}

export function openSpdz(shares: AuthShares, alphaShares: readonly bigint[]): SpdzOpen {
  const value = openValue(shares)
  const check = macCheck(value, shares, alphaShares)
  return check.ok ? { kind: 'accepted', value, check } : { kind: 'abort', check }
}

/**
 * Hospital variance over MPC. Inputs are small non-negative integers
 * (bounded so the integer result cannot wrap mod p — enforced).
 *
 * The parties compute the integer  M = n·Σv² − (Σv)²  = n²·Var(v)
 * inside the field (n multiplications for the squares plus one for the
 * square of the sum → n+1 triples), then attempt to open M and divide by n²
 * in the clear after acceptance. Individual inputs are never opened.
 *
 * Every multiplication runs through the same authenticated-opening path as
 * the Beaver panel (beaverMulChecked) — there is no private bypass. An abort
 * outcome carries no party attribution. A failed check does not erase
 * candidates already reconstructed during openings.
 */
// [extension] point — generalize to n parties / other statistics (covariance,
// regression): the circuit shape below (linear ops free, one triple per
// multiplication) is the pattern any of them would follow.
export const VARIANCE_INPUT_MAX = 1_000_000n

export type VarianceOutcome =
  | { kind: 'accepted'; value: bigint; check: MacCheckResult }
  | { kind: 'abort'; stage: 'opening' | 'final'; check: MacCheckResult }

export interface VarianceRun {
  /** Outcome for the final opening of the unmasked numerator M = n²·Var. */
  numerator: VarianceOutcome
  /** Triples consumed (n + 1 on a run that reaches the final open). */
  triplesUsed: number
  /** Public transcript values d, e from each completed multiplication. */
  transcripts: { d: bigint; e: bigint }[]
}

export interface VarianceTampering {
  /** Alter the final opened numerator's shares (a lie at the last reveal). */
  finalOpen?: (numeratorShares: AuthShares) => AuthShares
  /** Lie during one multiplication's opening broadcast. */
  opening?: { mulIndex: number; at: 'd' | 'e'; party: number; delta: bigint }
}

export function varianceOverMpc(
  inputs: readonly bigint[],
  alphaShares: readonly bigint[],
  triples: Triple[],
  rand: RandFn = randFieldElement,
  tampering?: VarianceTampering,
): VarianceRun {
  return prepareVariance(inputs, alphaShares, rand)(triples, tampering)
}

export function prepareVariance(
  inputs: readonly bigint[],
  alphaShares: readonly bigint[],
  rand: RandFn = randFieldElement,
): (triples: Triple[], tampering?: VarianceTampering) => VarianceRun {
  for (const v of inputs) {
    if (v < 0n || v > VARIANCE_INPUT_MAX) {
      throw new RangeError(`inputs must be integers in [0, ${VARIANCE_INPUT_MAX}]`)
    }
  }
  const shared = inputs.map((v) => shareSecret(v, alphaShares, rand))
  return (triples, tampering) => varianceFromShares(shared, alphaShares, triples, tampering)
}

function varianceFromShares(
  shared: AuthShares[],
  alphaShares: readonly bigint[],
  triples: Triple[],
  tampering?: VarianceTampering,
): VarianceRun {
  const n = BigInt(shared.length)
  if (triples.length < shared.length + 1) {
    throw new Error(`need ${shared.length + 1} triples, have ${triples.length}`)
  }
  const transcripts: { d: bigint; e: bigint }[] = []
  let used = 0

  const multiply = (lhs: AuthShares, rhs: AuthShares): AuthShares | VarianceOutcome => {
    const mulIndex = used
    const tamper =
      tampering?.opening && tampering.opening.mulIndex === mulIndex
        ? { [tampering.opening.at]: { party: tampering.opening.party, delta: tampering.opening.delta } }
        : undefined
    const result = beaverMulChecked(lhs, rhs, triples[used++] as Triple, alphaShares, tamper)
    if (result.kind === 'abort') {
      return { kind: 'abort', stage: 'opening', check: result.check }
    }
    transcripts.push(result.transcript)
    return result.z
  }

  // Σv² — one triple per square.
  const squares: AuthShares[] = []
  for (const s of shared) {
    const out = multiply(s, s)
    if (!Array.isArray(out)) return { numerator: out, triplesUsed: used, transcripts }
    squares.push(out)
  }
  const sumSq = sumShares(squares)

  // (Σv)² — sum is free, the square costs one more triple.
  const total = sumShares(shared)
  const totalSqOut = multiply(total, total)
  if (!Array.isArray(totalSqOut)) return { numerator: totalSqOut, triplesUsed: used, transcripts }

  // M = n·Σv² − (Σv)², computed locally on shares.
  let numeratorShares = subShares(mulPublic(sumSq, n), totalSqOut)
  if (tampering?.finalOpen) numeratorShares = tampering.finalOpen(numeratorShares)

  const final = openSpdz(numeratorShares, alphaShares)
  const numerator: VarianceOutcome =
    final.kind === 'accepted'
      ? { kind: 'accepted', value: final.value, check: final.check }
      : { kind: 'abort', stage: 'final', check: final.check }
  return { numerator, triplesUsed: used, transcripts }
}

/** Floating-point approximation to Var = M / n². The opened numerator is exact. */
export function varianceFromNumerator(numerator: bigint, n: number): number {
  return Number(numerator) / (n * n)
}

/** Plaintext reference using squared distances from the mean, scaled exactly. */
export function varianceNumeratorDirect(inputs: readonly bigint[]): bigint {
  const n = BigInt(inputs.length)
  if (n === 0n) return 0n
  const sum = inputs.reduce((s, v) => s + v, 0n)
  const centeredSquares = inputs.reduce((s, v) => {
    const scaledDeviation = n * v - sum
    return s + scaledDeviation * scaledDeviation
  }, 0n)
  // Each deviation was multiplied by n. Dividing the squared sum by n
  // removes one factor of n, leaving n² times the population variance.
  return centeredSquares / n
}
