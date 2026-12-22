/**
 * Panel 2 — THE BEAVER TRIPLE (headline mechanism #1).
 *
 * A stepped animation of one real multiplication: deal shares, take a
 * preprocessed triple, publicly reveal d = x − a and e = y − b, locally
 * combine, open. Every number on screen is genuine field arithmetic.
 *
 * Break-it: reuse the consumed triple for a second multiplication and watch
 * the public wire leak x − x′ — the exact reason a triple is single-use.
 */

import { add, mul, sub } from '../../spdz/field'
import { beaverMulChecked, beaverMulUnsafe, combineWithOpenings } from '../../spdz/beaver'
import { macCheck, openAuthenticated, openValue, shareSecret, subShares, tamperShare } from '../../spdz/sharing'
import type { AuthShares, MacCheckResult, Triple } from '../../spdz/types'
import { alphaShares, bankStats, onBankChange, preprocess, takeTriples } from '../state'
import { chip, clear, fe, h } from '../dom'

const PARTIES = ['P₀', 'P₁', 'P₂']

interface Run {
  x: bigint
  y: bigint
  xs: AuthShares
  ys: AuthShares
  triple: Triple
  d: bigint
  e: bigint
  dCheck: MacCheckResult
  eCheck: MacCheckResult
  z: AuthShares
  step: number
}

const STEP_TITLES = [
  'Step 1 · Share the secrets',
  'Step 2 · Inspect the preprocessed triple',
  'Step 3 · Reveal d = x − a on the public wire',
  'Step 4 · Reveal e = y − b on the public wire',
  'Step 5 · Combine locally: zᵢ = cᵢ + d·bᵢ + e·aᵢ (+ d·e once)',
  'Step 6 · Open z and check its MAC',
]

function readSmallInt(input: HTMLInputElement): bigint | null {
  const v = input.value.trim()
  if (!/^\d{1,9}$/.test(v)) return null
  return BigInt(v)
}

