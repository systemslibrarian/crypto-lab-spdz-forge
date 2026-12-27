import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test('ordinary addition identifies invalid input and supports a retry after interruption', async ({ page }) => {
  await page.setViewportSize({ width: 380, height: 844 })
  await page.goto('.')
  const addition = page.getByRole('region', { name: 'Addition is free' })
  const run = addition.getByRole('button', { name: 'Share & add' })
  const x = addition.getByRole('textbox', { name: 'Secret x', exact: true })
  const y = addition.getByRole('textbox', { name: 'Secret y', exact: true })
  const out = addition.locator('#add-out')
  const status = addition.locator('#add-status')
  const guidance = 'Enter 1–9 decimal digits per operand. Zero and leading zeros are accepted.'

  await expect(x).toHaveAccessibleDescription(guidance)
  await expect(y).toHaveAccessibleDescription(guidance)
  await x.fill('19')
  await y.fill('23')
  await run.press('Enter')
  await expect(out).toContainText('19 + 23 = 42')
  await y.fill('3e2')
  await run.press('Enter')
  await expect(y).toBeFocused()
  await expect(y).toHaveAttribute('aria-invalid', 'true')
  await expect(y).toHaveAccessibleDescription(/Enter 1–9 decimal digits per operand.*Secret y must be a whole number/)
  await expect(y).toHaveAccessibleDescription(/Secret y must be a whole number.*Nothing was shared/)
  await expect(out.getByRole('table')).toHaveCount(0)
  await y.fill('7')
  await expect(y).not.toHaveAttribute('aria-invalid')
  await expect(y).toHaveAccessibleDescription(guidance)

  await page.evaluate(() => {
    const getRandomValues = Crypto.prototype.getRandomValues
    Crypto.prototype.getRandomValues = function () {
      Crypto.prototype.getRandomValues = getRandomValues
      throw new Error('Classroom randomness unavailable')
    }
  })
  await run.press('Enter')
  await expect(run).toBeFocused()
  await expect(status).toContainText('Sharing did not finish. No sum was reconstructed.')
  await expect(out.getByRole('table')).toHaveCount(0)
  await run.press('Enter')
  await expect(out).toContainText('19 + 7 = 26')

  const scan = await new AxeBuilder({ page }).include('[aria-labelledby="add-h"]')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(scan.violations).toEqual([])
})

test('ordinary addition and variance show their opening scope and retain refill focus', async ({ page }) => {
  await page.setViewportSize({ width: 380, height: 844 })
  await page.goto('.')
  const intro = page.locator('[aria-labelledby=intro-h]')
  await expect(intro).toContainText('A failed check means the parties must reject the candidate result.')
  await expect(intro).toContainText("or validate the parties' original inputs.")
  const scope = page.locator('[aria-labelledby=scope-h]')
  await expect(scope).toContainText('the authentication data and the candidate value disagree')
  await expect(scope).toContainText('It leaves the cause and any responsible party unresolved.')
  await page.locator('#add-x').fill('7')
  await page.locator('#add-y').fill('8')
  await page.getByRole('button', { name: 'Share & add' }).click()
  await expect(page.locator('#add-out')).toContainText('7 + 8 = 15')
  await expect(page.locator('#add-out')).toContainText('Directly reconstructing')
  await expect(page.locator('#add-out')).toContainText('adding shares needs no messages')
  await expect(page.locator('#add-out')).toContainText('Opening the sum requires bringing the result shares together')
  await expect(page.locator('#add-out')).toContainText('The opened sum can reveal an operand')

  for (const [i, count] of ['3', '6', '9'].entries()) {
    await page.locator(`#var-${i}`).fill(count)
  }
  const run = page.getByRole('button', { name: 'Compute variance over MPC' })
  const result = page.locator('#var-out')
  await run.click()
  await expect(result).toContainText('6.0000')
  await expect(result).toContainText('MAC check passed')
  await run.click()
  await run.click()
  const refill = result.getByRole('button', { name: 'Retry using the bank' })
  await expect(refill).toBeVisible()
  await expect(result).not.toContainText('6.0000')
  await refill.press('Enter')
  await expect(run).toBeFocused()
  await expect(result).toContainText('6.0000')
  await expect(refill).toHaveCount(0)
  await page.getByText('The exact construction on this page', { exact: true }).click()
  await expect(page.getByText(/fix the claimed MAC change independently/)).toBeVisible()
  await expect(page.getByText(/That probability is nonzero with a fresh key/)).toBeVisible()
  await expect(page.getByText(/under the same key does not create independent trials/)).toBeVisible()
  const { violations } = await new AxeBuilder({ page })
    .include('#panel-var')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(violations).toEqual([])
})

