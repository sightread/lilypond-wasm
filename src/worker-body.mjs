/**
 * The message handling both worker entry points share. `post` is the environment's
 * postMessage; only the plumbing around it differs between a browser Worker and a
 * node:worker_threads one.
 */
import { compileEvents, loadEvents } from './events.mjs'
import { compile, loadRuntime, loadWasm } from './runtime.mjs'

// Each engine is loaded once per worker lifetime and reused across every message it receives. A
// failed download is retried by the next message instead of failing every one after it.
let eventsEngine
function loadEventsEngine(post) {
  if (eventsEngine) return eventsEngine
  eventsEngine = loadEvents({
    onProgress: (loadedBytes, totalBytes) => post({ type: 'progress', loadedBytes, totalBytes }),
  })
  eventsEngine.catch(() => {
    eventsEngine = undefined
  })
  return eventsEngine
}

let fullEngine
function loadFullEngine() {
  if (fullEngine) return fullEngine
  fullEngine = Promise.all([loadRuntime(), loadWasm()])
  fullEngine.catch(() => {
    fullEngine = undefined
  })
  return fullEngine
}

/** What compiles to `format`, once its engine is loaded. */
async function loadCompile(format, post) {
  if (format === undefined) {
    const engine = await loadEventsEngine(post)
    return (source, options) => compileEvents(source, { ...options, engine })
  }
  const [assets, wasmModule] = await loadFullEngine()
  return (source, options) => compile(source, { ...options, assets, wasmModule })
}

export async function handleMessage(data, post) {
  try {
    const compileSource = await loadCompile(data.format, post)
    if (data.type === 'preload') {
      post({ type: 'ready' })
      return
    }
    const { source, ...options } = data
    const result = await compileSource(source, {
      ...options,
      onLog: (text) => post({ type: 'log', text }),
    })
    post(
      { type: 'result', ...result },
      Object.values(result.files).map((bytes) => bytes.buffer),
    )
  } catch (error) {
    // WebKit's stack holds only frames, so name the error first ("RangeError: Maximum call...").
    const head = String(error)
    const stack = error?.stack ? String(error.stack) : ''
    post({ type: 'error', message: stack.startsWith(head) ? stack : `${head}\n${stack}`.trim() })
  }
}
