/**
 * Panel 1 — Addition is free.
 * Each party adds its shares locally. Opening the sum is a separate step
 * that combines the parties' result shares.
 */

import { addShares, openValue, shareSecret } from '../../spdz/sharing'
import type { AuthShares } from '../../spdz/types'
import { alphaShares } from '../state'
import { chip, clear, fe, h } from '../dom'

const PARTIES = ['P₀', 'P₁', 'P₂']

function readSmallInt(input: HTMLInputElement): bigint | null {
  const v = input.value.trim()
  if (!/^\d{1,9}$/.test(v)) return null
  return BigInt(v)
}

export function renderAdditionPanel(mount: HTMLElement): void {
  const xInput = h('input', { id: 'add-x', type: 'text', inputmode: 'numeric', value: '12' })
  const yInput = h('input', { id: 'add-y', type: 'text', inputmode: 'numeric', value: '30' })
  const status = h('div', { id: 'add-status', role: 'status' })
  const out = h('div', { id: 'add-out', class: 'result-region' })

  const retired = h('p', { class: 'note' }, 'Addition evidence cleared. Share and add again for the current inputs.')
  const inputs = [xInput, yInput]
  const clearInputError = (): void => {
    for (const input of inputs) {
      input.removeAttribute('aria-invalid')
      input.removeAttribute('aria-describedby')
    }
  }
  for (const input of inputs) {
    input.addEventListener('input', () => {
      if ((!out.firstChild && !status.firstChild) || status.firstChild === retired) return
      clearInputError()
      clear(out)
      status.replaceChildren(retired)
    })
  }

  const run = (): void => {
    clearInputError()
    clear(status)
    clear(out)
    const x = readSmallInt(xInput)
    const y = readSmallInt(yInput)
    if (x === null || y === null) {
      const input = x === null ? xInput : yInput
      const name = x === null ? 'Secret x' : 'Secret y'
      const error = chip('warn', '⚠', `${name} must be a whole number of at most 9 digits. Nothing was shared.`)
      error.id = 'addition-input-error'
      status.append(error)
      input.setAttribute('aria-invalid', 'true')
      input.setAttribute('aria-describedby', error.id)
      input.focus()
      return
    }
    let xs: AuthShares
    let ys: AuthShares
    try {
      xs = shareSecret(x, alphaShares)
      ys = shareSecret(y, alphaShares)
    } catch {
      status.append(chip('warn', '⚠', 'Sharing did not finish. No sum was reconstructed. Try Share & add again.'))
      return
    }
    const sum = addShares(xs, ys)
    const opened = openValue(sum)

    const table = h(
      'table',
      { class: 'share-table' },
      h(
        'thead',
        {},
        h(
          'tr',
          {},
          h('th', { scope: 'col' }, 'Party'),
          h('th', { scope: 'col' }, `share of x = ${x}`),
          h('th', { scope: 'col' }, `share of y = ${y}`),
          h('th', { scope: 'col' }, 'local sum (no messages sent)'),
        ),
      ),
      h(
        'tbody',
        {},
        ...PARTIES.map((name, i) =>
          h(
            'tr',
            {},
            h('th', { scope: 'row' }, name),
            h('td', {}, fe(xs[i]!.value)),
            h('td', {}, fe(ys[i]!.value)),
            h('td', {}, fe(sum[i]!.value)),
          ),
        ),
      ),
    )

    const direct = x + y
    const match = opened === direct
    status.textContent = match
      ? `Reconstructed sum: ${opened}. Matches direct addition.`
      : 'The reconstructed sum differs from direct addition. Check the details.'
    out.append(
      h(
        'div',
        { class: 'scroll-x', tabindex: '0', role: 'region', 'aria-label': 'Share table for the addition' },
        table,
      ),
      h(
        'p',
        {},
        'Each party added its two shares by itself. Directly reconstructing the three local sums: ',
        fe(opened),
        ` — and computed directly, ${x} + ${y} = ${direct}. `,
        match
          ? chip('ok', '✓', 'both sides equal')
          : chip('alarm', '✗', 'mismatch — this should never happen'),
      ),
      h(
        'p',
        { class: 'note' },
        'For each operand, any two of its three fresh additive shares reveal no information by themselves. Once the inputs are shared, adding shares needs no messages. Opening the sum requires bringing the result shares together. The opened sum can reveal an operand to someone who already knows the other. Multiplying each party’s local shares and adding those products generally gives the wrong answer.',
      ),
      h(
        'details',
        {},
        h('summary', {}, 'Inspect the MAC shares too'),
        h(
          'p',
          { class: 'note' },
          'The MAC shares add locally too: γ(x)ᵢ + γ(y)ᵢ is a share of α·(x+y). This panel carries those MAC shares through addition. Its direct reconstruction does not check a MAC.',
        ),
        h(
          'div',
          { class: 'scroll-x', tabindex: '0', role: 'region', 'aria-label': 'MAC share table for the addition' },
          h(
            'table',
            { class: 'share-table' },
            h(
              'thead',
              {},
              h(
                'tr',
                {},
                h('th', { scope: 'col' }, 'Party'),
                h('th', { scope: 'col' }, 'γ(x)ᵢ'),
                h('th', { scope: 'col' }, 'γ(y)ᵢ'),
                h('th', { scope: 'col' }, 'γ(x)ᵢ + γ(y)ᵢ = γ(x+y)ᵢ'),
              ),
            ),
            h(
              'tbody',
              {},
              ...PARTIES.map((name, i) =>
                h(
                  'tr',
                  {},
                  h('th', { scope: 'row' }, name),
                  h('td', {}, fe(xs[i]!.mac)),
                  h('td', {}, fe(ys[i]!.mac)),
                  h('td', {}, fe(sum[i]!.mac)),
                ),
              ),
            ),
          ),
        ),
      ),
    )
  }

  mount.append(
    h(
      'div',
      { class: 'controls' },
      h('label', { for: 'add-x' }, 'Secret x'),
      xInput,
      h('label', { for: 'add-y' }, 'Secret y'),
      yInput,
      h('button', { type: 'button', onclick: run }, 'Share & add'),
    ),
    status,
    out,
  )
}