export function renderBeaverPanel(mount: HTMLElement): void {
  const xInput = h('input', { id: 'mul-x', type: 'text', inputmode: 'numeric', value: '6' })
  const yInput = h('input', { id: 'mul-y', type: 'text', inputmode: 'numeric', value: '7' })
  const bankChip = h('span', { class: 'bank-chip' })
  const status = h('p', { id: 'mul-status', class: 'visually-hidden', role: 'status', 'aria-label': 'Multiplication progress' })
  const stage = h('div', { id: 'mul-stage', class: 'result-region' })
  const breakout = h('div', { id: 'mul-breakout' })
  let run: Run | null = null

  const retired = h('p', { class: 'note' }, 'Multiplication evidence cleared. Start again for the current inputs.')
  const inputs = [xInput, yInput]
  let invalidInputs: HTMLInputElement[] = []
  const showInputErrors = (invalid: HTMLInputElement[]): void => {
    invalidInputs = invalid
    for (const input of inputs) {
      input.removeAttribute('aria-invalid')
      input.removeAttribute('aria-describedby')
    }
    if (invalid.length === 0) {
      stage.replaceChildren(retired)
      status.textContent = retired.textContent
      return
    }
    const names = invalid.length === 2 ? 'Secret x and secret y must each be'
      : invalid[0] === xInput ? 'Secret x must be' : 'Secret y must be'
    const message = `${names} a whole number from 0 to 999,999,999 — nothing was run.`
    const error = chip('warn', '⚠', message)
    error.id = 'multiplication-input-error'
    stage.replaceChildren(error)
    status.textContent = message
    for (const input of invalid) {
      input.setAttribute('aria-invalid', 'true')
      input.setAttribute('aria-describedby', error.id)
    }
  }
  const retireRun = (edited: HTMLInputElement): void => {
    if (invalidInputs.length) {
      if (invalidInputs.includes(edited) && readSmallInt(edited) !== null) {
        showInputErrors(invalidInputs.filter((input) => input !== edited))
      }
      return
    }
    run = null
    clear(breakout)
    if (!stage.firstChild || stage.firstChild === retired) return
    stage.replaceChildren(retired)
    status.textContent = retired.textContent
  }
  for (const input of inputs) input.addEventListener('input', () => retireRun(input))

  const refreshBank = (): void => {
    const { available } = bankStats()
    bankChip.textContent = `Triple bank: ${available} unused`
  }
  onBankChange(refreshBank)
  refreshBank()

  interface Row {
    label: string
    val: Node
    step: number
  }

  // Rows born in the current step get a one-shot highlight — motion that marks
  // exactly which data this protocol step produced, nothing decorative.
  const partyCard = (i: number, rows: Row[], currentStep: number): HTMLElement =>
    h(
      'div',
      { class: 'party-card' },
      h('h3', {}, PARTIES[i] as string),
      ...rows.map((row) =>
        h(
          'p',
          { class: row.step === currentStep ? 'kv fresh' : 'kv' },
          h('span', { class: 'kv-label' }, row.label + ' '),
          row.val,
        ),
      ),
    )

  const renderStep = (): void => {
    clear(stage)
    if (!run) return
    const r = run
    const title = STEP_TITLES[r.step] as string
    let announcement = title
    const cards: HTMLElement[] = []
    const wire: (Node | string)[] = []
    const notes: HTMLElement[] = []

    for (let i = 0; i < 3; i++) {
      const rows: Row[] = []
      if (r.step >= 0) {
        rows.push(
          { label: 'xᵢ', val: fe(r.xs[i]!.value), step: 0 },
          { label: 'yᵢ', val: fe(r.ys[i]!.value), step: 0 },
        )
      }
      if (r.step >= 1) {
        rows.push(
          { label: 'aᵢ', val: fe(r.triple.a[i]!.value), step: 1 },
          { label: 'bᵢ', val: fe(r.triple.b[i]!.value), step: 1 },
          { label: 'cᵢ', val: fe(r.triple.c[i]!.value), step: 1 },
        )
      }
      if (r.step >= 2) rows.push({ label: 'xᵢ − aᵢ →', val: fe(sub(r.xs[i]!.value, r.triple.a[i]!.value)), step: 2 })
      if (r.step >= 3) rows.push({ label: 'yᵢ − bᵢ →', val: fe(sub(r.ys[i]!.value, r.triple.b[i]!.value)), step: 3 })
      if (r.step >= 4) rows.push({ label: 'zᵢ', val: fe(r.z[i]!.value), step: 4 })
      cards.push(partyCard(i, rows, r.step))
    }

    if (r.step >= 2)
      wire.push(
        h(
          'p',
          { class: r.step === 2 ? 'kv fresh' : 'kv' },
          'd = x − a = ',
          fe(r.d),
          ' (public) ',
          r.dCheck.ok
            ? chip('ok', '✓', 'opening MAC-checked')
            : chip('alarm', '✗', 'opening check failed'),
        ),
      )
    if (r.step >= 3)
      wire.push(
        h(
          'p',
          { class: r.step === 3 ? 'kv fresh' : 'kv' },
          'e = y − b = ',
          fe(r.e),
          ' (public) ',
          r.eCheck.ok
            ? chip('ok', '✓', 'opening MAC-checked')
            : chip('alarm', '✗', 'opening check failed'),
        ),
      )

    switch (r.step) {
      case 0:
        notes.push(
          h('p', { class: 'note' }, 'Each secret is split into three shares that sum to it mod p. A single share reveals nothing about x or y. The browser has already computed this run and withdrawn one triple. Next step reveals its transcript.'),
        )
        break
      case 1:
        notes.push(
          h(
            'p',
            { class: 'note' },
            'The triple (a, b, c) with c = a·b was generated independently of x and y and already withdrawn when you started. Each party holds only its own shares. This browser simulates a trusted dealer.',
          ),
        )
        break
      case 2:
        notes.push(
          h(
            'p',
            { class: 'note' },
            'For each fixed x, d = x − a is uniform when a is sampled uniformly and independently, kept secret from the observer, and used for only this multiplication. The opening d alone reveals no information about x. A public result can still reveal information about the inputs. The local MAC check checks the integrity of the opening.',
          ),
        )
        break
      case 3:
        notes.push(h('p', { class: 'note' }, 'The same conditions apply to b. With an independent, uniform, secret mask used only for this multiplication, the opening e = y − b alone reveals no information about y.'))
        break
      case 4:
        notes.push(
          h(
            'p',
            { class: 'note' },
            'Algebra check: c + d·b + e·a + d·e = ab + (x−a)b + (y−b)a + (x−a)(y−b) = x·y. P₀ adds the public d·e once to its value share. Each party adds αᵢ·d·e to its MAC share. This step needs no communication. The product carries MAC shares and has not yet been opened or checked.',
          ),
        )
        break
      case 5: {
        const opened = openValue(r.z)
        const direct = mul(r.x, r.y)
        const check = macCheck(opened, r.z, alphaShares)
        announcement = check.ok && opened === direct
          ? `${title}. Product ${opened}. MAC check passed.`
          : `${title}. Opened value ${opened}. MAC check ${check.ok ? 'passed' : 'failed'}.`
        if (opened !== direct) announcement += ' The product differs from the direct calculation.'
        notes.push(
          h(
            'p',
            {},
            'Opened z = ',
            fe(opened),
            ` — and directly, ${r.x} × ${r.y} mod p = `,
            fe(direct),
            ' ',
            opened === direct ? chip('ok', '✓', 'both sides equal') : chip('alarm', '✗', 'mismatch'),
            ' ',
            check.ok ? chip('ok', '✓', 'MAC check passed') : chip('alarm', '✗', 'MAC check failed'),
          ),
          h(
            'p',
            { class: 'note' },
            'This multiplication used the triple withdrawn at the start. Moving through the transcript does not change the bank balance.',
          ),
          h(
            'details',
            {},
            h('summary', {}, 'Inspect the MAC shares that rode along'),
            h(
              'p',
              { class: 'note' },
              'The local combination prepares the product and its MAC shares together. At opening, the check uses those MAC shares to decide whether to accept the product:',
            ),
            ...r.z.map((sh, i) => h('p', { class: 'kv' }, h('span', { class: 'kv-label' }, `γ(z)${['₀', '₁', '₂'][i]} = `), fe(sh.mac))),
            h(
              'p',
              { class: 'kv' },
              h('span', { class: 'kv-label' }, 'Check, computed live: '),
              'Σᵢ (γ(z)ᵢ − αᵢ·z) = ',
              fe(check.sum),
              ' ',
              check.sum === 0n ? chip('ok', '✓', 'exactly 0, as the algebra demands') : chip('alarm', '✗', 'non-zero — should be impossible here'),
            ),
          ),
        )
        break
      }
    }

    stage.append(
      h('h3', { class: 'step-title' }, title),
      h('div', { class: 'party-row' }, ...cards),
      // `role="group"` is load-bearing here, not decoration. `aria-label` is
      // PROHIBITED on a role-less element — a bare <div> has the implicit role
      // `generic`, which forbids naming — so this label was being discarded
      // silently, and axe files that under `incomplete` rather than
      // `violations`, which is exactly where a violations-only gate never
      // looks. Without a role the public-wire box was an unnamed anonymous div:
      // the one region on this page a reader most needs told apart from the
      // party cards, because everything inside it is what an eavesdropper sees.
      wire.length
        ? h(
            'div',
            {
              class: 'wire',
              role: 'group',
              'aria-label': 'Public wire — values every party and any eavesdropper sees',
            },
            h('p', { class: 'wire-label' }, 'PUBLIC WIRE'),
            ...wire,
          )
        : '',
      ...notes,
      h(
        'div',
        { class: 'controls' },
        h('button', { type: 'button', class: 'step-back', onclick: () => moveStep(-1), disabled: r.step === 0 }, '← Back'),
        h('button', { type: 'button', class: 'step-next', onclick: () => moveStep(1), disabled: r.step === 5 }, 'Next step →'),
      ),
    )
    status.textContent = announcement
    if (r.step === 5) renderBreakout()
    else clear(breakout)
  }

  const moveStep = (direction: -1 | 1): void => {
    if (!run) return
    run.step += direction
    renderStep()
    const navigation = direction === 1 ? '.step-next' : '.step-back'
    const alternate = direction === 1 ? '.step-back' : '.step-next'
    const nextFocus = stage.querySelector<HTMLButtonElement>(`${navigation}:enabled`)
      ?? stage.querySelector<HTMLButtonElement>(`${alternate}:enabled`)
    nextFocus?.focus()
  }

  const start = (): void => {
    run = null
    clear(breakout)
    const x = readSmallInt(xInput)
    const y = readSmallInt(yInput)
    clear(stage)
    clear(status)
    if (x === null || y === null) {
      const invalid = inputs.filter((input) => input === xInput ? x === null : y === null)
      showInputErrors(invalid)
      invalid[0]?.focus()
      return
    }
    if (invalidInputs.length) {
      showInputErrors([])
      clear(stage)
      clear(status)
    }
    if (bankStats().available === 0) {
      const message = 'This attempt stopped because the triple bank was empty.'
      const refillStatus = h('span', { class: 'note' })
      status.textContent = message + ' Retry using the bank.'
      stage.append(
        h(
          'p',
          {},
          chip('warn', '⚠', message),
          ' Retrying deals a batch only if the bank is still empty. ',
          h('button', { type: 'button', onclick: () => {
            try {
              if (bankStats().available === 0) preprocess()
            } catch {
              const message = 'The dealer could not refill the bank. Try again.'
              refillStatus.textContent = ` ${message}`
              status.textContent = message
              return
            }
            start()
            startButton.focus()
          } }, 'Retry using the bank'),
          refillStatus,
        ),
      )
      return
    }
    let xs: AuthShares
    let ys: AuthShares
    try {
      xs = shareSecret(x, alphaShares)
      ys = shareSecret(y, alphaShares)
    } catch {
      const message = 'Could not share the inputs. No triple was withdrawn. Try starting again.'
      stage.append(chip('warn', '⚠', message))
      status.textContent = message
      return
    }
    // Sharing is synchronous and does not touch the bank.
    const triple = takeTriples(1)![0]!
    const result = beaverMulChecked(xs, ys, triple, alphaShares)
    if (result.kind === 'abort') {
      const message = 'An honest run aborted — impossible unless the lab has a bug.'
      stage.append(chip('alarm', '✗', message))
      status.textContent = message
      return
    }
    run = {
      x,
      y,
      xs,
      ys,
      triple,
      d: result.transcript.d,
      e: result.transcript.e,
      dCheck: result.dCheck,
      eCheck: result.eCheck,
      z: result.z,
      step: 0,
    }
    renderStep()
  }

  const renderBreakout = (): void => {
    clear(breakout)
    if (!run) return
    const r = run
    const x2Input = h('input', { id: 'mul-x2', type: 'text', inputmode: 'numeric', value: '4' })
    const out = h('div', { id: 'mul-reuse-out', class: 'result-region', role: 'status', 'aria-live': 'polite' })
    x2Input.addEventListener('input', () => clear(out))

    const attack = (reuse: boolean): void => {
      clear(out)
      const x2 = readSmallInt(x2Input)
      if (x2 === null) {
        out.append(chip('warn', '⚠', 'x′ must be a whole number of at most 9 digits.'))
        return
      }
      const xs2 = shareSecret(x2, alphaShares)
      let transcript: { d: bigint; e: bigint }
      if (reuse) {
        // Deliberately breaking the single-use rule — the one place the unsafe path is allowed.
        transcript = beaverMulUnsafe(xs2, r.ys, r.triple, alphaShares).transcript
      } else {
        const taken = takeTriples(1)
        if (!taken) {
          out.append(chip('warn', '⚠', 'No fresh triple available — run preprocessing below first.'))
          return
        }
        const fresh = beaverMulChecked(xs2, r.ys, taken[0] as Triple, alphaShares)
        if (fresh.kind === 'abort') {
          out.append(chip('alarm', '✗', 'Honest run aborted — impossible unless the lab has a bug.'))
          return
        }
        transcript = fresh.transcript
      }
      const diff = sub(r.d, transcript.d)
      const trueDiff = sub(r.x, x2)
      const differencesMatch = diff === trueDiff
      let verdict: HTMLElement
      if (reuse) {
        verdict = differencesMatch
          ? chip('alarm', '✗', 'LEAK: the public wire just revealed x − x′ — same a in both runs, so it cancels out')
          : chip('warn', '⚠', 'Unexpected difference in the reused-triple comparison.')
      } else {
        const observation = differencesMatch
          ? 'the differences happen to match'
          : 'the differences differ in this run'
        verdict = chip('neutral', '▸', `Fresh triple: ${observation}`)
      }
      out.append(
        h('p', { class: 'kv' }, 'First run published d = ', fe(r.d), '; this run published d′ = ', fe(transcript.d), '.'),
        h('p', { class: 'kv' }, 'Public wire difference d − d′ = ', fe(diff), '. Classroom comparison: the true input difference x − x′ = ', fe(trueDiff), '.'),
        verdict,
        h(
          'p',
          { class: 'note' },
          reuse
            ? 'This is why the honest code path refuses a consumed triple. The "d leaks nothing" proof needs a to be uniform AND single-use — reuse silently deletes the second condition.'
            : 'For fixed inputs and a fixed first mask, an independently uniform, secret fresh mask makes the public difference uniform over Fₚ. The two differences match with probability 1/p. One match cannot establish reuse.',
        ),
      )
    }

    breakout.append(
      h('h3', {}, 'Break it: reuse the triple'),
      h(
        'p',
        {},
        `The triple from the run above is spent. Multiply a second secret x′ by the same y — once reusing that spent triple, once with a fresh one — and compare what the public wire gives away.`,
      ),
      h(
        'div',
        { class: 'controls' },
        h('label', { for: 'mul-x2' }, 'Second secret x′'),
        x2Input,
        h('button', { type: 'button', class: 'danger-btn', onclick: () => attack(true) }, 'Reuse the spent triple'),
        h('button', { type: 'button', onclick: () => attack(false) }, 'Use a fresh triple'),
      ),
      out,
    )
    renderOpeningAttack()
  }

  const renderOpeningAttack = (): void => {
    if (!run) return
    const r = run
    const deltaInput = h('input', { id: 'mul-ddelta', type: 'text', inputmode: 'numeric', value: '9' })
    const out = h('div', { id: 'mul-opening-out', class: 'result-region', role: 'status', 'aria-live': 'polite' })
    deltaInput.addEventListener('input', () => clear(out))

    const attack = (): void => {
      clear(out)
      const raw = deltaInput.value.trim()
      if (!/^\d{1,9}$/.test(raw) || BigInt(raw) === 0n) {
        out.append(chip('warn', '⚠', 'The lie must be a non-zero whole number of at most 9 digits.'))
        return
      }
      const delta = BigInt(raw)
      const taken = takeTriples(1)
      if (!taken) {
        out.append(
          h(
            'p',
            {},
            chip('warn', '⚠', 'No triple available for the attack run.'),
            ' ',
            h('button', { type: 'button', onclick: () => { preprocess(); attack() } }, 'Run preprocessing now'),
          ),
        )
        return
      }
      const t = taken[0] as Triple
      t.consumed = true
      // You (P₁) lie in the broadcast that opens d: your share of x − a is off by δ.
      const dShares = tamperShare(subShares(r.xs, t.a), 1, delta)
      const dOpen = openAuthenticated(dShares, alphaShares)
      const eOpen = openAuthenticated(subShares(r.ys, t.b), alphaShares)

      // Counterfactual: parties who skip opening checks continue with the lied d.
      const zEvil = combineWithOpenings(t, dOpen.value, eOpen.value, alphaShares)
      const zOpened = openValue(zEvil)
      const finalCheck = macCheck(zOpened, zEvil, alphaShares)
      const trueProduct = mul(r.x, r.y)
      // The claim in the verdict below is "a WRONG product with a VALID MAC".
      // Both halves are checked, not asserted: the product is only wrong if it
      // actually differs from x·y (with y = 0 the lie is absorbed and z′ IS
      // correct), and the MAC is only valid if the final check really passes.
      const predicted = add(trueProduct, mul(delta, r.y))
      const productWrong = zOpened !== trueProduct
      const matchesPrediction = zOpened === predicted

      out.append(
        h(
          'div',
          { class: 'proto-row' },
          h(
            'div',
            { class: 'proto-col' },
            h('h3', {}, 'Parties who skip the opening check'),
            h('p', { class: 'kv' }, h('span', { class: 'kv-label' }, 'They compute z′ = '), fe(zOpened)),
            h(
              'p',
              { class: 'kv' },
              h('span', { class: 'kv-label' }, 'True product: '),
              fe(trueProduct),
              ' — predicted z′ = x·y + δ·y = ',
              fe(predicted),
              ' ',
              matchesPrediction
                ? chip('ok', '✓', 'the opened z′ matches that prediction exactly')
                : chip('alarm', '✗', 'opened z′ does NOT match the prediction'),
            ),
            h(
              'p',
              { class: 'kv' },
              h('span', { class: 'kv-label' }, 'Final MAC check on z′: '),
              finalCheck.ok ? chip('neutral', '▸', 'PASSES — Σσᵢ = 0') : chip('neutral', '▸', `fails — Σσᵢ = ${finalCheck.sum}`),
            ),
            h(
              'p',
              { class: 'kv' },
              h('span', { class: 'kv-label' }, 'Verdict: '),
              productWrong && finalCheck.ok
                ? chip('alarm', '✗', 'a WRONG product with a perfectly VALID MAC')
                : productWrong
                  ? chip('ok', '✓', 'the wrong product did not carry a valid MAC')
                  : chip('neutral', '▸', 'the product is still correct — δ·y vanished'),
            ),
            h(
              'p',
              { class: 'note' },
              productWrong
                ? 'The MAC shares rode the same linear combination as the lie, so they authenticate z′ faithfully. A final check can never repair an unauthenticated opening.'
                : `δ·y = δ·${r.y} is zero in the field, so shifting d moved nothing: z′ still equals x·y. Set y to a non-zero secret and re-run to see the attack bite. (SPDZ aborts either way — the opening check does not care whether the lie happened to be harmless.)`,
            ),
          ),
          h(
            'div',
            { class: 'proto-col' },
            h('h3', {}, 'SPDZ: the opening itself is checked'),
            h(
              'p',
              { class: 'kv' },
              h('span', { class: 'kv-label' }, 'MAC check on the opened d: '),
              dOpen.ok
                ? chip('neutral', '▸', 'PASSES — you hit the 1/p forgery event')
                : chip('neutral', '▸', 'Σσᵢ ≠ 0 — ABORT at the d opening'),
            ),
            h(
              'p',
              { class: 'kv' },
              h('span', { class: 'kv-label' }, 'Verdict: '),
              dOpen.ok
                ? chip('alarm', '✗', 'forgery slipped through — probability ≈ 4.3×10⁻¹⁹ per attempt')
                : chip('ok', '✓', 'the lie died at the opening — no product was ever computed'),
            ),
            h(
              'p',
              { class: 'note' },
              dOpen.ok
                ? 'This is the rare acceptance allowed by the single-check model. Every independently sampled fresh key still has the same nonzero probability under the model’s assumptions.'
                : 'd = x − a is itself a shared value with MAC shares, so its opening is authenticated like any other. The multiplication never reaches the combine step.',
            ),
          ),
        ),
      )
    }

    breakout.append(
      h('h3', {}, 'Break it: lie during the d opening'),
      h(
        'p',
        {},
        'The subtler attack. As P₁, add δ to your broadcast share of x − a, shifting the public d. Everyone then computes z′ = x·y + δ·y — and here is the trap: z′ arrives with a VALID MAC, because the MAC shares follow the same algebra. Compare what happens with and without authenticated openings.',
      ),
      h(
        'div',
        { class: 'controls' },
        h('label', { for: 'mul-ddelta' }, 'Your lie δ'),
        deltaInput,
        h('button', { type: 'button', class: 'danger-btn', onclick: attack }, 'Lie during the opening'),
      ),
      out,
    )
  }

  const startButton = h('button', { type: 'button', onclick: start }, 'Start multiplication')
  mount.append(
    h(
      'div',
      { class: 'controls' },
      h('label', { for: 'mul-x' }, 'Secret x'),
      xInput,
      h('label', { for: 'mul-y' }, 'Secret y'),
      yInput,
      startButton,
      bankChip,
    ),
    status,
    stage,
    breakout,
  )
}
