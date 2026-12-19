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

  for (const [i, input] of ['0', '3', '9'].entries()) {
    await page.locator(`#var-${i}`).fill(input)
  }
  await run.press('Enter')
  await expect(result).toContainText('126 / 9 = 14.0000')
  await expect(meter).toHaveAttribute('aria-valuenow', '4')
  await failNextDraw()
  await run.press('Enter')
  await expect(result).toContainText('could not prepare input shares')
  await expect(result).not.toContainText('Population variance')
  await expect(meter).toHaveAttribute('aria-valuenow', '4')
  await expect(run).toBeFocused()
  await run.press('Enter')
  await expect(result).toContainText('126 / 9 = 14.0000')
  await expect(meter).toHaveAttribute('aria-valuenow', '0')

  await run.press('Enter')
  const refill = result.getByRole('button', { name: 'Retry using the bank' })
  await failNextDraw()
  await refill.press('Enter')
  await expect(result).toContainText('No new triples were added')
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
