import assert from 'node:assert/strict'
import test from 'node:test'

import { getPackageManagerUpdate } from '../../src/main/packageManagerUpdate.js'

const APP_PATH = '/opt/CeitoTube/resources/app.asar'

/**
 * @param {Record<string, string | ((args: string[]) => string)>} commands output by command name; missing commands fail
 * @param {Record<string, string>} [files]
 */
function system (commands, files = {}, overrides = {}) {
  return {
    platform: 'linux',
    env: { PATH: '/usr/bin' },
    home: '/home/user',
    run: async (file, args) => {
      const output = commands[file]
      if (output === undefined) throw new Error(`${file} failed`)
      return typeof output === 'function' ? output(args) : output
    },
    readTextFile: async filePath => {
      if (!(filePath in files)) throw new Error('ENOENT')
      return files[filePath]
    },
    listDirectory: async directory => {
      const names = Object.keys(files)
        .filter(filePath => filePath.startsWith(`${directory}/`))
        .map(filePath => filePath.slice(directory.length + 1))
      if (names.length === 0) throw new Error('ENOENT')
      return names
    },
    exists: async filePath => filePath in files,
    ...overrides,
  }
}

test('updates Flatpak installs with flatpak update', async () => {
  const update = await getPackageManagerUpdate('/app/main/resources/app.asar', system({}, {}, {
    env: { FLATPAK_ID: 'org.ceitotube.CeitoTube' },
  }))
  assert.deepEqual(update, { packageManager: 'Flatpak', command: 'flatpak update org.ceitotube.CeitoTube' })
})

test('refreshes Snap Store installs but not snaps installed from a file', async () => {
  const snap = '/snap/ceitotube/42/resources/app.asar'
  assert.deepEqual(
    await getPackageManagerUpdate(snap, system({}, {}, { env: { SNAP_NAME: 'ceitotube', SNAP_REVISION: '42' } })),
    { packageManager: 'Snap', command: 'sudo snap refresh ceitotube' }
  )
  assert.equal(
    await getPackageManagerUpdate(snap, system({}, {}, { env: { SNAP_NAME: 'ceitotube', SNAP_REVISION: 'x1' } })),
    null
  )
})

test('upgrades the Nix profile entry that contains CeitoTube', async () => {
  const storePath = '/nix/store/abc-ceitotube-0.37.2'
  const update = await getPackageManagerUpdate(`${storePath}/share/ceitotube/resources/app.asar`, system({}, {
    '/home/user/.nix-profile/manifest.json': JSON.stringify({
      version: 3,
      elements: {
        hello: { storePaths: ['/nix/store/def-hello'] },
        default: { storePaths: [storePath] },
      },
    }),
  }))
  assert.deepEqual(update, { packageManager: 'Nix', command: 'nix profile upgrade default' })
})

test('reads the Nix profile from the XDG state directory', async () => {
  const storePath = '/nix/store/abc-ceitotube-0.37.2'
  const update = await getPackageManagerUpdate(`${storePath}/share/ceitotube/resources/app.asar`, system({}, {
    '/home/user/.local/state/nix/profile/manifest.json': JSON.stringify({
      version: 3,
      elements: { ceitotube: { storePaths: [storePath] } },
    }),
  }))
  assert.deepEqual(update, { packageManager: 'Nix', command: 'nix profile upgrade ceitotube' })
})

test('keeps the website download for Nix installs outside the profile', async () => {
  const update = await getPackageManagerUpdate('/nix/store/abc-ceitotube-0.37.2/share/ceitotube/resources/app.asar', system({}))
  assert.equal(update, null)
})

test('upgrades the Homebrew cask on macOS', async () => {
  const appPath = '/Applications/CeitoTube.app/Contents/Resources/app.asar'
  assert.deepEqual(
    await getPackageManagerUpdate(appPath, system({}, { '/opt/homebrew/Caskroom/ceitotube': '' }, { platform: 'darwin' })),
    { packageManager: 'Homebrew', command: 'brew upgrade --cask ceitotube' }
  )
  assert.equal(await getPackageManagerUpdate(appPath, system({}, {}, { platform: 'darwin' })), null)
  assert.equal(await getPackageManagerUpdate(
    '/Users/user/Downloads/CeitoTube.app/Contents/Resources/app.asar',
    system({}, { '/opt/homebrew/Caskroom/ceitotube': '' }, { platform: 'darwin' })
  ), null)
})

test('upgrades the nightly Homebrew cask on macOS', async () => {
  const appPath = '/Applications/CeitoTube.app/Contents/Resources/app.asar'
  assert.deepEqual(
    await getPackageManagerUpdate(appPath, system({}, { '/usr/local/Caskroom/ceitotube@nightly': '' }, { platform: 'darwin' })),
    { packageManager: 'Homebrew', command: 'brew upgrade --cask ceitotube@nightly' }
  )
})

