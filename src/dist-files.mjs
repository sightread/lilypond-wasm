/** The files in dist/: [sha256, size in bytes]. */
export const DIST_FILES = {
  // The full engine.
  'lilypond.mjs': ['3fe115d72d1a3b3e345c457e46356646ef131f9adbfeec1d007da05294ec5388', 189241],
  'lilypond.wasm': ['38e50806b402c04b18694a9306e5c1f8392eadd02bef89d395114e49372a75f3', 14881607],
  'runtime.data.bin': [
    '2c823124d890f51b3bff3a617d609aa31c71ce26341cc18558fd10c91dd81117',
    15914502,
  ],
  // The events engine.
  'lilypond-events-modules.bin': [
    '912477ae957410808b1c0a3bdda55492afb90105e638b1a344b382dd75ffb74e',
    4687872,
  ],
  'lilypond-events.mjs': [
    'dc6d5005fad8ac5126710cf82fb4c6d5c7a7c9f4f0383cdad6dc621d3d7816ec',
    190553,
  ],
  'lilypond-events.wasm': [
    '2ebd8d18606d4e3e33bd41472eb241d5a9cd46600de7fa7961a7c996e18a1915',
    27189591,
  ],
}

/** The sha256 of the event-document.ily that is built into the events engine. */
export const LISTENER_SHA256 = '9b0a97ee85a6b653a4d7bfbecd9a725a83b1ee701d7aacacd174e50200a58d31'
