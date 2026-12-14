import { once } from 'node:events'
import { mkdir, readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, expect } from '@playwright/test'

const base = '/ember-ledger/'
const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const output = new URL('../verification/pages/', import.meta.url)
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.txt': 'text/plain', '.webmanifest': 'application/manifest+json' }
const failures = []
let deployedUpdate = false
let requestsForFallback = 0
const server = createServer(async (request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost')
  const file = pathname.startsWith(base) ? pathname.slice(base.length) || 'index.html' : null
  try {
    if (file === null) throw new Error('Request outside the Pages base')
    const filePath = resolve(dist, file)
    if (!filePath.startsWith(dist)) throw new Error('Request outside dist')
    if (!extname(file) && request.headers.accept?.includes('text/html')) {
      requestsForFallback++
      response.writeHead(200, { 'Content-Type': types['.html'] })
      response.end(await readFile(resolve(dist, '404.html')))
      return
    }
    const bytes = await readFile(filePath)
    response.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' })
    response.end(file === 'sw.js' && deployedUpdate ? Buffer.concat([bytes, Buffer.from('\n// next deployment\n')]) : bytes)
  } catch {
    failures.push(pathname)
    response.writeHead(404).end()
  }
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const origin = `http://127.0.0.1:${server.address().port}`
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined })
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const errors = []
  context.on('response', (response) => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`) })
  context.on('page', (page) => {
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
    page.on('pageerror', (error) => errors.push(error.message))
  })
  await context.addInitScript(() => {
    window.addEventListener('beforeinstallprompt', (event) => {
      if (event.isTrusted) { event.preventDefault(); event.stopImmediatePropagation() }
    }, { capture: true })
  })
  const page = await context.newPage()
  const button = (name, scope = page) => scope.getByRole('button', { name, exact: true })
  const screenshot = (name) => page.screenshot({ path: new URL(`${name}.png`, output).pathname })
  const route = `${origin}${base}campaign/session`
  await page.goto(route)
  await expect(page.getByRole('heading', { name: 'Character Sheet', exact: true })).toBeVisible()
  expect(requestsForFallback).toBe(1)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Character Sheet', exact: true })).toBeVisible()
  expect(page.url()).toBe(route)

  const manifestUrl = await page.locator('link[rel=manifest]').evaluate((element) => element.href)
  expect(manifestUrl).toBe(`${origin}${base}manifest.webmanifest`)
  const manifest = await (await page.request.get(manifestUrl)).json()
  expect(manifest).toMatchObject({ start_url: base, scope: base, display: 'standalone' })
  const iconUrls = await page.locator('link[rel=icon], .sidebar .brand img').evaluateAll((elements) => elements.map((element) => element.href || element.src))
  expect(iconUrls).toEqual([`${origin}${base}icon.svg`, `${origin}${base}icon.svg`])
  for (const url of [...iconUrls, ...manifest.icons.map(({ src }) => new URL(src, manifestUrl).href)]) {
    expect(url.startsWith(`${origin}${base}`)).toBe(true)
    expect((await page.request.get(url)).ok()).toBe(true)
  }
  await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.scope)).toBe(`${origin}${base}`)
  await page.waitForFunction(() => navigator.serviceWorker.controller?.scriptURL.endsWith('/ember-ledger/sw.js'))
  await button('SRD Compendium').click()
  await page.getByRole('searchbox').fill('longsword')
  await expect(page.getByRole('heading', { name: 'Longsword', exact: true })).toBeVisible()
  const attribution = await page.getByRole('link', { name: 'Attribution' }).evaluate((link) => link.href)
  expect(attribution).toBe(`${origin}${base}srd-attribution.txt`)
  expect((await page.request.get(attribution)).ok()).toBe(true)
  console.log('PASS: subpath fallback and refresh, manifest and icons, bundled SRD and attribution, and scoped service worker.')

  await button('Settings').click()
  const install = button('Install App')
  await expect(install).toHaveCount(0)
  await expect(page.getByText('To install, use the install icon in the Chrome or Edge address bar.')).toBeVisible()
  const emitInstallPrompt = (target) => target.evaluate(() => {
    const event = new Event('beforeinstallprompt', { cancelable: true })
    Object.defineProperty(event, 'prompt', { value: () => { document.body.dataset.prompted = 'true'; return Promise.resolve() } })
    window.dispatchEvent(event)
    return event.defaultPrevented
  })
  expect(await emitInstallPrompt(page)).toBe(true)
  await expect(install).toHaveCount(2)
  await screenshot('01-install-app')
  await install.last().click()
  await expect(page.locator('body')).toHaveAttribute('data-prompted', 'true')
  await expect(install).toHaveCount(0)
  await emitInstallPrompt(page)
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')))
  await expect(install).toHaveCount(0)
  await expect(page.getByText('Ember Ledger is installed.')).toBeVisible()

  const standalone = await context.newPage()
  await standalone.addInitScript(() => {
    const original = window.matchMedia.bind(window)
    window.matchMedia = (query) => query === '(display-mode: standalone)'
      ? Object.assign(new EventTarget(), { matches: true, media: query })
      : original(query)
  })
  await standalone.goto(`${origin}${base}`)
  await button('Settings', standalone).click()
  await emitInstallPrompt(standalone)
  await expect(button('Install App', standalone)).toHaveCount(0)
  await expect(standalone.getByText('Ember Ledger is installed.')).toBeVisible()
  await standalone.close()
  console.log('PASS: Install App appears in navigation and Settings when prompted, triggers the deferred prompt, and hides after installation or with standalone display mode.')

  await button('New character').click()
  const dialog = page.getByRole('dialog', { name: 'New character', exact: true })
  await dialog.getByLabel('Character name').fill('Pages Rowan')
  await button('Create character', dialog).click()
  await expect(page.getByRole('heading', { name: 'Pages Rowan', exact: true })).toBeVisible()
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Pages Rowan', exact: true })).toBeVisible()
  await button('SRD Compendium').click()
  await page.getByRole('searchbox').fill('longsword')
  await expect(page.getByRole('heading', { name: 'Longsword', exact: true })).toBeVisible()
  await context.setOffline(false)
  deployedUpdate = true
  await page.evaluate(async () => (await navigator.serviceWorker.ready).update())
  const banner = page.getByRole('complementary', { name: 'App update' })
  await expect(banner).toContainText('Update available — Refresh to apply')
  await screenshot('02-app-update')
  await Promise.all([page.waitForEvent('load'), button('Refresh', banner).click()])
  await expect(page.getByRole('heading', { name: 'Pages Rowan', exact: true })).toBeVisible()
  await expect(banner).toHaveCount(0)
  expect(errors).toEqual([])
  expect(failures).toEqual([])
  console.log('PASS: offline reload and SRD access, a real waiting service worker prompts before refreshing, and IndexedDB survives the update. Chromium 1440×900; zero 4xx responses or console/page errors.')
} finally {
  await browser.close()
  server.close()
}