for (const width of [1280, 380]) {
  test(`an unauthenticated variance candidate is withheld at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('.')

    const result = page.locator('#var-out')
    const run = page.getByRole('button', { name: 'Compute variance over MPC' })
    await run.click()
    await expect(result).toContainText('716.6667')
    await page.getByLabel(/Scenario control: make St/).check()
    await expect(result).toHaveText('Variance evidence cleared. Compute again for the current settings.')
    await expect(result).not.toContainText('MAC check passed')
    await run.click()
    await expect(result).toContainText('ABORT — no authenticated statistic accepted')
    await expect(result).toContainText('reconstructs a candidate statistic before checking it')
    await expect(result).toContainText('8 masked openings')
    await expect(result).not.toContainText('Population variance')
    await expect(result).not.toContainText('MAC check passed')

    const { violations } = await new AxeBuilder({ page })
      .include('#panel-var')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(violations).toEqual([])
  })
}

test('ordinary variance shows a fraction and marks the rounded decimal', async ({ page }) => {
  await page.goto('.')
  await expect(page.locator('#mac-evidence-scope')).toContainText('A failed check indicates an inconsistency');
  await expect(page.locator('#var-output-scope')).toContainText('Knowing one hospital’s count can rule out possibilities');

  const run = page.getByRole('button', { name: 'Compute variance over MPC' })
  const result = page.locator('#var-out')
  for (const [i, count] of ['0', '0', '1'].entries()) {
    await page.locator(`#var-${i}`).fill(count)
  }
  await run.click()
  await expect(result).toContainText('2 / 9 ≈ 0.2222')
  await expect(result).toContainText('averaging squared distances from the mean')
  await expect(result).toContainText('The numerator is a separate, final opening and was attempted in this run.')
  await expect(page.locator('#panel-var')).toContainText('If a multiplication check fails, the run stops before the final numerator opening.')
  await expect(page.locator('#panel-var')).toContainText('then divides by 9 after opening M')
  await expect(result).toContainText('MAC check passed')
  const county = page.locator('#var-2')
  await county.fill('3')
  await expect(county).toBeFocused()
  await expect(result).toHaveText('Variance evidence cleared. Compute again for the current settings.')
  await expect(result).not.toContainText('0.2222')
  await expect(result).not.toContainText('MAC check passed')
  await run.click()
  await expect(result).toContainText('18 / 9 = 2.0000')
  await page.locator('#var-2').fill('999999')
  await expect(result).not.toContainText('2.0000')
  await run.click()
  await expect(result).not.toContainText('Population variance')
  await result.getByRole('button', { name: 'Retry using the bank' }).click()
  await expect(result).toContainText('1999996000002 / 9 = 222221777778.0000')
  const bank = page.locator('#panel-pre .meter')
  const available = await bank.getAttribute('aria-valuenow')
  await county.fill('1000000')
  await expect(result).toHaveText('Variance evidence cleared. Compute again for the current settings.')
  await run.click()
  await expect(result).toContainText('County count must be a whole number entered as 1–6 decimal digits.')
  await expect(county).toBeFocused()
  await expect(county).toHaveAttribute('aria-invalid', 'true')
  await expect(county).toHaveAccessibleDescription(/County count must be a whole number/)
  await expect(page.locator('#var-0')).not.toHaveAttribute('aria-invalid', 'true')
  await expect(bank).toHaveAttribute('aria-valuenow', available!)
  await expect(result).not.toContainText('Population variance')
  const { violations } = await new AxeBuilder({ page }).include('#panel-var')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(violations).toEqual([])
  await county.fill('1')
  await expect(county).not.toHaveAttribute('aria-invalid', 'true')
  await expect(county).toHaveAccessibleDescription('Enter 1–6 decimal digits per count. Zero and leading zeros are accepted.')
  await expect(result).toHaveText('Compute variance again for the current inputs.')
})

