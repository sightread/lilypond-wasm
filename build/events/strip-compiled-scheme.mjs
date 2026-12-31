// Guile's compiled files are ELF images that also hold what only a debugger, `help' or the garbage
// collector reads: source locations, documentation, arguments, and maps of live stack slots.
const UNUSED_SECTION = /^\.(debug_|guile\.(docstrs|arities|frame-maps))/
const ELF_MAGIC = 0x464c457f
const SHT_DYNAMIC = 6
// Constants from Guile's libguile/loader.c.
const DT_GUILE_FRAME_MAPS = 0x37146004
const DT_HIGUILE = 0x37146fff

/** A copy of a 32-bit .go file with those sections empty and their bytes zero. Everything stays at
 *  its offset, so no reference changes. */
export function stripCompiledScheme(bytes) {
  const stripped = new Uint8Array(bytes)
  const view = new DataView(stripped.buffer)
  if (view.getUint32(0, true) !== ELF_MAGIC || stripped[4] !== 1)
    throw new Error('not a 32-bit compiled Scheme file')
  const table = view.getUint32(32, true)
  const entrySize = view.getUint16(46, true)
  const section = (index) => {
    const at = table + index * entrySize
    const [name, type, , , offset, size] = Array.from({ length: 6 }, (_, field) =>
      view.getUint32(at + 4 * field, true),
    )
    return { at, name, type, offset, size }
  }
  const names = section(view.getUint16(50, true)).offset
  for (let index = 0; index < view.getUint16(48, true); index++) {
    const { at, name, type, offset, size } = section(index)
    const label = new TextDecoder().decode(
      stripped.subarray(names + name, stripped.indexOf(0, names + name)),
    )
    if (type === SHT_DYNAMIC) {
      // The loader ignores a tag it does not know, and then has no frame maps to consult.
      for (let entry = offset; entry < offset + size; entry += 8)
        if (view.getUint32(entry, true) === DT_GUILE_FRAME_MAPS)
          view.setUint32(entry, DT_HIGUILE, true)
    } else if (UNUSED_SECTION.test(label)) {
      stripped.fill(0, offset, offset + size)
      view.setUint32(at + 20, 0, true)
    }
  }
  return stripped
}
