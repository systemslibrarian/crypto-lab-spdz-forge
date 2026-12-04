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
  const { violations } = await new AxeBuilder({ page }).include('#panel-var')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(violations).toEqual([])
})