test('the shared bank counts withdrawals when a multiplication starts', async ({ page }) => {
  await page.goto('.')
  const bank = page.locator('#panel-pre')
  const meter = bank.getByRole('meter')
  const x = page.locator('#mul-x')
  const y = page.locator('#mul-y')
  const start = page.getByRole('button', { name: 'Start multiplication' })
  const stage = page.locator('#mul-stage')

  await expect(meter).toHaveAttribute('aria-valuenow', '8')
  await x.fill('8')
  await y.fill('9')
  await start.click()
  await expect(stage).toContainText('Step 1')
  await expect(stage).not.toContainText('both sides equal')
  await expect(meter).toHaveAttribute('aria-valuenow', '7')
  await expect(bank).toContainText('Withdrawn (online): 1')

  await page.getByRole('button', { name: 'Next step' }).click()
  await expect(stage).toContainText('already withdrawn when you started')
  for (let step = 0; step < 4; step++) {
    await page.getByRole('button', { name: 'Next step' }).click()
  }
  await expect(stage).toContainText('8 × 9 mod p = 72')
  await expect(stage).toContainText('MAC check passed')
  await expect(meter).toHaveAttribute('aria-valuenow', '7')

  await x.fill('1.5')
  await expect(stage).toHaveText('Multiplication evidence cleared. Start again for the current inputs.')
  await start.click()
  await expect(stage).toContainText('nothing was run')
  await expect(meter).toHaveAttribute('aria-valuenow', '7')
  await x.fill('0')
  await start.click()
  for (let step = 0; step < 5; step++) {
    await page.getByRole('button', { name: 'Next step' }).click()
  }
  await expect(stage).toContainText('0 × 9 mod p = 0')

  for (const [i, count] of ['3', '6', '9'].entries()) {
    await page.locator(`#var-${i}`).fill(count)
  }
  await page.getByRole('button', { name: 'Compute variance over MPC' }).click()
  await expect(page.locator('#var-out')).toContainText('4 triples withdrawn from the bank')
  await expect(page.locator('#var-out')).toContainText('54 / 9 = 6.0000')
  await expect(meter).toHaveAttribute('aria-valuenow', '2')
  const { violations } = await new AxeBuilder({ page }).include('#panel-pre')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(violations).toEqual([])
})

test('a chance match from a fresh triple does not assert reuse', async ({ page }) => {
  await page.addInitScript(() => {
    const random = crypto.getRandomValues.bind(crypto)
    // Exercise equality at the UI boundary using only the ordinary fresh route.
    // Equal draws stand in for the rare outcome of independent sampling.
    Object.defineProperty(crypto, 'getRandomValues', {
      value(array: ArrayBufferView<ArrayBuffer>) {
        return array instanceof BigUint64Array ? array.fill(7n) : random(array)
      },
    })
  })
  await page.goto('.')
  const bank = page.locator('#panel-pre').getByRole('meter')
  await page.getByRole('button', { name: 'Start multiplication' }).click()
  for (let step = 0; step < 5; step++) {
    await page.getByRole('button', { name: 'Next step' }).click()
  }
  await expect(bank).toHaveAttribute('aria-valuenow', '7')
  await page.getByRole('button', { name: 'Use a fresh triple' }).click()
  await expect(bank).toHaveAttribute('aria-valuenow', '6')
  const comparison = page.locator('#mul-reuse-out')
  await expect(comparison).toContainText('Fresh triple: the differences happen to match')
  await expect(comparison).toContainText('probability 1/p')
  await expect(comparison.locator('.chip-alarm')).toHaveCount(0)
  const { violations } = await new AxeBuilder({ page }).include('#mul-reuse-out')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(violations).toEqual([])
})

