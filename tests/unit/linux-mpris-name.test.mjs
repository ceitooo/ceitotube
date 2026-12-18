import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { patchLinuxMprisName } from '../../_scripts/linux/patchMprisName.mjs'

const chromiumMprisServiceName =
  'org.mpris.MediaPlayer2.chromium.instance%i'
const ceitotubeMprisServiceName =
  'org.mpris.MediaPlayer2.ceitotube.instanc%i'

const createContext = (appOutDir, electronPlatformName = 'linux') => ({
  appOutDir,
  electronPlatformName,
  packager: {
    executableName: 'ceitotube',
  },
})

test('uses an CeitoTube-specific MPRIS name in Linux packages', async (t) => {
  const appOutDir = await mkdtemp(join(tmpdir(), 'ceitotube-mpris-'))
  t.after(() => rm(appOutDir, { force: true, recursive: true }))

  const executablePath = join(appOutDir, 'ceitotube')
  const original = Buffer.from(`prefix${chromiumMprisServiceName}suffix`)
  await writeFile(executablePath, original)

  await patchLinuxMprisName(createContext(appOutDir))

  const patched = await readFile(executablePath)
  assert.equal(patched.length, original.length)
  assert.equal(patched.includes(chromiumMprisServiceName), false)
  assert.equal(patched.includes(ceitotubeMprisServiceName), true)
})

test('fails if Electron changes its MPRIS service name', async (t) => {
  const appOutDir = await mkdtemp(join(tmpdir(), 'ceitotube-mpris-'))
  t.after(() => rm(appOutDir, { force: true, recursive: true }))

  await writeFile(join(appOutDir, 'ceitotube'), 'no MPRIS service name')

  await assert.rejects(
    patchLinuxMprisName(createContext(appOutDir)),
    /Could not find Chromium's MPRIS service name/
  )
})
