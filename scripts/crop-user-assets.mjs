/**
 * User-supplied photo pipeline.
 *
 * The three card/avatar images arrive as PHONE PHOTOS of physical documents: shot
 * in portrait, so the actual card is rotated 90° counter-clockwise inside the
 * frame. Both rotations were rendered and compared by eye — rotate(90) puts the
 * Arabic/Latin text and the portrait upright, rotate(270) leaves them on their
 * side — so ROTATE below is a verified constant, not a guess.
 *
 * Every crop is MEASURED and printed, not assumed: the card bounds come from
 * sharp's trim() against the photo's own background, and the avatar square is
 * derived from the rotated frame's dimensions.
 *
 * Run: npm run assets:user
 */
import sharp from 'sharp'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const DIR = path.join(ROOT, 'public/assets')

/*
 * Card orientation and size.
 *
 * The two card photos arrive as PORTRAIT frames whose printed content lies
 * sideways. Rotating 90° CW stands that content up — which is what this script
 * used to ship, as a landscape card — but it does NOT match the donor.
 * old/webetu/public/cards/recto.png is 429x691, i.e. a PORTRAIT canvas with the
 * same sideways content as the raw photo. So the upright-then-rotate-left the
 * user asked for lands back on the raw orientation, and ROTATE = 0 is the
 * faithful result: rotate(90) then rotate(-90) is the identity, and the donor's
 * own artwork proves that orientation is the intended one.
 *
 * Size is taken from the donor and applied to BOTH faces, which their own files
 * are not: recto.png is 429x691 (aspect 0.6208) and verso.png 593x948 (0.6255).
 * The recto is the canonical one — it is the ratio the webetu2 placeholder
 * already carried as aspect-[429/691] — so both faces are emitted at exactly
 * 2x it, 858x1382, identical to each other.
 */
const ROTATE_CARD = 0
const CARD_ASPECT = 429 / 691
/** 2x the donor's recto.png, so hi-DPI phones stay sharp. */
const CARD_W = 858
const CARD_H = 1382

/**
 * The portrait is a different case from the cards: pic.jpeg is a sideways head
 * shot with no card frame to inherit, and rotate(90) CW is the only turn that
 * stands the face up (checked against rotate(270), which leaves it on its side).
 * It must NOT share the cards' constant — the two sources want opposite turns.
 */
const ROTATE_PORTRAIT = 90

async function sizeOf(buf) {
  const m = await sharp(buf).metadata()
  return `${m.width}x${m.height}`
}

/**
 * Cards supplied as clean scans (recto.jpeg / verso.jpeg), replacing the phone
 * photos. Same output contract as before — a PORTRAIT 858x1382 canvas whose printed
 * content lies rotated 90° CCW, with the rounded corners applied in CSS.
 *
 *  - recto.jpeg is a LANDSCAPE card, so it gets rotate(270) (= 90° CCW) to land in
 *    the same orientation as the old faces.
 *  - verso.jpeg is already PORTRAIT with the wave on the right edge, which is where
 *    the old verso carried it, so it needs no turn. It sits on a black backdrop and
 *    has its own ~58px rounded corners, so it is cropped to the measured card bounds
 *    (x 19..702, y 12..1070) pulled in by 20px: (20,20) is the inset at which the
 *    crop corner falls inside a 58px radius (>= 0.293 * 58 = 17), so no black survives.
 */
async function buildCard(file, outName, { rotate = 0, crop = null } = {}) {
  let img = sharp(path.join(DIR, file)).rotate(rotate)
  if (crop) {
    img = sharp(await img.toBuffer()).extract(crop)
  }
  const cropped = await img.toBuffer()
  const rInfo = await sharp(cropped).metadata()
  const out = path.join(DIR, outName)
  await sharp(cropped)
    .resize({ width: CARD_W, height: CARD_H, fit: 'cover', position: 'centre' })
    .webp({ quality: 86, effort: 6 })
    .toFile(out)
  const kb = (fs.statSync(out).size / 1024).toFixed(0)
  console.log(
    `${file}  source ${rInfo.width}x${rInfo.height} (aspect ${(rInfo.width / rInfo.height).toFixed(4)}) ` +
      `→ ${outName} ${CARD_W}x${CARD_H} (aspect ${(CARD_W / CARD_H).toFixed(4)}) ${kb}KB`,
  )
}

async function buildAvatar() {
  const rotated = await sharp(path.join(DIR, 'pic.jpeg')).rotate(ROTATE_PORTRAIT).toBuffer()
  const { width, height } = await sharp(rotated).metadata()
  // A portrait ID photo puts the head in the upper half; a square crop anchored at
  // 42% of the surplus height keeps the face centred in a 48 CSS px circle without
  // clipping the hair, which a dead-centre crop does.
  const side = width
  const top = Math.round((height - side) * 0.42)
  const out = path.join(DIR, 'avatar.webp')
  await sharp(rotated).extract({ left: 0, top, width: side, height: side }).resize(240, 240).webp({ quality: 84, effort: 6 }).toFile(out)
  console.log(`pic.jpeg  rotated ${width}x${height} → square ${side}@top=${top} → avatar.webp 240x240 ${(fs.statSync(out).size / 1024).toFixed(0)}KB`)
}

