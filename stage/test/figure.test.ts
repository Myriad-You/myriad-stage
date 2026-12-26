// A Charamove figure on the stage (src/bodies/figure*.ts): how the pose every character shares is put to its driver, which
// expressions a package offers, where it stands in its canvas, and what an import must hold (src/modelCheck.ts).
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { zipSync } from 'fflate'
import driver from '@myriad-you/figure-player/driver.json' with { type: 'json' }
import { FigureBody } from '../src/bodies/figure'
import { playbackIn } from '../src/bodies/figureFiles'
import { driverOf, faceDriver, figureExpressions, placeFigure, similarity, spread, through } from '../src/bodies/figureMap'
import { readManifest } from '../src/collab/protocol'
import { checkFigure, figureFilesOf, figureInZip, refused } from '../src/modelCheck'

const file = (name: string) => new Uint8Array(readFileSync(new URL(`fixtures/figure/${name}`, import.meta.url)))
const manifest = file('manifest.json'), atlas = file('atlas.png')
const rest = { angleX: 0, angleY: 0, angleZ: 0, eyeLOpen: 1, eyeROpen: 1, eyeBallX: 0, eyeBallY: 0, browLY: 0, browRY: 0, mouthOpen: 0, vowel: 0, smile: 0, bodyX: 0, bodyZ: 0, breath: 0 } as Parameters<typeof driverOf>[0]['params']
const all = figureExpressions(new Set(['eye-cry', 'mouth-maniac', 'accent-music-notes', 'speechless-sweat', 'eye-silly-white', 'lovestruck-heart', 'eye-dizzy']), { L: ['wave'], R: ['wave', 'chin'] })
const near = (a: number | undefined, b: number, of = '') => assert.ok(Math.abs((a ?? NaN) - b) < 1e-6, `${of} ${a} is not ${b}`)
const fails = (p: Promise<unknown>, text: string) => assert.rejects(p, (e: Error) => { assert.equal(e.message, text); return true })

test('the pose goes to the driver with left, right, up and down as the picture has them', () => {
  const d = driverOf({ params: { ...rest, angleX: 30, angleY: -15, angleZ: 30, eyeBallX: 0.5, eyeBallY: 1, eyeLOpen: 0, bodyZ: 10 }, expr: {} }, all.drivers)
  near(d.headYaw, 1); near(d.headPitch, -0.5); near(d.headRoll, 1); near(d.gazeX, 0.5); near(d.gazeY, -1); near(d.lidL, 0); near(d.lidR, 1); near(d.bodyLean, 1)
})

test('a vowel widens or rounds the mouth, never both', () => {
  const wide = driverOf({ params: { ...rest, vowel: 1 }, expr: {} }, all.drivers), round = driverOf({ params: { ...rest, vowel: -1 }, expr: {} }, all.drivers)
  assert.ok(wide.mouthWide! > 0 && wide.mouthRound === 0); assert.ok(round.mouthRound! > 0 && round.mouthWide === 0)
})

test('an expression is let go of whole, and a blink still shuts the eyes under one', () => {
  const before = driverOf({ params: rest, expr: {} }, all.drivers)
  const shown = driverOf({ params: rest, expr: { shy: 1, wave: 1, angry: 1 } }, all.drivers)
  assert.deepEqual(driverOf({ params: rest, expr: {} }, all.drivers), before)
  assert.ok(shown.accentBlush! > 0); near(shown.anger, 1); near(shown.handWaveR, 1); near(shown.handWaveL, 0)
  assert.ok(shown.lidL! < 1)
  near(driverOf({ params: { ...rest, eyeLOpen: 0, eyeROpen: 0 }, expr: { surprised: 1, shy: 1 } }, all.drivers).lidL, 0)
  // every key an expression sets is written by the pose itself, so it goes back with the expression
  for (const [id, driver] of all.drivers) for (const key of Object.keys(driver)) assert.ok(key in before, `${id}: ${key}`)
})