test('the Beaver walkthrough keeps keyboard focus and hides the final exhibit before opening', async ({ page }) => {
  await page.goto('.')
  const stage = page.locator('#mul-stage')
  const breakout = page.locator('#mul-breakout')
  const next = stage.getByRole('button', { name: 'Next step' })
  const back = stage.getByRole('button', { name: 'Back' })
  await page.locator('#mul-x').fill('8')
  await page.locator('#mul-y').fill('9')
  await page.getByRole('button', { name: 'Start multiplication' }).press('Enter')
  await next.press('Enter')
  await expect(stage).toContainText('Step 2')
  await expect(next).toBeFocused()
  await next.press('Enter')
  await expect(stage).toContainText('Step 3')
  await expect(stage).toContainText('uniformly and independently, kept secret from the observer, and used for only this multiplication')
  await expect(stage).toContainText('The opening d alone reveals no information about x')
  await expect(stage).toContainText('A public result can still reveal information about the inputs')
  await next.press('Enter')
  await expect(stage).toContainText('Step 4')
  await expect(stage).toContainText('the opening e = y − b alone reveals no information about y')
  await next.press('Enter')
  await expect(stage).toContainText('Step 5')
  await expect(stage).toContainText('P₀ adds the public d·e once to its value share')
  await expect(stage).toContainText('Each party adds αᵢ·d·e to its MAC share')
  await expect(stage).toContainText('has not yet been opened or checked')
  await expect(stage).not.toContainText('MAC check passed')
  await next.press('Enter')
  await expect(stage).toContainText('8 × 9 mod p = 72')
  await expect(stage).toContainText('MAC check passed')
  await expect(back).toBeFocused()
  await expect(breakout.getByRole('heading').first()).toBeVisible()
  await back.press('Enter')
  await expect(stage).toContainText('Step 5')
  await expect(back).toBeFocused()
  await expect(breakout).toBeEmpty()
  await expect(stage).not.toContainText('MAC check passed')
  for (let step = 0; step < 4; step++) await back.press('Enter')
  await expect(stage).toContainText('Step 1')
  await expect(next).toBeFocused()
  const { violations } = await new AxeBuilder({ page }).include('#panel-beaver')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(violations).toEqual([])
})

test('an unchanged classroom sum does not earn an integrity verdict on the unchecked path', async ({ page }) => {
  await page.setViewportSize({ width: 380, height: 844 })
  await page.goto('.')
  const panel = page.locator('#panel-mac')
  const results = panel.locator('#mac-out')
  await panel.locator('#mac-delta').fill('0')
  await panel.locator('#mac-delta-gamma').fill('0')
  await panel.getByRole('button', { name: 'Cheat & open in both protocols' }).click()

  const valueShares = await results.locator('table tbody tr td:first-of-type').allTextContents()
  const modulus = (1n << 61n) - 1n
  const sum = valueShares.reduce((total, share) => total + BigInt(share.trim()), 0n) % modulus
  expect(sum).toBe(42n)
  await expect(results.getByText(`ACCEPTED — opened value ${sum}`)).toHaveCount(2)
  await expect(results.getByRole('heading', { name: 'Direct reconstruction (MAC unchecked)' })).toBeVisible()
  await expect(results.getByText('Matches the classroom value — no MAC checked')).toBeVisible()
  await expect(results.getByText('MAC check passed: Σσᵢ = 0')).toHaveCount(1)
  await expect(results).not.toContainText('integrity held')

  await panel.locator('#mac-delta').fill('')
  await expect(results).toBeEmpty()
  const { violations } = await new AxeBuilder({ page }).include('#panel-mac')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(violations).toEqual([])
})