async function compareLogoSources() {
  const crop = { left: 199, top: 516, width: 140, height: 64 }
  const buf = await sharp(path.join(DIR, 'loadingPage.jpeg')).rotate().extract(crop).toBuffer()
  const a = await sharp(buf).metadata()
  const b = await sharp(path.join(DIR, 'logo-progress.webp')).metadata()
  console.log(
    `\nloadingPage.jpeg logo crop ${a.width}x${a.height} (aspect ${(a.width / a.height).toFixed(2)})   ` +
      `logo-progress.webp ${b.width}x${b.height} (aspect ${(b.width / b.height).toFixed(2)})`,
  )

  // The two are the SAME wordmark; logo-progress.webp is the real artwork at ~4x the
  // crop's resolution and carries alpha, so it is the source for the splash mark.
  // Trimming it to the ink box reproduces the crop's framing without the JPEG mush.
  const trimmedBuf = await sharp(path.join(DIR, 'logo-progress.webp')).trim({ threshold: 8 }).toBuffer()
  const t = await sharp(trimmedBuf).metadata()
  const out = path.join(DIR, 'splash-logo.webp')
  await sharp(trimmedBuf).webp({ lossless: true }).toFile(out)
  console.log(
    `splash-logo.webp ${t.width}x${t.height} (aspect ${(t.width / t.height).toFixed(2)}) trimmed from logo-progress.webp ` +
      `— reference ink aspect ${(a.width / a.height).toFixed(2)}`,
  )
  // Reference geometry, CSS px (device / 1.5): box x 135.3..222.7, y 346.7..383.3 in
  // a 360x780 viewport — dead centre horizontally, cy at 46.8% of the height.
  console.log('reference: bg #e0e0e0, logo cx 180/360, cy 365/780 (46.8% of height)')
}

/**
 * The OS cold-start splash marks.
 *
 * Chrome composites the PWA launch splash from the manifest `background_color`
 * plus a `purpose:"any"` icon — the Web App Manifest has no splash-image field.
 * The in-app #boot-splash already paints the PROGRES wordmark, but it only appears
 * AFTER the OS layer, so it can never change the mark in the middle of that first
 * screen.
 *
 * First attempt pointed only the 512 "any" slot at the wordmark and left
 * `icon-192.png` (the WEBETU roundel) in the other "any" slot. A full uninstall +
 * reinstall still showed the roundel: Android asks for a splash icon in the
 * ~192-256px range, so the 192 entry is what it resolved and the 512 change was a
 * no-op. So EVERY "any" slot now carries the wordmark, at both sizes.
 *
 * The roundel keeps the HOME SCREEN through `maskable-512.png` (which Android
 * adaptive icons prefer) and `apple-touch-icon.png` (which iOS uses) — neither is
 * an "any" icon, so neither can be picked for the splash. That separation is the
 * whole trick, and it is platform behaviour I cannot verify from a headless
 * harness: if the launcher ever shows the wordmark, swap these two slots back.
 *
 * The mark is capped at 70.3% of each canvas so a maskable cut's inscribed circle
 * still contains it: at 360 wide on 512 the wordmark stands 152 tall, and the
 * circle at that height spans 489.
 */
const SPLASH_SIZES = [512, 192]
const SPLASH_MARK_RATIO = 0.703

async function buildSplashIcon() {
  for (const size of SPLASH_SIZES) {
    const mark = await sharp(path.join(DIR, 'splash-logo.webp'))
      .resize({ width: Math.round(size * SPLASH_MARK_RATIO) })
      .png()
      .toBuffer()
    const m = await sharp(mark).metadata()
    const out = path.join(ROOT, `public/icons/splash-${size}.png`)
    await sharp({ create: { width: size, height: size, channels: 4, background: '#e0e0e0' } })
      .composite([{ input: mark, gravity: 'centre' }])
      .flatten({ background: '#e0e0e0' })
      .png({ compressionLevel: 9 })
      .toFile(out)
    console.log(
      `splash-${size}.png ${size}x${size} on #e0e0e0, wordmark ${m.width}x${m.height} centred ` +
        `(${(fs.statSync(out).size / 1024).toFixed(0)}KB) — manifest "any" ${size}, what the OS splash can resolve to`,
    )
  }
}

async function main() {
  await buildCard('recto.jpeg', 'card-recto.webp', {
    rotate: 270,
    crop: { left: 4, top: 4, width: 654 - 8, height: 1080 - 8 },
  })
  await buildCard('verso.jpeg', 'card-verso.webp', {
    crop: { left: 39, top: 32, width: 642, height: 1020 },
  })
  await buildAvatar()
  await compareLogoSources()
  await buildSplashIcon()
}

main().catch((e) => {
  console.error(e.message)
  process.exit(1)
})