test('half an expression is half its face; a raised arm is up or down', () => {
  near(driverOf({ params: rest, expr: { angry: 0.5 } }, all.drivers).anger, 0.5)
  near(driverOf({ params: rest, expr: { wave: 0.5 } }, all.drivers).handWaveR, 1)
  near(driverOf({ params: rest, expr: { wave: 0.1 } }, all.drivers).handWaveR, 0)
})

test('every driver value the stage sets is one the player has, at rest within its range', () => {
  for (const [key, value] of Object.entries(driverOf({ params: rest, expr: {} }, all.drivers))) {
    const number = driver.numbers.find((n) => n.name === key)
    assert.ok(number, key); assert.ok(value! >= number.min && value! <= number.max, key)
  }
  for (const id of ['content', 'tender', 'shy', 'worried', 'surprised', 'puzzled', 'smug', 'teasing', 'pout', 'focused', 'dreamy', 'sleepy', 'excited', 'humming']) assert.ok(Object.keys(faceDriver(id)).length, id)
})

test('every expression at once lifts the body no further than 1: the player draws more than that as asked', () => {
  const lifts = [...all.drivers.values()].map((d) => d.bodyLift ?? 0)
  assert.ok(lifts.some((v) => v > 0))
  assert.ok(lifts.reduce((sum, v) => sum + Math.max(0, v), 0) <= 1 && lifts.reduce((sum, v) => sum + Math.min(0, v), 0) >= -1)
})

test('a package offers the expressions it has the drawings for', () => {
  const plain = figureExpressions(new Set(['face', 'mouth']), { L: [], R: [] }).list.map((e) => e.id)
  for (const id of ['shy', 'angry', 'sad', 'surprised', 'confused', 'proud']) assert.ok(plain.includes(id), id)
  for (const id of ['cry', 'laugh', 'dizzy', 'wave', 'chin']) { assert.ok(!plain.includes(id), id); assert.ok(all.drivers.has(id), id) }
  for (const e of all.list) assert.deepEqual(Object.keys(e.labels ?? {}).sort(), ['en', 'ja', 'zh', 'zh-Hant'], e.id)
})

test('a figure stands whole on the bottom edge, moved and scaled about it', () => {
  assert.deepEqual(placeFigure({ width: 300, height: 600 }, 400, 400, { x: 0, y: 0, s: 1 }), { x: 100, y: 0, w: 200, h: 400, scale: 400 / 600 })
  const p = placeFigure({ width: 300, height: 600 }, 400, 400, { x: 0.5, y: 0.5, s: 0.5 })
  near(p.x, 150 + 100); near(p.y + p.h, 400 - 100); near(p.h, 200)
})

test('the turn, scale and shift between two lists of points', () => {
  const turn = { a: 1.5 * Math.cos(0.3), b: 1.5 * Math.sin(0.3), c: 7, d: -4 }, from = [0, 0, 10, 0, 10, 20, -5, 3]
  const got = similarity(from, [0, 1, 2, 3].flatMap((i) => through(turn, from[2 * i], from[2 * i + 1])))!
  for (const k of ['a', 'b', 'c', 'd'] as const) near(got[k], turn[k], k)
  assert.equal(similarity([1, 1, 1, 1], [2, 2, 2, 2]), null)
})

