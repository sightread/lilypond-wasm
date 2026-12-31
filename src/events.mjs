/**
 * The events engine: a small LilyPond that translates a score but cannot draw it. It writes the
 * score's event document, or MIDI when the source asks for that instead. Its
 * .wasm holds the memory of an engine that has already started, so an instance begins with the
 * score. See build/events/bake.mjs.
 */
import { inputPath, loadEngine, loadRuntime, readDist, unpackFiles } from './runtime.mjs'

/** The engine to pass to every `compileEvents`, downloaded and compiled. */
export async function loadEvents({ onProgress } = {}) {
  const [createLilyPond, wasm] = await Promise.all([
    loadEngine('lilypond-events.mjs'),
    readDist('lilypond-events.wasm', onProgress),
  ])
  const wasmModule = await WebAssembly.compile(wasm)
  const [files] = WebAssembly.Module.customSections(wasmModule, 'files')
  return { createLilyPond, wasmModule, files: unpackFiles(files) }
}

let schemeModules
/** Guile's modules that starting LilyPond does not load. Few scores need one. */
function loadSchemeModules() {
  schemeModules ??= readDist('lilypond-events-modules.bin').then((bytes) => loadRuntime(bytes))
  schemeModules.catch(() => {
    schemeModules = undefined
  })
  return schemeModules
}

/** Convert one score. Like `compile` in runtime.mjs, this blocks the thread that calls it. */
export async function compileEvents(source, { onLog = () => {}, ...options } = {}) {
  if (typeof source !== 'string') throw new TypeError('LilyPond source must be a string')
  const result = await run(source, options)
  const complete = result.logs.some((line) => line.includes('no code for module'))
    ? await run(source, { ...options, extraFiles: await loadSchemeModules() })
    : result
  for (const line of complete.logs) onLog(line)
  return complete
}

async function run(
  source,
  { engine, files = {}, filename = 'score.ly', includePaths = [], extraFiles = [] },
) {
  const mainPath = inputPath(filename)
  const inputs = Object.entries(files).map(([name, bytes]) => [inputPath(name), bytes])
  const searchPaths = includePaths.map(inputPath)
  const { createLilyPond, wasmModule, files: engineFiles } = engine ?? (await loadEvents())
  const logs = []
  const mod = await createLilyPond({
    instantiateWasm: (imports, receive) => {
      WebAssembly.instantiate(wasmModule, imports).then(receive)
      return {}
    },
    print: (text) => logs.push(text),
    printErr: (text) => logs.push(text),
    preRun: [
      ({ FS }) => {
        for (const [path, bytes] of [
          ...engineFiles,
          ...extraFiles,
          ...inputs,
          [mainPath, source],
        ]) {
          FS.mkdirTree(path.slice(0, path.lastIndexOf('/')))
          FS.writeFile(path, bytes)
        }
        FS.mkdirTree('/output')
        // Where the saved engine was.
        FS.chdir('/output')
      },
    ],
  })
  // Emscripten's Node loader changes the host exit code even for library calls.
  const nodeProcess = typeof process !== 'undefined' && process.versions?.node ? process : undefined
  const previousExitCode = nodeProcess?.exitCode
  let exitCode
  try {
    for (const path of searchPaths) mod.ccall('lilypond_add_include_path', null, ['string'], [path])
    mod.ccall('lilypond_resume', null, ['string'], [mainPath])
  } catch (error) {
    if (error.name !== 'ExitStatus') throw error
    exitCode = error.status
  } finally {
    if (nodeProcess) nodeProcess.exitCode = previousExitCode
  }
  const output = {}
  for (const name of mod.FS.readdir('/output'))
    if (name !== '.' && name !== '..') output[name] = mod.FS.readFile(`/output/${name}`)
  return { exitCode, logs, files: output }
}
