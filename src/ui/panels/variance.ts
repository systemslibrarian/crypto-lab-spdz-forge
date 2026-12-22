/**
 * Panel 5 — Application: three hospitals compute a variance.
 *
 * Variance needs multiplication (squares), which addition-only MPC — like the
 * sibling silent-tally demo — cannot do. The parties compute the integer
 * M = n·Σv² − (Σv)² = n²·Var inside the field, open ONLY M under a MAC
 * check, and divide by n² in the clear. No individual input is ever opened.
 */

import { prepareVariance, varianceNumeratorDirect } from '../../spdz/protocol'
import { tamperShare } from '../../spdz/sharing'
import { alphaShares, bankStats, preprocess, takeTriples } from '../state'
import { chip, clear, fe, h } from '../dom'

const HOSPITALS = ['General', "St. Mary's", 'County']
const TRIPLES_NEEDED = HOSPITALS.length + 1
const COUNT_FORMAT = /^\d{1,6}$/
const COUNT_HELP_ID = 'var-count-help'

// Round the exact nonnegative M/9 once, at the precision shown to students.
function formatHospitalVariance(numerator: bigint): string {
  const units = (numerator * 10_000n + 4n) / 9n
  return `${units / 10_000n}.${(units % 10_000n).toString().padStart(4, '0')}`
}

