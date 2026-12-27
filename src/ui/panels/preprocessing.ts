/**
 * Panel 4 — Offline vs online: the two-phase architecture.
 *
 * Triples are expensive and input-independent, so real systems bank them in
 * advance; the online phase then costs one cheap triple per multiplication.
 * The ordinary multiplication and variance panels draw from this bank.
 */

import { BATCH_SIZE, bankStats, onBankChange, preprocess } from '../state'
import { clear, h } from '../dom'

export function renderPreprocessingPanel(mount: HTMLElement): void {
  const stats = h('div', { class: 'result-region', role: 'status', 'aria-live': 'polite' })
  const notice = h('p', { id: 'preprocessing-notice', class: 'note', role: 'status' })

  const dealBatch = (): void => {
    try {
      preprocess()
      notice.textContent = ''
    } catch {
      notice.textContent = 'Preprocessing could not finish. No new triples were added. Try again.'
    }
  }

  const refresh = (): void => {
    clear(stats)
    const { available, dealt, consumed } = bankStats()
    const pct = dealt === 0 ? 0 : Math.round((available / dealt) * 100)
    stats.append(
      h(
        'div',
        { class: 'bank-meter' },
        h('p', { class: 'kv' }, h('span', { class: 'kv-label' }, 'Dealt (offline): '), String(dealt)),
        h('p', { class: 'kv' }, h('span', { class: 'kv-label' }, 'Withdrawn (online): '), String(consumed)),
        h('p', { class: 'kv' }, h('span', { class: 'kv-label' }, 'Available: '), String(available)),
        h(
          'div',
          {
            class: 'meter',
            role: 'meter',
            'aria-valuemin': '0',
            'aria-valuemax': String(dealt),
            'aria-valuenow': String(available),
            'aria-valuetext': `${available} of ${dealt} dealt triples available`,
            'aria-label': 'Unused triples remaining in the bank',
          },
          h('div', { class: 'meter-fill', style: `width:${pct}%` }),
        ),
      ),
    )
  }
  onBankChange(refresh)
  refresh()

  mount.append(
    h(
      'p',
      {},
      'The ordinary multiplication walkthrough withdraws one triple as soon as you start. Variance withdraws four together before computing. The bank counts withdrawals even if you leave a walkthrough unfinished. Research panels can use their own triples.',
    ),
    stats,
    h('p', { class: 'note' }, 'The bar shows the unused fraction of all triples dealt in this session.'),
    h(
      'div',
      { class: 'controls' },
      h('button', { type: 'button', onclick: dealBatch }, `Run preprocessing (deal ${BATCH_SIZE} triples)`),
    ),
    notice,
    h(
      'p',
      { class: 'note' },
      'A simulated trusted dealer supplies input-independent triples. The original 2012 SPDZ protocol generates them with somewhat homomorphic encryption. MASCOT uses oblivious transfer. This browser models the dealer interface and does not measure the cost of either preprocessing protocol.',
    ),
  )
}
