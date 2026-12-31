# Building

Most of the time you don't need this — `bun run fetch-dist` downloads the pinned build. This is
for iterating on the wasm build, not using it.

There are two engines. The full engine is all of LilyPond, and writes SVG, PDF, PNG, PS, EPS and
MIDI. The events engine only converts scores and cannot draw.

You need Emscripten on `PATH`, plus meson, ninja, cmake, autoconf, pkg-config, python3, bison,
flex, guile 3.0.11 and lilypond 2.26.0. On a Mac:

```sh
brew install emscripten meson ninja cmake autoconf pkg-config bison flex guile lilypond
```

Then:

```sh
bun run fetch-sources     # downloads and hash-checks everything in build/sources.json
./build/build.sh          # the full engine: ~40 minutes on my M1 MBP; writes dist/
./build/build.sh events   # the events engine, from the libraries that the first command built
```

`build.sh <step>` runs one step — see the `case` at the bottom for the names. Everything
intermediate lands in `work/`, which is scratch: delete it to start over.

The last two steps (`data`, `notices`) copy LilyPond's data directory and regenerate
`licenses/`.

## The events engine

`compile(source)` uses an engine that only translates a score, into its event document.
`./build/build.sh events` builds it from the libraries `build.sh` already built, plus its
own patched copy of LilyPond, and writes `dist/lilypond-events.mjs`, `dist/lilypond-events.wasm` and
`dist/lilypond-events-modules.bin`. It reads the listener from
`../lilypond-eventdocument/event-document.ily`; set `EVENT_LISTENER` to use another. The listener is
part of the .wasm, so a change to it needs a new build and release. The build takes about 30 seconds
once the objects exist.

It gets its size and speed from four things:

- `build/events/bake.mjs` starts LilyPond at build time and stores the resulting memory in the
  .wasm. An instance begins with the score instead of loading 145 compiled Scheme modules and
  LilyPond's init files.
- It has no fonts and no drawing libraries (`no-fonts.cc`), and drops the engravers that only draw
  (`translation-only.ily`).
- It never collects garbage during a score (`collect-once.c`), so it does not spill pointers for the
  collector. Memory grows with the score instead: a generated two-staff score of 1,600 bars took
  about 690 MB in Node.
- It compiles the procedures that LilyPond's init files define, which LilyPond itself interprets.

The .wasm is 27 MB on disk because most of it is memory with many zeros and pointers. Serve it with
Brotli at its highest quality (5.0 MB); at a server's usual on-the-fly quality it is about 7 MB.

# Releasing

Attach the six files that `src/dist-files.mjs` lists to a GitHub release, then update `RELEASE` in
`build/fetch-dist.mjs`, and the hashes and sizes in `src/dist-files.mjs` to match. `LISTENER_SHA256` there is the hash of the `event-document.ily` that
was built in. Two builds of the same source differ, so attach the files that were hashed.
