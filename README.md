# @sightread/lilypond-wasm

Run LilyPond 2.26 anywhere you can run WASM. Everything ships inside the npm package, so it needs no
LilyPond installation. There are two engines, and `compile` picks one from the options:

- `compile(source)` reads the music out of a score as an event document (notes, voices, ties, slurs,
  dynamics and so on), which
  [`@sightread/lilypond-eventdocument`](https://github.com/sightread/lilypond-eventdocument) decodes.
  A short score takes milliseconds.
- `compile(source, { format: 'pdf' })` engraves it, as SVG, PDF, PNG, PS, EPS or MIDI. This is all of
  LilyPond, so it is slower and a bigger download.

## Install

```sh
npm install @sightread/lilypond-wasm
```

## Compile with a server runtime (node, deno, bun, etc)

```js
import { compile } from '@sightread/lilypond-wasm'

const source = '\\version "2.26.0" { c4 d e f }'
const music = await compile(source)
const events = music.files['score.events.json'] // Uint8Array

const engraved = await compile(source, { format: 'pdf' })
const pdf = engraved.files['score.pdf'] // Uint8Array
```

`compile(source, options)` creates a compiler, returns its named output files and logs,
then releases its resources. Options include `format`, `filename`, `resolution`, virtual `files`,
include paths, cancellation, and log streaming. Failed LilyPond runs throw
`LilyPondCompileError` with `exitCode` and `logs`.

## Compile in a browser

If using Vite, then the above should just work as long as you deploy all the assets Vite emits.
I haven't tested other bundlers.

If foregoing a bundler, serve the package's `src/` and `dist/` directories together, preserving their
relative layout. Import `src/index.mjs` by URL, and it should be able to find
its other required files via relative imports.

Only the engine you use is downloaded. The one for `compile(source)` is 27 MB on disk and 5 MB with
Brotli at its highest quality, so serve it compressed. To download it early and show progress, call
`preload` on a reusable compiler. The engraving engine is about 20 MB and has no preload.

```js
import { createReusableCompiler } from '@sightread/lilypond-wasm'

const compiler = createReusableCompiler()
await compiler.preload({
  onProgress: ({ loadedBytes, totalBytes }) => console.log(`${loadedBytes} / ${totalBytes}`),
})
```

## Batch compilation

If compiling a batch, then you can reduce some of the cost by making a reusable compiler.
Call `dispose()` to free up the resources when done.

```js
import { createReusableCompiler } from '@sightread/lilypond-wasm'

const compiler = createReusableCompiler()
try {
  const first = await compiler.compile('{ c4 }')
  const second = await compiler.compile('{ d4 }')
} finally {
  compiler.dispose()
}
```

## Acknowledgements

Fonts and libraries credited in [`licenses/THIRD-PARTY-NOTICES.txt`](licenses/THIRD-PARTY-NOTICES.txt).
