import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test('ordinary addition keeps each invalid operand identified until that field is valid', async ({ page }) => {
  await page.setViewportSize({ width: 380, height: 844 })
  await page.goto('.')
  const addition = page.getByRole('region', { name: 'Addition is free' })
  const x = addition.getByRole('textbox', { name: 'Secret x' })
  const y = addition.getByRole('textbox', { name: 'Secret y' })
  const share = addition.getByRole('button', { name: 'Share & add' })
  const out = addition.locator('#add-out')
  const status = addition.getByRole('status')

  await expect(addition).toContainText('Share & add shows both operations in one click and displays the opened sum.')
  await expect(out).toBeEmpty()

  await x.fill('9')
  await y.fill('3e2')
  await share.press('Enter')
  await expect(y).toBeFocused()
  await expect(y).toHaveAccessibleDescription(/Secret y must be a whole number/)
  await x.fill('10')
  await expect(y).toHaveAttribute('aria-invalid', 'true')
  await expect(y).toHaveAccessibleDescription(/Secret y must be a whole number/)
  await expect(status).not.toContainText('evidence cleared')

  await x.fill('1000000000')
  await share.press('Enter')
  await expect(x).toBeFocused()
  await expect(x).toHaveAccessibleDescription(/Secret x must be a whole number/)
  await expect(y).toHaveAccessibleDescription(/Secret y must be a whole number/)
  await y.fill('-1')
  await expect(y).toHaveAttribute('aria-invalid', 'true')
  await expect(y).toHaveAccessibleDescription(/Secret y must be a whole number/)
  await expect(x).toHaveAccessibleDescription(/Secret x must be a whole number/)
  await expect(out).toBeEmpty()
  await y.fill('999999999')
  await expect(y).not.toHaveAttribute('aria-invalid')
  await expect(x).toHaveAccessibleDescription(/Secret x must be a whole number/)
  await expect(out.getByRole('table')).toHaveCount(0)

  const scan = await new AxeBuilder({ page }).include('[aria-labelledby="add-h"]')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(scan.violations).toEqual([])

  await x.fill('999999999')
  await expect(x).not.toHaveAttribute('aria-invalid')
  await expect(x).toHaveAccessibleDescription('Enter 1–9 decimal digits per operand. Zero and leading zeros are accepted.')
  await share.press('Enter')
  await expect(out).toContainText('999999999 + 999999999 = 1999999998')

  const field = (1n << 61n) - 1n
  const rows = await out.getByRole('region', { name: 'Share table for the addition' })
    .locator('tbody tr').evaluateAll(rows => rows.map(row =>
      Array.from(row.querySelectorAll('td'), cell => cell.textContent ?? ''),
    ))
  expect(rows).toHaveLength(3)
  let reconstructed = 0n
  for (const row of rows) {
    const [left, right, added] = row.map(BigInt)
    expect(added).toBe((left! + right!) % field)
    reconstructed += added!
  }
  expect(reconstructed % field).toBe(1999999998n)

  await out.getByText('Inspect the MAC shares too', { exact: true }).click()
  await expect(out).toContainText('Its direct reconstruction does not check a MAC.')
  await y.fill('0')
  await expect(out.getByRole('table')).toHaveCount(0)
  await expect(status).toContainText('Addition evidence cleared.')
  await share.press('Enter')
  await expect(out).toContainText('999999999 + 0 = 999999999')
})
