// Run from the project root with a Chrome installation that includes
// Korean fonts. Rebuild this static texture if streetAtlas changes.
import { readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { transpileModule, ModuleKind, ScriptTarget } from 'typescript'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const input = 'src/blackout/boulevard-art.ts'
const output = 'public/games/seoul-blackout/gangnam.webp'
const code = transpileModule(await readFile(input, 'utf8'), {
  compilerOptions: { module: ModuleKind.CommonJS, target: ScriptTarget.ES2020 },
}).outputText

const browser = await chromium.launch({
  // Keep subpixel coverage deterministic on the same Chrome and font versions.
  args: ['--disable-accelerated-2d-canvas'],
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
})
try {
  const page = await browser.newPage()
  const { calls, expected, pixels } = await page.evaluate((code) => {
    const exports = {}
    const load = new Function('exports', 'require', code)
    load(exports, () => ({
      CanvasTexture: class {
        constructor(image) {
          this.image = image
        }
      },
    }))
    let seed = 420
    let calls = 0
    const random = () => {
      calls++
      return (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    }
    const canvas = exports.streetAtlas(random).image
    return { calls, expected: exports.streetSamples, pixels: canvas.toDataURL().split(',')[1] }
  }, code)
  assert.equal(calls, expected, 'Update the number of samples skipped by streetAtlas')
  const source = Buffer.from(pixels, 'base64')
  const webp = await sharp(source).webp({ lossless: true }).toBuffer()
  const before = await sharp(source).ensureAlpha().raw().toBuffer()
  const after = await sharp(webp).ensureAlpha().raw().toBuffer()
  assert.ok(before.equals(after), 'Street atlas pixels changed during compression')
  await writeFile(output, webp)
  console.log('Baked', output, webp.length, 'bytes')
} finally {
  await browser.close()
}