test('some of a turning face\'s points tell where it went as well as all of them', () => {
  assert.deepEqual(spread(5), [0, 1, 2, 3, 4])
  // rows of points as a face has them, by sizes where every so-many-th point falls on two or three columns
  for (const [w, h] of [[54, 64], [52, 65], [78, 90], [12, 72], [53, 80]]) {
    const rest: number[] = [], to: number[] = [], turn = Math.PI / 9
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = i / (w - 1) * 2 - 1, y = j / (h - 1) * 2 - 1, z = Math.sqrt(1 - .8 * x * x * .6 - .6 * y * y * .6)
      rest.push(x / 2, y / 2); to.push((x * Math.cos(turn) + z * Math.sin(turn)) / 2, y / 2)
    }
    const some = spread(w * h), pick = (list: number[]) => some.flatMap((i) => [list[2 * i], list[2 * i + 1]])
    assert.ok(some.every((i) => i >= 0 && i < w * h) && new Set(some).size === some.length, `${w}x${h}: each once`)
    const all = similarity(rest, to)!, few = similarity(pick(rest), pick(to))!
    for (const [x, y] of [[0, 0], [0, -.6], [.5, 0]]) {
      const [ax, ay] = through(all, x, y), [bx, by] = through(few, x, y)
      assert.ok(Math.hypot(ax - bx, ay - by) < .01, `${w}x${h}: ${Math.hypot(ax - bx, ay - by)} of its width off`)
    }
  }
})
test('a figure is found in a folder or a zip: at the top, in figure/, or a folder further in', async () => {
  assert.deepEqual(figureFilesOf(['a/manifest.json', 'a/atlas.png', 'a/b/manifest.json', 'a/b/atlas.png']), { manifest: 'a/manifest.json', atlas: 'a/atlas.png' })
  assert.equal(figureFilesOf(['manifest.json', 'other/atlas.png']), null)
  const zip = (entries: Record<string, Uint8Array>) => new Blob([zipSync(entries)])
  for (const at of ['', 'figure/', 'Mira/figure/']) {
    const got = await figureInZip(zip({ [`${at}manifest.json`]: manifest, [`${at}atlas.png`]: atlas, 'README.md': new Uint8Array(3) }))
    assert.ok(got, at); await checkFigure(got)
    assert.deepEqual(new Uint8Array(await got.get('atlas.png')!.arrayBuffer()), atlas)
  }
  assert.equal(await figureInZip(zip({ 'model.json': new Uint8Array(2), 'manifest.json': manifest, 'atlas.png': atlas })), null, 'a LivLiv package stays one')
  assert.equal(await figureInZip(new Blob(['not a zip'])), null)
})

test('what is not a figure is refused in words', async () => {
  const pack = (m: Uint8Array | string, a: Uint8Array | string = atlas) => new Map([['manifest.json', new Blob([m as BlobPart])], ['atlas.png', new Blob([a as BlobPart])]])
  const json = JSON.parse(new TextDecoder().decode(manifest)), playback = playbackIn(json) as { version: number }
  await checkFigure(pack(JSON.stringify(playback)))
  await fails(checkFigure(new Map([['manifest.json', new Blob([manifest])]])), '形象包缺少文件：要有 manifest.json 和 atlas.png')
  for (const bad of ['{ not json', '{"name": "an app"}', '[]', JSON.stringify({ anime25dPlayback: { ...playback, layers: 3 } })]) await fails(checkFigure(pack(bad)), '形象包读不出来：请重新导出')
  await fails(checkFigure(pack(manifest, 'GIF89a')), '形象包读不出来：请重新导出')
  await fails(checkFigure(pack(JSON.stringify({ anime25dPlayback: { ...playback, version: 99 } }))), '这个模型需要更新版本的 Stage')
})

test('one that comes with a project or from a friend is refused in the same words as an import', async () => {
  const json = JSON.parse(new TextDecoder().decode(manifest)), said = async (m: unknown) => {
    try { await new FigureBody().load(new Map([['manifest.json', new Blob([JSON.stringify(m)])], ['atlas.png', new Blob([atlas])]])) } catch (e) { return refused(e, 'figure') }
  }
  assert.equal(await said({ ...json, anime25dPlayback: { ...(playbackIn(json) as object), version: 99 } }), '这个模型需要更新版本的 Stage')
  assert.equal(await said({ ...(playbackIn(json) as object), version: 99 }), '这个模型需要更新版本的 Stage')
  assert.equal(await said({ ...json, anime25dPlayback: { ...(playbackIn(json) as object), version: 1 } }), '形象包读不出来：请重新导出')
  assert.equal(await said({ name: 'an app' }), '形象包读不出来：请重新导出')
})

test('a figure can be shared in a co-stream', () => {
  const shared = { id: 'm1', name: 'Mira', format: 'figure', mirror: false, color: '#aabbcc', files: [{ path: 'manifest.json', size: 10, type: 'application/json' }] }
  assert.equal(readManifest(shared)?.format, 'figure')
  assert.equal(readManifest({ ...shared, format: 'other' }), null)
})
