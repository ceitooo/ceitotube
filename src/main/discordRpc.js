// Discord Rich Presence ("Viendo CeitoTube") over Discord's local IPC socket.
// Dependency-free on purpose: it speaks the IPC protocol directly with `net`.
//
// Discord application: "CeitoTube" (https://discord.com/developers/applications).
// The art asset key is `logo` (Discord lowercases asset names on upload).
// The Application ID can be overridden with CEITOTUBE_DISCORD_CLIENT_ID.
import net from 'node:net'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

const CLIENT_ID = process.env.CEITOTUBE_DISCORD_CLIENT_ID || '1582906760316854382'
const DOWNLOAD_URL = 'https://discord.gg/ceitotweaks'
const RECONNECT_MS = 15_000
const OP = { HANDSHAKE: 0, FRAME: 1, CLOSE: 2, PING: 3, PONG: 4 }

const hasValidClientId = () => /^\d{17,20}$/.test(CLIENT_ID)

function candidatePipes() {
  if (process.platform === 'win32') {
    return Array.from({ length: 10 }, (_, i) => `\\\\?\\pipe\\discord-ipc-${i}`)
  }
  const base = process.env.XDG_RUNTIME_DIR || process.env.TMPDIR || process.env.TMP || process.env.TEMP || '/tmp'
  const dirs = [base, path.join(base, 'snap.discord'), path.join(base, 'app/com.discordapp.Discord'), path.join(base, 'app/com.discordapp.DiscordCanary')]
  return dirs.flatMap(dir => Array.from({ length: 10 }, (_, i) => path.join(dir, `discord-ipc-${i}`)))
}

function encode(op, data) {
  const body = Buffer.from(JSON.stringify(data))
  const header = Buffer.alloc(8)
  header.writeInt32LE(op, 0)
  header.writeInt32LE(body.length, 4)
  return Buffer.concat([header, body])
}

const clip = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '')

/**
 * @param {{ version: string }} options
 */
export function createDiscordRpc({ version }) {
  /** @type {import('node:net').Socket | null} */
  let socket = null
  let ready = false
  let connecting = false
  let reconnectTimer = null
  let buffer = Buffer.alloc(0)
  let disposed = false
  const startedAt = Math.floor(Date.now() / 1000)
  let state = { enabled: false, title: '', artist: '' }

  function buildActivity() {
    const label = `CeitoTube v${version} Beta`
    const watching = state.title.length >= 2
    return {
      type: 3, // Watching -> "Viendo CeitoTube"
      details: watching ? state.title : 'Navegando en CeitoTube',
      state: watching && state.artist.length >= 2 ? state.artist : `v${version} Beta`,
      timestamps: { start: startedAt },
      assets: { large_image: 'logo', large_text: label },
      buttons: [{ label: 'Descargar CeitoTube', url: DOWNLOAD_URL }]
    }
  }

  function send(op, data) {
    if (socket && !socket.destroyed) socket.write(encode(op, data))
  }

  function pushActivity() {
    if (!ready) return
    send(OP.FRAME, {
      cmd: 'SET_ACTIVITY',
      args: { pid: process.pid, activity: state.enabled ? buildActivity() : null },
      nonce: randomUUID()
    })
  }

  function scheduleReconnect() {
    if (disposed || !state.enabled || reconnectTimer) return
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null
      connect()
    }, RECONNECT_MS)
    reconnectTimer.unref?.()
  }

  function handleFrame(op, payload) {
    if (op === OP.PING) return send(OP.PONG, payload)
    if (op === OP.CLOSE) return socket?.destroy()
    if (op === OP.FRAME && payload?.evt === 'READY') {
      ready = true
      pushActivity()
    }
  }

  function onData(chunk) {
    buffer = Buffer.concat([buffer, chunk])
    while (buffer.length >= 8) {
      const op = buffer.readInt32LE(0)
      const length = buffer.readInt32LE(4)
      if (buffer.length < 8 + length) return
      const raw = buffer.subarray(8, 8 + length).toString('utf8')
      buffer = buffer.subarray(8 + length)
      try { handleFrame(op, JSON.parse(raw)) } catch { /* ignore malformed frames */ }
    }
  }

  function tryPipe(pipes, index) {
    if (index >= pipes.length || disposed || !state.enabled) {
      connecting = false
      scheduleReconnect()
      return
    }
    const candidate = net.createConnection(pipes[index])
    let opened = false
    candidate.once('connect', () => {
      opened = true
      connecting = false
      socket = candidate
      buffer = Buffer.alloc(0)
      candidate.on('data', onData)
      send(OP.HANDSHAKE, { v: 1, client_id: CLIENT_ID })
    })
    candidate.once('error', () => { if (!opened) tryPipe(pipes, index + 1) })
    candidate.once('close', () => {
      if (!opened) return
      if (socket === candidate) socket = null
      ready = false
      scheduleReconnect()
    })
  }

  function connect() {
    if (disposed || connecting || socket || !state.enabled) return
    if (!hasValidClientId()) return
    connecting = true
    tryPipe(candidatePipes(), 0)
  }

  function disconnect() {
    clearTimeout(reconnectTimer)
    reconnectTimer = null
    if (socket && ready) pushActivity()
    socket?.destroy()
    socket = null
    ready = false
  }

  return {
    /** @param {{ enabled?: boolean, title?: string|null, artist?: string|null }} payload */
    update(payload) {
      if (disposed) return
      state = {
        enabled: payload?.enabled === true,
        title: clip(payload?.title, 128),
        artist: clip(payload?.artist, 128)
      }
      if (!state.enabled) return disconnect()
      if (!hasValidClientId()) return
      if (ready) pushActivity()
      else connect()
    },
    dispose() {
      disposed = true
      state = { ...state, enabled: false }
      disconnect()
    }
  }
}