export function renderVariancePanel(mount: HTMLElement): void {
  const inputs = [
    h('input', { id: 'var-0', type: 'text', inputmode: 'numeric', value: '120', 'aria-describedby': COUNT_HELP_ID }),
    h('input', { id: 'var-1', type: 'text', inputmode: 'numeric', value: '95', 'aria-describedby': COUNT_HELP_ID }),
    h('input', { id: 'var-2', type: 'text', inputmode: 'numeric', value: '160', 'aria-describedby': COUNT_HELP_ID }),
  ]
  const lieBox = h('input', { id: 'var-lie', type: 'checkbox' })
  const status = h('div', { id: 'var-status', role: 'status' })
  const out = h('div', { id: 'var-details' })
  const retired = h('p', { class: 'note' }, 'Variance evidence cleared. Compute again for the current settings.')
  const retry = h('p', { class: 'note' }, 'Compute variance again for the current inputs.')
  const countErrors = new Map<HTMLInputElement, HTMLElement>()
  const clearCountError = (input: HTMLInputElement): void => {
    countErrors.get(input)?.remove()
    countErrors.delete(input)
    input.removeAttribute('aria-invalid')
    input.setAttribute('aria-describedby', COUNT_HELP_ID)
  }
  for (const input of [...inputs, lieBox]) {
    input.addEventListener('input', () => {
      if (countErrors.size) {
        if (countErrors.has(input) && COUNT_FORMAT.test(input.value.trim())) {
          clearCountError(input)
          if (!countErrors.size) status.replaceChildren(retry)
        }
        return
      }
      if ((!out.firstChild && !status.firstChild) || status.firstChild === retired || status.firstChild === retry) return
      clear(out)
      status.replaceChildren(retired)
    })
  }

  const run = (): void => {
    inputs.forEach(clearCountError)
    clear(status)
    clear(out)
    const values: bigint[] = []
    for (const [i, inp] of inputs.entries()) {
      const v = inp.value.trim()
      if (!COUNT_FORMAT.test(v)) {
        const error = chip('warn', '⚠', `${HOSPITALS[i]} count must be a whole number entered as 1–6 decimal digits.`)
        error.id = `${inp.id}-error`
        status.append(error)
        countErrors.set(inp, error)
        inp.setAttribute('aria-invalid', 'true')
        inp.setAttribute('aria-describedby', `${COUNT_HELP_ID} ${error.id}`)
      } else {
        values.push(BigInt(v))
      }
    }
    const firstInvalid = countErrors.keys().next().value
    if (firstInvalid) {
      firstInvalid.focus()
      return
    }
    if (bankStats().available < TRIPLES_NEEDED) {
      status.append(chip('warn', '⚠', 'This attempt stopped because the bank had fewer than four triples.'))
      out.append(
        h(
          'p',
          {},
          'Retrying deals a batch only if there are still too few triples. ',
          h('button', { type: 'button', onclick: () => {
            try {
              if (bankStats().available < TRIPLES_NEEDED) preprocess()
            } catch {
              status.textContent = 'Preprocessing could not finish. No new triples were added. Try again.'
              return
            }
            run()
            runButton.focus()
          } }, 'Retry using the bank'),
        ),
      )
      return
    }
    let finish
    try {
      finish = prepareVariance(values, alphaShares)
    } catch {
      status.append(chip('warn', '⚠', 'Variance could not prepare input shares. No triples were withdrawn and no statistic was opened. Try again.'))
      return
    }
    const triples = takeTriples(TRIPLES_NEEDED)!
    const lying = lieBox.checked
    const runResult = finish(
      triples,
      lying ? { finalOpen: (num) => tamperShare(num, 1, 7n) } : undefined,
    )

    // The bank withdraws all four triples up front. Count completed
    // multiplication transcripts separately.
    const muls = runResult.transcripts.length
    const numerator = runResult.numerator
    const stoppedDuringMultiplication = numerator.kind === 'abort' && numerator.stage === 'opening'
    out.append(
      h(
        'p',
        { class: 'kv' },
        h('span', { class: 'kv-label' }, 'Online phase: '),
        `${muls} multiplication${muls === 1 ? '' : 's'} completed, ${triples.length} triples withdrawn from the bank, and ${muls * 2} masked openings (d and e per completed multiplication) recorded. Individual hospital counts stay shared in the circuit.`,
        ' ',
        stoppedDuringMultiplication
          ? 'The run stopped during a multiplication. The final numerator opening was skipped.'
          : 'The numerator is a separate, final opening and was attempted in this run.',
      ),
    )

    if (numerator.kind === 'abort') {
      status.textContent = 'Variance computation aborted. No authenticated statistic was accepted.'
      out.append(
        h('p', { class: 'kv' }, h('span', { class: 'kv-label' }, 'Protocol outcome: '), chip('neutral', '▸', 'ABORT — no authenticated statistic accepted')),
        h('p', { class: 'kv' }, h('span', { class: 'kv-label' }, 'Verdict: '), chip('ok', '✓', 'a MAC inconsistency was detected — abort is the correct behavior')),
        h(
          'p',
          { class: 'note' },
          stoppedDuringMultiplication
            ? 'A masked opening failed its check during a multiplication. Participants may already have seen that masked candidate. The circuit did not reach the statistic output.'
            : 'The browser withholds the result after the MAC check fails. The final opening reconstructs a candidate statistic before checking it, so participants may already have seen the candidate.',
          ' The failed check identifies an inconsistency. It does not identify a responsible hospital.',
        ),
      )
      if (!stoppedDuringMultiplication && lying) {
        out.append(h(
          'p',
          { class: 'note lab-note' },
          h('strong', {}, 'Lab control (omniscient view): '),
          'The scenario checkbox altered one hospital’s contribution before the final check. This information comes from the classroom control.',
        ))
      }
      return
    }

    const M = numerator.value
    const directM = varianceNumeratorDirect(values)
    const match = M === directM
    status.textContent = match
      ? `Population variance: ${formatHospitalVariance(M)}. Matches the plaintext comparison.`
      : 'The computed variance differs from the plaintext comparison. Check the details.'
    out.append(
      h(
        'p',
        { class: 'kv' },
        h('span', { class: 'kv-label' }, 'Opened (MAC-checked): '),
        'M = 3·Σv² − (Σv)² = ',
        fe(M),
        ' ',
        chip('ok', '✓', 'MAC check passed'),
      ),
      h(
        'p',
        { class: 'kv' },
        h('span', { class: 'kv-label' }, 'Population variance: '),
        `${M} / 9 ${M % 9n === 0n ? '=' : '≈'} ${formatHospitalVariance(M)}`,
        ' — averaging squared distances from the mean on the plaintext inputs gives ',
        `${formatHospitalVariance(directM)} `,
        match ? chip('ok', '✓', 'both sides equal') : chip('alarm', '✗', 'mismatch'),
      ),
    )
    if (M === 0n && match) {
      out.append(h('p', { class: 'note' }, 'A zero population variance means all three counts are equal. Each hospital can infer the other two counts from its own.'))
    }
  }

  const runButton = h('button', { type: 'button', onclick: run }, 'Compute variance over MPC')
  mount.append(
    h(
      'p',
      {},
      'Three hospitals want the population variance without opening individual counts. This circuit squares the shared counts, which requires multiplication. The sibling ',
      h('a', { href: 'https://systemslibrarian.github.io/crypto-lab-silent-tally/' }, 'silent-tally'),
      ' demo adds shares. Here the four authenticated multiplications let the hospitals open the variance numerator without separately opening the sum or the sum of squares.',
    ),
    h('p', { class: 'note' },
      'With three counts, the population variance is the mean of three squared distances from their mean. The circuit computes the equivalent numerator M = 3·Σv² − (Σv)² using integers, then divides by 9 after opening M. The six-digit limit keeps this numerator below the field modulus. If a multiplication check fails, the run stops before the final numerator opening.',
    ),
    h('p', { class: 'note', id: 'var-output-scope' },
      'The statistic itself can reveal information. For example, counts of 0, 0, 1 and 3, 3, 4 both give a population variance of 2/9. Knowing one hospital’s count can rule out possibilities. This browser shows all inputs so you can compare the two calculations.',

    ),
    h('p', { class: 'note', id: COUNT_HELP_ID }, 'Enter 1–6 decimal digits per count. Zero and leading zeros are accepted.'),
    h(
      'div',
      { class: 'controls' },
      ...HOSPITALS.flatMap((name, i) => [h('label', { for: `var-${i}` }, `${name} count`), inputs[i] as HTMLElement]),
    ),
    h(
      'div',
      { class: 'controls' },
      lieBox,
      h('label', { for: 'var-lie' }, "Scenario control: make St. Mary's lie during the final open"),
      runButton,
    ),
    h('div', { id: 'var-out', class: 'result-region' }, status, out),
  )
}
