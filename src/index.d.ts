import type { CompileOptions as InternalCompileOptions } from './runtime.mjs'

export type { LilyPondFormat } from './runtime.mjs'

/** Without a `format`, a compile writes the music itself as `score.events.json`, an event document
 *  that `@sightread/lilypond-eventdocument` decodes. A `format` uses the full engine, a separate and
 *  larger download. `resolution` and `includeSettings` only apply to that engine. */
export interface CompileOptions extends Omit<InternalCompileOptions, 'assets' | 'wasmModule'> {
  /** Aborting terminates the worker mid-compile, in every environment. The promise rejects
   *  with `signal.reason`, or an `AbortError` DOMException. */
  readonly signal?: AbortSignal
}

export interface CompileResult {
  readonly logs: readonly string[]
  readonly files: Readonly<Record<string, Uint8Array>>
}

/** Thrown when LilyPond itself failed. `logs` holds everything it wrote, `exitCode` its status. */
export class LilyPondCompileError extends Error {
  readonly exitCode: number
  readonly logs: readonly string[]
  constructor(exitCode: number, logs: readonly string[])
}

export interface DownloadProgress {
  readonly loadedBytes: number
  readonly totalBytes: number
}

export interface PreloadOptions {
  /** Aborting terminates the worker, as it does for `compile`. */
  readonly signal?: AbortSignal
  /** Called as the engine downloads. Not called when it is already loaded. */
  readonly onProgress?: (progress: DownloadProgress) => void
}

export interface ReusableCompiler {
  /** Compiles run one at a time, in call order. */
  compile(source: string, options?: CompileOptions): Promise<CompileResult>
  /** Resolves once the engine that compiles without a `format` is downloaded and compiled, so the
   *  next such `compile` starts straight away. Queued in call order with compiles; a compile also
   *  loads its engine on its own when nothing preloaded it. */
  preload(options?: PreloadOptions): Promise<void>
  /** Terminate the worker. A compile in flight rejects; later calls reject too. */
  dispose(): void
}

/** A compiler that keeps its worker and loaded engine across jobs. */
export function createReusableCompiler(): ReusableCompiler
/** Compile once, tearing the worker down afterward. Loads the engine on every call. */
export function compile(source: string, options?: CompileOptions): Promise<CompileResult>
