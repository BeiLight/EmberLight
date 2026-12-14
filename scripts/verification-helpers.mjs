import { expect } from '@playwright/test'

export async function unlockDefaultDm(page) {
  const role = page.locator('.topbar select')
  await expect(role).toHaveValue('player')
  await role.selectOption('dm')
  const dialog = page.getByRole('dialog', { name: 'Unlock DM Mode', exact: true })
  await dialog.getByLabel('DM PIN', { exact: true }).fill('1211')
  await dialog.getByRole('button', { name: 'Unlock', exact: true }).click()
  await expect(role).toHaveValue('dm')
}
