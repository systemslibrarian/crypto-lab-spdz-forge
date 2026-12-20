import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test('ordinary variance keeps unused triples and offers a keyboard retry after interruption', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 850 })
  await page.goto('.')
  const failNextDraw = () => page.evaluate(() => {
    const original = crypto.getRandomValues.bind(crypto)
    crypto.getRandomValues = () => {
      crypto.getRandomValues = original
      throw new DOMException('Temporary test interruption', 'OperationError')
    }
  })
  const run = page.getByRole('button', { name: 'Compute variance over MPC' })
  const meter = page.getByRole('meter', { name: 'Unused triples remaining in the bank' })
  const result = page.locator('#var-out')
  const status = page.locator('#panel-var').getByRole('status')

  for (const [i, input] of ['0', '3', '9'].entries()) {
    await page.locator(`#var-${i}`).fill(input)
  }
  await run.press('Enter')
  await expect(result).toContainText('126 / 9 = 14.0000')
  await expect(status).toHaveText('Population variance: 14.0000. Matches the plaintext comparison.')
  await expect(meter).toHaveAttribute('aria-valuenow', '4')
  await failNextDraw()
  await run.press('Enter')
  await expect(status).toContainText('could not prepare input shares')
  await expect(result).not.toContainText('Population variance')
  await expect(meter).toHaveAttribute('aria-valuenow', '4')
  await expect(run).toBeFocused()
  await run.press('Enter')
  await expect(result).toContainText('126 / 9 = 14.0000')
  await expect(meter).toHaveAttribute('aria-valuenow', '0')

  await run.press('Enter')
  await expect(status).toContainText('fewer than four triples')
  await expect(status.getByRole('button')).toHaveCount(0)
  const refill = result.getByRole('button', { name: 'Retry using the bank' })
  await failNextDraw()
  await refill.press('Enter')
  await expect(status).toContainText('No new triples were added')
  await expect(result).not.toContainText('Population variance')
  await expect(meter).toHaveAttribute('aria-valuenow', '0')
  await expect(refill).toBeFocused()
  const { violations } = await new AxeBuilder({ page }).include('#panel-var')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(violations).toEqual([])
  await refill.press('Enter')
  await expect(run).toBeFocused()
  await expect(meter).toHaveAttribute('aria-valuenow', '4')
  await expect(result).toContainText('126 / 9 = 14.0000')
})

test('ordinary variance retires its short announcement and detailed evidence on edit', async ({ page }) => {
  await page.goto('.')
  const panel = page.locator('#panel-var')
  const status = panel.getByRole('status')
  const count = page.locator('#var-2')
  await page.locator('#var-0').fill('0')
  await page.locator('#var-1').fill('0')
  await count.fill('1')
  await panel.getByRole('button', { name: 'Compute variance over MPC' }).press('Enter')
  await expect(status).toHaveText('Population variance: 0.2222. Matches the plaintext comparison.')
  await expect(panel.locator('#var-out')).toContainText('2 / 9 ≈ 0.2222')
  await count.fill('')
  await expect(status).toHaveText('Variance evidence cleared. Compute again for the current settings.')
  await expect(panel.locator('#var-details')).toBeEmpty()
  await panel.getByRole('button', { name: 'Compute variance over MPC' }).press('Enter')
  await expect(status).toContainText('County count must be a whole number')
  await expect(count).toBeFocused()
  await expect(count).toHaveAttribute('aria-describedby', 'var-count-error')
})
