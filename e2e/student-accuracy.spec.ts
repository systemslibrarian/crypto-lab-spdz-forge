import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test('ordinary addition and variance show their opening scope and retain refill focus', async ({ page }) => {
  await page.setViewportSize({ width: 380, height: 844 })
  await page.goto('.')
  const intro = page.locator('[aria-labelledby=intro-h]')
  await expect(intro).toContainText('A failed check means the parties must reject the candidate result.')
  await expect(intro).toContainText("or validate the parties' original inputs.")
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
  const refill = result.getByRole('button', { name: 'Run preprocessing now' })
  await expect(refill).toBeVisible()
  await expect(result).not.toContainText('6.0000')
  await refill.press('Enter')
  await expect(run).toBeFocused()
  await expect(result).toContainText('6.0000')
  await expect(refill).toHaveCount(0)
  await page.getByText('The exact construction on this page', { exact: true }).click()
  await expect(page.getByText(/fix the claimed MAC change independently/)).toBeVisible()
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
    await expect(result).toBeEmpty()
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
  const run = page.getByRole('button', { name: 'Compute variance over MPC' })
  const result = page.locator('#var-out')
  for (const [i, count] of ['0', '0', '1'].entries()) {
    await page.locator(`#var-${i}`).fill(count)
  }
  await run.click()
  await expect(result).toContainText('2 / 9 ≈ 0.2222')
  await expect(result).toContainText('MAC check passed')
  await page.locator('#var-2').fill('3')
  await expect(result).not.toContainText('0.2222')
  await run.click()
  await expect(result).toContainText('18 / 9 = 2.0000')
  await page.locator('#var-2').fill('999999')
  await expect(result).not.toContainText('2.0000')
  await run.click()
  await expect(result).not.toContainText('Population variance')
  await result.getByRole('button', { name: 'Run preprocessing now' }).click()
  await expect(result).toContainText('1999996000002 / 9 = 222221777778.0000')
  const { violations } = await new AxeBuilder({ page }).include('#panel-var')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(violations).toEqual([])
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
  await expect(stage).toBeEmpty()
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
