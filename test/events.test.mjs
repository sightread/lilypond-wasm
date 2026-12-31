import assert from 'node:assert/strict'
import { afterAll, test } from 'bun:test'
import { createReusableCompiler, LilyPondCompileError } from '../src/index.mjs'

const compiler = createReusableCompiler()
afterAll(() => compiler.dispose())

async function pitches(source, options) {
  const { files } = await compiler.compile(`\\version "2.26.0"\n${source}`, options)
  const { scores } = JSON.parse(new TextDecoder().decode(files['score.events.json']))
  return scores.map(({ events }) =>
    events.filter(({ k }) => k === 'note').map(({ pitch }) => pitch),
  )
}

test('each compile starts from the same state', async () => {
  const first = await pitches("{ c'4 d' }")
  assert.equal(first[0].length, 2)
  await pitches('\\language "english"\n#(define c 1)\n{ cs\'4 }')
  assert.deepEqual(await pitches("{ c'4 d' }"), first)
})

test('includes come from the caller and from LilyPond', async () => {
  const [notes] = await pitches('\\include "english.ly"\n\\include "part.ly"\n{ \\part }', {
    files: { 'parts/part.ly': "part = { cs'4 }" },
    includePaths: ['parts'],
  })
  assert.deepEqual(notes, [[0, 0, '1/2']])
})

test('a Guile module that is not part of the engine is loaded when a score uses it', async () => {
  const [notes] = await pitches(
    "#(use-modules (srfi srfi-19))\n#(define epoch (time-second (make-time time-utc 0 0)))\n{ c'4 }",
  )
  assert.equal(notes.length, 1)
})

test('an invalid score fails with its diagnostics', async () => {
  await assert.rejects(
    pitches('{ \\notARealCommand }'),
    (error) => error instanceof LilyPondCompileError && /error:/.test(error.logs.join('\n')),
  )
})

// The full engine crashes on this one: its collector frees music that the parser still uses.
test('an 800-bar score converts', async () => {
  const [notes] = await pitches(`\\new PianoStaff <<
      \\new Staff \\relative c'' { \\repeat unfold 400 { c8 d e f g a b c <c e g>4 <d f a> <e g b> r } }
      \\new Staff { ${"c4 g c' g ".repeat(800)} } >>`)
  assert.equal(notes.length, 400 * 17 + 800 * 4)
}, 60_000)