test('updates Scoop installs from a bucket', async () => {
  const appDirectory = 'C:\\Users\\user\\scoop\\apps\\ceitotube-nightly\\current'
  const appPath = `${appDirectory}\\resources\\app.asar`
  const windows = (files) => system({}, files, { platform: 'win32' })
  assert.deepEqual(
    await getPackageManagerUpdate(appPath, windows({ [`${appDirectory}\\install.json`]: '{"bucket":"ceitotube","architecture":"64bit"}' })),
    { packageManager: 'Scoop', command: 'scoop update ceitotube-nightly' }
  )
  assert.deepEqual(
    await getPackageManagerUpdate('D:\\scoop\\apps\\ceitotube\\0.37.3-beta\\resources\\app.asar', windows({
      'D:\\scoop\\apps\\ceitotube\\0.37.3-beta\\install.json': '{"bucket":"extras"}',
    })),
    { packageManager: 'Scoop', command: 'scoop update ceitotube' }
  )
  assert.equal(await getPackageManagerUpdate(appPath, windows({
    [`${appDirectory}\\install.json`]: '{"url":"C:\\\\ceitotube.json"}',
  })), null)
  assert.equal(await getPackageManagerUpdate(appPath, windows({})), null)
  assert.equal(await getPackageManagerUpdate('C:\\Program Files\\CeitoTube\\resources\\app.asar', windows({})), null)
})

test('upgrades APT installs from the CeitoTube repository', async () => {
  const update = await getPackageManagerUpdate(APP_PATH, system({
    'dpkg-query': `ceitotube: ${APP_PATH}\n`,
    'apt-cache': 'ceitotube:\n  Installed: 0.37.1\n  Version table:\n     0.37.2 500\n        500 https://apt.ceitotube.org stable/main amd64 Packages\n',
  }))
  assert.deepEqual(update, { packageManager: 'APT', command: 'sudo apt update && sudo apt install --only-upgrade ceitotube' })
})

test('keeps the website download for a manually installed .deb', async () => {
  const update = await getPackageManagerUpdate(APP_PATH, system({
    'dpkg-query': `ceitotube: ${APP_PATH}\n`,
    'apt-cache': 'ceitotube:\n  Installed: 0.37.1\n  Version table:\n *** 0.37.1 100\n        100 /var/lib/dpkg/status\n',
  }))
  assert.equal(update, null)
})

test('upgrades RPM installs with the tool whose repository provides CeitoTube', async () => {
  const commands = { rpm: 'ceitotube' }
  assert.deepEqual(
    await getPackageManagerUpdate(APP_PATH, system(commands, {
      '/etc/yum.repos.d/fedora.repo': '[fedora]\nbaseurl=https://example.org/fedora\n',
      '/etc/yum.repos.d/_copr:copr.fedorainfracloud.org:d3sox:ceitotube.repo':
        '[copr]\nbaseurl=https://download.copr.fedorainfracloud.org/results/d3sox/ceitotube/fedora-$releasever-$basearch/\n',
    })),
    { packageManager: 'DNF', command: 'sudo dnf upgrade ceitotube' }
  )
  assert.deepEqual(
    await getPackageManagerUpdate(APP_PATH, system(commands, {
      '/etc/zypp/repos.d/ceitotube.repo': '[ceitotube]\nbaseurl=https://rpm.ceitotube.org/opensuse/\n',
    })),
    { packageManager: 'Zypper', command: 'sudo zypper update ceitotube' }
  )
  assert.equal(await getPackageManagerUpdate(APP_PATH, system(commands, {
    '/etc/yum.repos.d/fedora.repo': '[fedora]\nbaseurl=https://example.org/fedora\n',
  })), null)
  assert.equal(await getPackageManagerUpdate(APP_PATH, system(commands, {
    '/etc/yum.repos.d/ceitotube.repo': '[ceitotube]\nbaseurl=https://rpm.ceitotube.org/\nenabled=0\n\n[other]\nbaseurl=https://example.org/\nenabled=1\n',
  })), null)
})

test('upgrades pacman installs from a repository and AUR installs with the AUR helper', async () => {
  assert.deepEqual(
    await getPackageManagerUpdate(APP_PATH, system({
      pacman: args => {
        if (args[0] === '-Qqm') throw new Error('not foreign')
        return 'ceitotube\n'
      }
    })),
    { packageManager: 'pacman', command: 'sudo pacman -Syu' }
  )

  const aur = { pacman: 'ceitotube-bin\n' }
  assert.deepEqual(
    await getPackageManagerUpdate(APP_PATH, system(aur, { '/usr/bin/yay': '' })),
    { packageManager: 'AUR', command: 'yay -Syu' }
  )
  assert.deepEqual(
    await getPackageManagerUpdate(APP_PATH, system(aur, { '/usr/bin/shelly': '' })),
    { packageManager: 'AUR', command: 'shelly upgrade all' }
  )
  assert.equal(await getPackageManagerUpdate(APP_PATH, system(aur)), null)
})

test('keeps the website download for unpackaged installs', async () => {
  assert.equal(await getPackageManagerUpdate('/home/user/CeitoTube/resources/app.asar', system({})), null)
  assert.equal(await getPackageManagerUpdate('C:\\CeitoTube\\resources\\app.asar', system({}, {}, { platform: 'win32' })), null)
})
