/**
 * Converts the runtime images in public/assets to WebP and deletes the originals.
 * PNGs (UI glyphs, tiles, logos, banners) go LOSSLESS so alpha and edges are
 * bit-identical; the card/avatar JPEGs are produced as WebP directly by
 * crop-user-assets.mjs. PWA icons (public/icons) stay PNG — manifests and iOS
 * need it. Idempotent: skips anything already converted.
 *
 * Run: node scripts/to-webp.mjs
 */
import sharp from 'sharp'
import fs from 'node:fs'
import path from 'node:path'

const DIR = path.resolve(import.meta.dirname, '../public/assets')
const FILES = [
  'banner-1-studentcamp.png', 'banner-2-matricule.png', 'banner-2-matricule-ar.png',
  'empty-sad-box.png', 'logo-progress.png', 'splash-logo.png',
  ...fs.readdirSync(path.join(DIR, 'nav')).map((f) => `nav/${f}`),
  ...fs.readdirSync(path.join(DIR, 'tiles')).map((f) => `tiles/${f}`),
].filter((f) => f.endsWith('.png'))

let before = 0, after = 0
for (const f of FILES) {
  const src = path.join(DIR, f)
  if (!fs.existsSync(src)) continue
  const out = src.replace(/\.png$/, '.webp')
  await sharp(src).webp({ lossless: true, effort: 6 }).toFile(out)
  before += fs.statSync(src).size
  after += fs.statSync(out).size
  fs.unlinkSync(src)
}
console.log(`${FILES.length} files  ${(before / 1024).toFixed(0)}KB → ${(after / 1024).toFixed(0)}KB`)