for (const retryCase of [
  { panel: 'Beaver', action: 'Start multiplication', selector: '#mul-stage', evidence: 'Step 1', left: '7' },
  { panel: 'variance', action: 'Compute variance over MPC', selector: '#var-out', evidence: '716.6667', left: '4' },
]) {
  test(`the ${retryCase.panel} retry uses triples already replenished by another panel`, async ({ page }) => {
    await page.goto('.')
    const bank = page.locator('#panel-pre')
    const meter = bank.getByRole('meter')
    const variance = page.getByRole('button', { name: 'Compute variance over MPC' })
    const action = page.getByRole('button', { name: retryCase.action })
    const result = page.locator(retryCase.selector)

    await variance.click()
    await variance.click()
    await expect(meter).toHaveAttribute('aria-valuenow', '0')
    await action.click()
    await bank.getByRole('button', { name: 'Run preprocessing (deal 8 triples)' }).click()
    await expect(meter).toHaveAttribute('aria-valuenow', '8')
    await expect(bank).toContainText('Dealt (offline): 16')

    await result.getByRole('button', { name: /Run preprocessing now|Retry using the bank/ }).press('Enter')
    await expect(action).toBeFocused()
    await expect(result).toContainText(retryCase.evidence)
    await expect(meter).toHaveAttribute('aria-valuenow', retryCase.left)
    await expect(bank).toContainText('Dealt (offline): 16')
  })
}

test('edited addition and multiplication announce retired evidence and allow a fresh run', async ({ page }) => {
  await page.setViewportSize({ width: 380, height: 844 })
  await page.goto('.')

  const addButton = page.getByRole('button', { name: 'Share & add' })
  const addStatus = page.locator('#add-status[role="status"]')
  const addDetails = page.locator('#add-out')
  const firstAddend = page.locator('#add-x')
  await addButton.click()
  await expect(addStatus).toHaveText('Reconstructed sum: 42. Matches direct addition.')
  await expect(addDetails).not.toHaveAttribute('role', 'status')
  await expect(addDetails.getByRole('columnheader', { name: 'share of x = 12' })).toBeVisible()
  await firstAddend.fill('13')
  await expect(firstAddend).toBeFocused()
  await expect(addStatus).toHaveText('Addition evidence cleared. Share and add again for the current inputs.')
  await expect(addDetails).toBeEmpty()
  await addButton.press('Enter')
  await expect(addDetails.getByRole('columnheader', { name: 'share of x = 13' })).toBeVisible()

  const start = page.getByRole('button', { name: 'Start multiplication' })
  const mulStatus = page.getByRole('status', { name: 'Multiplication progress' })
  const secondFactor = page.locator('#mul-y')
  await start.click()
  await expect(mulStatus).toContainText('Step 1')
  await secondFactor.fill('8')
  await expect(secondFactor).toBeFocused()
  await expect(mulStatus).toHaveText('Multiplication evidence cleared. Start again for the current inputs.')
  await expect(page.locator('#mul-breakout')).toBeEmpty()
  await start.press('Enter')
  const next = page.locator('#mul-stage').getByRole('button', { name: 'Next step' })
  for (let step = 0; step < 5; step++) await next.press('Enter')
  await expect(mulStatus).toContainText('Product 48. MAC check passed.')
  await expect(page.locator('#mul-stage')).toContainText('6 × 8 mod p = 48')

  const { violations } = await new AxeBuilder({ page })
    .include('#add-status')
    .include('#add-out')
    .include('#mul-stage')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(violations).toEqual([])
})

