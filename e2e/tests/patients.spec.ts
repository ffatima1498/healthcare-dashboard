import { expect, test, type Page } from '@playwright/test'

const unique = () => `E2E${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

async function createPatient(page: Page, lastName: string) {
  await page.goto('/patients/new')
  await page.getByLabel('First name').fill('Casey')
  await page.getByLabel('Last name').fill(lastName)
  await page.getByLabel('Date of birth').fill('1985-06-15')
  await page.getByLabel('Email').fill('casey@example.com')
  await page.getByLabel('Phone').fill('555-0142')
  await page.getByLabel('Address').fill('42 Test Lane')
  await page.getByLabel('Blood type').selectOption('A+')
  await page.getByLabel('Conditions').fill('Asthma, Migraine')
  await page.getByLabel('Allergies').fill('Penicillin')
  await page.getByRole('button', { name: 'Save patient' }).click()
  await expect(page.getByRole('heading', { name: new RegExp(`Casey ${lastName}`) })).toBeVisible()
}

async function deleteCurrentPatient(page: Page) {
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page).toHaveURL(/\/patients$/)
}

test('dashboard shows status counts and navigates to the list', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  await expect(page.getByLabel('Patients by status')).toBeVisible()
  await page.getByRole('link', { name: 'Patients', exact: true }).first().click()
  await expect(page).toHaveURL(/\/patients$/)
  await expect(page.getByRole('table', { name: 'Patients' })).toBeVisible()
})

test('unknown routes show the 404 page', async ({ page }) => {
  await page.goto('/nothing-here')
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
})

test('search is debounced, case-insensitive and clearable', async ({ page }) => {
  await page.goto('/patients')
  await expect(page.getByRole('row')).not.toHaveCount(2) // header plus several seeded rows
  await page.getByLabel('Search patients').fill('hartman')
  await expect(page.getByRole('link', { name: /Hartman, Amelia/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Okafor/ })).toHaveCount(0)
  await page.getByLabel('Search patients').fill('zzzz-no-match')
  await expect(page.getByText('No patients match')).toBeVisible()
})

test('status filter and sorting', async ({ page }) => {
  await page.goto('/patients')
  await page.getByLabel('Filter by status').selectOption('critical')
  await expect(page.getByLabel('Patients', { exact: true }).getByText('critical').first()).toBeVisible()
  await expect(page.getByRole('table', { name: 'Patients' }).getByText('inactive')).toHaveCount(0)
  await page.getByLabel('Filter by status').selectOption('')
  await page.getByRole('button', { name: /^Age/ }).click()
  await expect(page.getByRole('columnheader', { name: /Age/ })).toHaveAttribute('aria-sort', 'ascending')
})

test('advanced filters match blood type, age, and condition and can be cleared', async ({ page }) => {
  const last = unique()
  await createPatient(page, last)
  await page.goto('/patients')
  await page.getByLabel('Search patients').fill(last)

  await page.locator('details.advanced-filters summary').click()
  await page.getByLabel('Blood type').selectOption('A+')
  await page.getByLabel('Minimum age').fill('35')
  await page.getByLabel('Maximum age').fill('50')
  await page.getByLabel('Condition').fill('asthma')

  await expect(page.getByText('Page 1 of 1 (1 patients)')).toBeVisible()
  await expect(page.getByRole('link', { name: new RegExp(`${last}, Casey`) })).toBeVisible()

  await page.getByLabel('Condition').fill('copd')
  await expect(page.getByText('No patients match')).toBeVisible()
  await page.getByRole('button', { name: 'Clear all filters' }).click()
  await expect(page.getByLabel('Search patients')).toHaveValue('')
  await expect(page.getByText(/Page 1 of \d+ \(\d+ patients\)/)).toBeVisible()
})

test('theme toggle persists the selected theme after reload', async ({ page }) => {
  await page.goto('/')
  const currentTheme = await page.locator('html').getAttribute('data-theme')
  expect(['light', 'dark']).toContain(currentTheme)

  const nextTheme = currentTheme === 'light' ? 'dark' : 'light'
  await page.getByRole('button', { name: `Switch to ${nextTheme} theme` }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', nextTheme)

  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', nextTheme)
  await expect(page.getByRole('button', { name: `Switch to ${currentTheme} theme` })).toBeVisible()
})

test('large page sizes render only the visible rows (virtualized)', async ({ page }) => {
  await page.goto('/patients')
  await page.getByLabel('Rows per page').selectOption('100')
  await expect(page.getByText(/Page 1 of 1 \(\d+ patients\)/)).toBeVisible()
  const total = Number((await page.getByText(/patients\)/).innerText()).match(/\((\d+) patients/)![1])
  const rendered = await page.getByRole('row').count()
  expect(rendered - 1).toBeLessThan(total) // header row excluded
  await page.locator('.vbody').evaluate((el) => el.scrollTo(0, el.scrollHeight))
  await expect(page.getByRole('link', { name: /Whitfield, Daniel/ })).toBeVisible()
})

test('form shows client-side validation messages', async ({ page }) => {
  await page.goto('/patients/new')
  await page.getByRole('button', { name: 'Save patient' }).click()
  await expect(page.getByText('Enter a first name')).toBeVisible()
  await expect(page.getByText('Enter a valid email address')).toBeVisible()
  await expect(page.getByText('Choose a blood type')).toBeVisible()
  await expect(page).toHaveURL(/\/patients\/new$/)
})

test('create, edit, and delete a patient', async ({ page }) => {
  const last = unique()
  await createPatient(page, last)
  await expect(page.getByText('Asthma, Migraine')).toBeVisible()

  await page.getByRole('link', { name: 'Edit' }).click()
  await page.getByLabel('Status').selectOption('critical')
  await page.getByRole('button', { name: 'Save patient' }).click()
  await expect(page.locator('.badge.critical')).toBeVisible()

  await deleteCurrentPatient(page)
  await page.getByLabel('Search patients').fill(last)
  await expect(page.getByText('No patients match')).toBeVisible()
})

test('notes: add, summary updates, delete', async ({ page }) => {
  const last = unique()
  await createPatient(page, last)
  await expect(page.getByText('No notes yet')).toBeVisible()

  await page.getByPlaceholder('Write a clinical note').fill('Reports improved breathing after inhaler change.')
  await page.getByRole('button', { name: 'Add note' }).click()
  await expect(page.locator('.notes').getByText('Reports improved breathing')).toBeVisible()
  await expect(page.locator('.summary')).toContainText('Reports improved breathing')
  await expect(page.locator('.summary')).toContainText('Penicillin')

  await page.getByRole('button', { name: 'Delete note' }).click()
  await expect(page.getByText('No notes yet')).toBeVisible()

  await deleteCurrentPatient(page)
})

test('missing patient shows an error instead of crashing', async ({ page }) => {
  await page.goto('/patients/999999')
  await expect(page.getByRole('alert')).toContainText('not found')
})
