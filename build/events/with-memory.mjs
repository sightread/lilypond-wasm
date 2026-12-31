const SECTION = { custom: 0, import: 2, global: 6, export: 7, code: 10, data: 11, dataCount: 12 }
const FUNCTION = 0
const I32_CONST = 0x41
const END = 0x0b
/** A run of at least this many zero bytes ends a data segment; memory starts out zero. */
const GAP_BYTES = 256
/** Browsers refuse a module with more data segments. */
const MAX_SEGMENTS = 100_000

function unsigned(value) {
  const bytes = []
  do {
    bytes.push((value & 127) | (value > 127 ? 128 : 0))
    value >>>= 7
  } while (value)
  return bytes
}

function signed(value) {
  const bytes = []
  for (;;) {
    const byte = value & 127
    value >>= 7
    if ((value === 0 && !(byte & 64)) || (value === -1 && byte & 64)) return [...bytes, byte]
    bytes.push(byte | 128)
  }
}

class Reader {
  constructor(bytes) {
    this.bytes = bytes
    this.at = 0
  }
  byte() {
    return this.bytes[this.at++]
  }
  unsigned() {
    let result = 0
    for (let shift = 0; ; shift += 7) {
      const byte = this.byte()
      result |= (byte & 127) << shift
      if (!(byte & 128)) return result >>> 0
    }
  }
  take(length) {
    return this.bytes.subarray(this.at, (this.at += length))
  }
  /** The bytes that `read` consumes. */
  consumedBy(read) {
    const from = this.at
    read()
    return this.bytes.subarray(from, this.at)
  }
}

function nonzeroRanges(memory) {
  const words = new Uint32Array(memory.buffer, memory.byteOffset, memory.byteLength >> 2)
  const gap = GAP_BYTES / 4
  const ranges = []
  for (let start = 0; start < words.length; start++) {
    if (!words[start]) continue
    let end = start + 1
    for (let i = end; i < words.length && i - end < gap; i++) if (words[i]) end = i + 1
    ranges.push([start * 4, end * 4])
    start = end
  }
  return ranges
}

/**
 * An Emscripten module that starts where another instance of `wasm` left off: with its `memory` and
 * `stackPointer`, and without running constructors, which that instance has already run. Names and
 * other custom sections are dropped, and `customSections` added.
 */
export function withMemory(wasm, { memory, stackPointer, customSections }) {
  const reader = new Reader(wasm)
  const header = reader.take(8)
  const sections = []
  while (reader.at < wasm.length)
    sections.push([reader.byte(), new Reader(reader.take(reader.unsigned()))])
  const section = (id) => sections.find(([other]) => other === id)[1]
  const concat = (parts) =>
    Buffer.concat(parts.map((part) => (part instanceof Uint8Array ? part : Buffer.from(part))))

  const imports = section(SECTION.import)
  let importedFunctions = 0
  for (let n = imports.unsigned(); n > 0; n--) {
    imports.take(imports.unsigned())
    imports.take(imports.unsigned())
    if (imports.byte() === FUNCTION) importedFunctions++
    else throw new Error('only functions are expected to be imported')
    imports.unsigned()
  }
  const functions = new Map()
  const exports = section(SECTION.export)
  for (let n = exports.unsigned(); n > 0; n--) {
    const name = new TextDecoder().decode(exports.take(exports.unsigned()))
    const kind = exports.byte()
    const index = exports.unsigned()
    if (kind === FUNCTION) functions.set(name, index - importedFunctions)
  }

  const code = section(SECTION.code)
  const bodies = Array.from({ length: code.unsigned() }, () => code.take(code.unsigned()))
  bodies[functions.get('__wasm_call_ctors')] = Uint8Array.of(0, END)
  // The body is `global.get <the stack pointer>`.
  const [locals, globalGet, stackGlobal, end] =
    bodies[functions.get('emscripten_stack_get_current')]
  if (locals !== 0 || globalGet !== 0x23 || end !== END)
    throw new Error('cannot tell which global is the stack pointer')

  const globals = section(SECTION.global)
  const globalCount = globals.unsigned()
  const newGlobals = [unsigned(globalCount)]
  for (let index = 0; index < globalCount; index++) {
    newGlobals.push(globals.take(2))
    const initial = globals.consumedBy(() => {
      if (![I32_CONST, 0x42].includes(globals.byte())) throw new Error('unexpected global')
      globals.unsigned()
      if (globals.byte() !== END) throw new Error('unexpected global')
    })
    newGlobals.push(index === stackGlobal ? [I32_CONST, ...signed(stackPointer), END] : initial)
  }

  const ranges = nonzeroRanges(memory)
  if (ranges.length > MAX_SEGMENTS) throw new Error(`${ranges.length} data segments are too many`)
  const replacements = new Map([
    [SECTION.global, concat(newGlobals)],
    [
      SECTION.code,
      concat([unsigned(bodies.length), ...bodies.flatMap((body) => [unsigned(body.length), body])]),
    ],
    [SECTION.dataCount, unsigned(ranges.length)],
    [
      SECTION.data,
      concat([
        unsigned(ranges.length),
        ...ranges.flatMap(([from, to]) => [
          [0, I32_CONST, ...signed(from), END, ...unsigned(to - from)],
          memory.subarray(from, to),
        ]),
      ]),
    ],
  ])
  const custom = Object.entries(customSections).map(([name, bytes]) => [
    SECTION.custom,
    concat([unsigned(name.length), Buffer.from(name), bytes]),
  ])
  return concat([
    header,
    ...[
      ...sections
        .filter(([id]) => id !== SECTION.custom)
        .map(([id, { bytes }]) => [id, replacements.get(id) ?? bytes]),
      ...custom,
    ].flatMap(([id, bytes]) => [[id, ...unsigned(bytes.length)], bytes]),
  ])
}