test('an interrupted preprocessing batch leaves the bank unchanged until retry', async ({ page }) => {
  await page.setViewportSize({ width: 380, height: 844 })
  await page.goto('.')
  const deal = page.getByRole('button', { name: 'Run preprocessing (deal 8 triples)' })
  const bank = page.locator('.bank-meter')
  const notice = page.locator('#preprocessing-notice')
  await expect(bank).toContainText('Dealt (offline): 8')
  await expect(bank).toContainText('Withdrawn (online): 0')
  await expect(bank).toContainText('Available: 8')
  await page.evaluate(() => {
    const original = crypto.getRandomValues
    let draws = 0
    crypto.getRandomValues = function (array) {
      // Each triple consumes 14 field samples. Complete one before interrupting.
      if (++draws === 15) {
        crypto.getRandomValues = original
        throw new Error('Simulated dealer interruption')
      }
      original.call(this, array)
      return array
    }
  })

  await deal.press('Enter')
  await expect(notice).toContainText('No new triples were added')
  await expect(deal).toBeFocused()
  await expect(bank.getByRole('meter')).toHaveAttribute('aria-valuenow', '8')
  await expect(bank.getByRole('meter')).toHaveAttribute('aria-valuemax', '8')
  const audit = await new AxeBuilder({ page }).include('#preprocessing-notice').include('.bank-meter')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(audit.violations).toEqual([])

  await deal.press('Enter')
  await expect(notice).toBeEmpty()
  await expect(bank).toContainText('Dealt (offline): 16')
  await expect(bank).toContainText('Available: 16')
  await expect(bank.getByRole('meter')).toHaveAttribute('aria-valuenow', '16')
  await expect(bank.getByRole('meter')).toHaveAttribute('aria-valuemax', '16')
  await expect(deal).toBeFocused()
})

test('the ordinary Beaver walkthrough recovers from sharing and refill interruptions', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 850 })
  await page.goto('.')
  const start = page.getByRole('button', { name: 'Start multiplication' })
  const stage = page.locator('#mul-stage')
  const bank = page.locator('#panel-pre').getByRole('meter')
  const interrupt = () => page.evaluate(() => {
    const random = crypto.getRandomValues
    crypto.getRandomValues = () => {
      crypto.getRandomValues = random
      throw new DOMException('Classroom randomness unavailable', 'OperationError')
    }
  })

  await start.press('Enter')
  for (let step = 0; step < 5; step++) await stage.getByRole('button', { name: 'Next step' }).click()
  await expect(stage).toContainText('6 × 7 mod p = 42')
  await expect(bank).toHaveAttribute('aria-valuenow', '7')
  await interrupt()
  await start.press('Enter')
  await expect(stage).toContainText('Could not share the inputs. No triple was withdrawn.')
  await expect(stage).not.toContainText('MAC check passed')
  await expect(bank).toHaveAttribute('aria-valuenow', '7')
  await expect(start).toBeFocused()

  for (let i = 0; i < 7; i++) await start.press('Enter')
  await expect(bank).toHaveAttribute('aria-valuenow', '0')
  await start.press('Enter')
  const retry = stage.getByRole('button', { name: 'Retry using the bank' })
  await interrupt()
  await retry.press('Enter')
  await expect(stage).toContainText('The dealer could not refill the bank.')
  await expect(bank).toHaveAttribute('aria-valuenow', '0')
  await expect(retry).toBeFocused()
  const scan = await new AxeBuilder({ page }).include('#panel-beaver')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(scan.violations).toEqual([])

  await retry.press('Enter')
  await expect(stage).toContainText('Step 1')
  await expect(bank).toHaveAttribute('aria-valuenow', '7')
  await expect(start).toBeFocused()
  for (let step = 0; step < 5; step++) await stage.getByRole('button', { name: 'Next step' }).click()
  await expect(stage).toContainText('6 × 7 mod p = 42')
  await expect(stage).toContainText('MAC check passed')
})

for (const width of [390, 320]) {
  test(`the delayed-check hash wraps at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('.')
    await page.getByRole('button', { name: 'Run two-gate trace' }).click()
    await expect(page.locator('#delayed-out')).toContainText(/offset\): [0-9a-f]{64}/i)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  })
}
