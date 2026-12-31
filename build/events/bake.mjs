#!/usr/bin/env node
// Build-time only: turns the events engine that build.sh linked into dist/lilypond-events.*, an
// engine that starts with LilyPond already initialized.
//
//   node bake.mjs <linked engine dir> <LilyPond source dir> <event listener .ily>
//
// It boots the engine twice. The first boot compiles LilyPond's Scheme; the second loads the
// result, runs LilyPond's init files, the listener and translation-only.ily, and stops. Its memory
// then becomes the data of the module that ships, so nothing of that is repeated for a score.
import { copyFile, mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'
import { scrubBuildPaths } from '../scrub-build-paths.mjs'
import { stripCompiledScheme } from './strip-compiled-scheme.mjs'
import { withMemory } from './with-memory.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '../..')
const work = resolve(process.env.WASM_WORK_DIR || join(root, 'work'))
const prefix = join(work, 'prefix')
const dist = process.env.WASM_DIST_DIR || join(root, 'dist')
const [linked, lilypond, listener] = process.argv.slice(2)
if (!listener) throw new Error('Usage: node bake.mjs <engine dir> <LilyPond source> <listener>')

async function tree(from, to) {
  const files = []
  for (const name of (await readdir(from)).sort()) {
    const source = join(from, name)
    if ((await stat(source)).isDirectory()) files.push(...(await tree(source, `${to}/${name}`)))
    else files.push([`${to}/${name}`, await readFile(source)])
  }
  return files
}

const DWARF = '/guile/share/3.0/system/vm/dwarf.scm'
const lilypondFiles = [
  ...(await tree(join(lilypond, 'ly'), '/lilypond/ly')),
  ...(await tree(join(lilypond, 'scm'), '/lilypond/scm/lily')),
]
const guileFiles = [
  ...(await tree(join(prefix, 'share/guile/3.0'), '/guile/share/3.0')),
  ...(await tree(join(prefix, 'lib/guile/3.0/ccache'), '/guile/ccache')),
]
const settings = [
  ['/settings/event-document.ily', await readFile(listener)],
  ['/settings/translation-only.ily', await readFile(join(here, 'translation-only.ily'))],
  // Included before every input file, so that one without \version is read as current.
  ['/settings/version.ily', Buffer.from('\\version "2.26.0"\n')],
]

const createLilyPond = (await import(pathToFileURL(join(linked, 'lilypond.mjs')).href)).default
const wasm = await readFile(join(linked, 'lilypond.wasm'))
const wasmModule = await WebAssembly.compile(wasm)

/** Initialize LilyPond with `files` and return its module once it has halted for the snapshot. */
async function boot(files, { autoCompile }) {
  const logs = []
  const halted = Symbol('halted')
  const opened = new Set()
  const lily = await createLilyPond({
    instantiateWasm: (imports, receive) => {
      WebAssembly.instantiate(wasmModule, imports).then(receive)
      return {}
    },
    print: (text) => logs.push(text),
    printErr: (text) => logs.push(text),
    onSnapshot: () => {
      throw halted
    },
    preRun: [
      (m) => {
        for (const path of ['/output', '/tmp', '/lilypond/lib', '/init-bytecode'])
          m.FS.mkdirTree(path)
        for (const [path, bytes] of files) {
          m.FS.mkdirTree(dirname(path))
          m.FS.writeFile(path, bytes)
          const { node } = m.FS.lookupPath(path)
          node.stream_ops = { ...node.stream_ops, open: () => opened.add(path) }
        }
        Object.assign(m.ENV, {
          LILYPOND_DATADIR: '/lilypond',
          LILYPOND_LIBDIR: '/lilypond/lib',
          GUILE_LOAD_PATH: '/guile/share/3.0',
          GUILE_LOAD_COMPILED_PATH: '/guile/ccache',
          GUILE_AUTO_COMPILE: autoCompile ? '1' : '0',
          // collect-once.c collects, once, for the snapshot.
          GC_DONT_GC: '1',
          HOME: '/tmp',
          TMPDIR: '/tmp',
          LANG: 'C.UTF-8',
        })
        m.FS.chdir('/output')
      },
    ],
  })
  try {
    lily.callMain([
      '-dsnapshot',
      '-dno-point-and-click',
      '-dbackend=svg',
      '-dinit-bytecode=/init-bytecode',
      '-dinit-settings=/settings/event-document.ily',
      '-dinit-settings=/settings/translation-only.ily',
      '-dinclude-settings=/settings/version.ily',
      '-o',
      '/output/score',
      'score.ly',
    ])
  } catch (error) {
    if (error !== halted)
      throw new Error(`LilyPond did not start:\n${logs.join('\n')}`, { cause: error })
    return { lily, opened }
  } finally {
    process.exitCode = 0
  }
  throw new Error(`LilyPond did not halt for the snapshot:\n${logs.join('\n')}`)
}

function filesUnder(FS, dir) {
  return FS.readdir(dir)
    .filter((name) => name !== '.' && name !== '..')
    .flatMap((name) => {
      const path = `${dir}/${name}`
      return FS.isDir(FS.stat(path).mode) ? filesUnder(FS, path) : [[path, FS.readFile(path)]]
    })
}

/** One buffer of files, as runtime.mjs unpacks it. */
function pack(files) {
  let offset = 0
  const entries = files.map(([path, bytes]) => [
    path,
    offset,
    (offset += bytes.length) && bytes.length,
  ])
  const manifest = Buffer.from(JSON.stringify({ version: 1, lilypond: '2.26.0', entries }))
  const length = Buffer.alloc(4)
  length.writeUInt32LE(manifest.length)
  return Buffer.concat([length, manifest, ...files.map(([, bytes]) => bytes)])
}

const first = await boot([...lilypondFiles, ...guileFiles, ...settings], { autoCompile: true })
const compiledLilyPond = filesUnder(first.lily.FS, '/lilypond/guile-bytecode').map(
  ([path, bytes]) => {
    const match = /\/scm\/lily\/([^/]+)\.scm\.go$/.exec(path)
    if (!match) throw new Error(`unexpected compiled file ${path}`)
    return [`/lilypond/lib/ccache/lily/${match[1]}.go`, bytes]
  },
)
const compiledInit = filesUnder(first.lily.FS, '/init-bytecode')

const files = [
  ...lilypondFiles,
  ...guileFiles.filter(([path]) => path !== '/guile/ccache/system/vm/dwarf.go' && path !== DWARF),
  [DWARF, await readFile(join(here, 'dwarf.scm'))],
  ...compiledLilyPond,
  ...compiledInit,
  ...settings,
].map(([path, bytes]) => [
  path,
  path.endsWith('.go') || path.startsWith('/init-bytecode/') ? stripCompiledScheme(bytes) : bytes,
])
const { lily, opened } = await boot(files, { autoCompile: false })
const memory = Buffer.from(lily.HEAPU8.subarray(0, lily._sbrk(0)))

// What a score can still \include: the language files and libraries such as articulate.ly.
const includable = files.filter(
  ([path]) => /^\/lilypond\/ly\/.*(?<!-init)\.ly$/.test(path) || path === '/settings/version.ily',
)
const engine = withMemory(wasm, {
  memory: scrubBuildPaths(memory, [work, root, homedir()]).bytes,
  stackPointer: lily.stackSave(),
  customSections: { files: pack(includable) },
})
// The modules that starting LilyPond did not load, for the rare score that asks for one: events.mjs
// fetches them then. Those of LilyPond's own that the first boot did not compile stay source.
const compiled = new Set(compiledLilyPond.map(([path]) => basename(path, '.go')))
const modules = files.filter(
  ([path]) =>
    (path.endsWith('.go') && !opened.has(path)) ||
    (/^\/lilypond\/scm\/lily\/.*\.scm$/.test(path) && !compiled.has(basename(path, '.scm'))),
)

await mkdir(dist, { recursive: true })
await copyFile(join(linked, 'lilypond.mjs'), join(dist, 'lilypond-events.mjs'))
await writeFile(join(dist, 'lilypond-events.wasm'), engine)
await writeFile(join(dist, 'lilypond-events-modules.bin'), gzipSync(pack(modules), { level: 9 }))
console.log(
  `Baked ${compiledLilyPond.length} LilyPond modules and ${compiledInit.length} init procedures: ` +
    `${engine.length} bytes, plus ${modules.length} modules on demand`,
)
