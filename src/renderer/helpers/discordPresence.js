import { ref } from 'vue'

/**
 * What the user is currently watching, for Discord Rich Presence.
 * @type {import('vue').Ref<{ title: string, artist: string } | null>}
 */
export const discordWatching = ref(null)

/** @param {{ title: string, artist: string } | null} info */
export function setDiscordWatching(info) {
  discordWatching.value = info ? { title: info.title ?? '', artist: info.artist ?? '' } : null
}
