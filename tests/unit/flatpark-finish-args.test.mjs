import assert from 'node:assert/strict'
import test from 'node:test'

import { syncFlatpakFinishArgs } from '../../_scripts/linux/syncFlatpakFinishArgs.mjs'

const officialManifest = `app-id: org.ceitotube.CeitoTube
finish-args:
  - --device=dri
  - --own-name=org.mpris.MediaPlayer2.ceitotube.*
  - --unset-env=ELECTRON_RUN_AS_NODE
modules: []
`

test('copies the official finish-args into the FlatPark manifest', () => {
  const flatparkManifest = `id: org.ceitotube.CeitoTube
finish-args:
  # Permission for the currently published package.
  - --own-name=org.mpris.MediaPlayer2.chromium.*
  - --own-name=org.mpris.MediaPlayer2.ceitotube
  # This comment must not leave stale permission documentation behind.
modules: []
`

  assert.equal(
    syncFlatpakFinishArgs(officialManifest, flatparkManifest),
    `id: org.ceitotube.CeitoTube
finish-args:
  - --device=dri
  - --own-name=org.mpris.MediaPlayer2.ceitotube.*
  - --unset-env=ELECTRON_RUN_AS_NODE
modules: []
`
  )
})

test('rejects unsupported official finish-args structures', () => {
  assert.throws(
    () => syncFlatpakFinishArgs(
      'finish-args:\n  socket: wayland\nmodules: []\n',
      officialManifest
    ),
    /unsupported finish-args entry/
  )
})
