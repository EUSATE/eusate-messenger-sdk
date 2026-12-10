import { vi } from 'vitest'
import EusateMessenger from '../src/MessengerUI'
import { ENVIRONMENT_URLS, POST_MESSAGE_TYPES } from '../src/utils'

export const PROD_URL = ENVIRONMENT_URLS.production
export const PROD_ORIGIN = new URL(PROD_URL).origin
export const DEV_URL = ENVIRONMENT_URLS.development
export const DEV_ORIGIN = new URL(DEV_URL).origin

type MessengerStatics = { instance: EusateMessenger | null }

/** Read the private singleton slot. */
export const currentInstance = (): EusateMessenger | null =>
  (EusateMessenger as unknown as MessengerStatics).instance

// DOMContentLoaded listeners registered by the SDK while <body> is missing.
// Track them so a test that never fires DOMContentLoaded cannot leak one
// into later tests.
const domReadyListeners: EventListenerOrEventListenerObject[] = []

/** Simulate a script running in <head> before <body> exists. */
export const removeBody = (): void => {
  const original = document.addEventListener.bind(document)
  vi.spyOn(document, 'addEventListener').mockImplementation(
    (
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | AddEventListenerOptions,
    ) => {
      if (type === 'DOMContentLoaded') domReadyListeners.push(listener)
      original(type, listener, options)
    },
  )
  document.documentElement.removeChild(document.body)
}

/** Simulate the parser reaching <body> and firing DOMContentLoaded. */
export const restoreBodyAndFireDomReady = (): void => {
  document.documentElement.appendChild(document.createElement('body'))
  document.dispatchEvent(new Event('DOMContentLoaded'))
}

/**
 * Tear down whatever a test left behind: destroy a live instance (which
 * removes its window listener), force the singleton slot empty, clear the
 * DOM and put real timers back.
 */
export const resetMessenger = (): void => {
  const instance = currentInstance()
  if (instance) {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    instance.destroy()
    warn.mockRestore()
  }
  ;(EusateMessenger as unknown as MessengerStatics).instance = null

  for (const listener of domReadyListeners.splice(0)) {
    document.removeEventListener('DOMContentLoaded', listener)
  }

  if (!document.body) {
    document.documentElement.appendChild(document.createElement('body'))
  }
  document.head.innerHTML = ''
  document.body.innerHTML = ''
  if (vi.isFakeTimers()) {
    vi.clearAllTimers()
    vi.useRealTimers()
  }
}

export const getContainer = () =>
  document.getElementById('eusate-chat-widget-container')

// Look elements up by tag name and id, so a test fails loudly if an id is
// ever shared between elements again.
const byTagAndId = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  id: string,
) =>
  (Array.from(document.getElementsByTagName(tag)).find((el) => el.id === id) ??
    null) as HTMLElementTagNameMap[K] | null

export const getChatIframe = () => byTagAndId('iframe', 'eusate-chat-widget')

export const getStyleTag = () =>
  byTagAndId('style', 'eusate-chat-widget-styles')

export const getFabIframe = () => byTagAndId('iframe', 'eusate-chat-widget-fab')

export const getFab = () =>
  getFabIframe()?.contentDocument?.getElementById(
    'eusate-messenger-fab-btn',
  ) as HTMLButtonElement | null

/** Simulate a postMessage from the chat app (or anyone else). */
export const postFromChat = (data: unknown, origin: string = PROD_ORIGIN) => {
  window.dispatchEvent(new MessageEvent('message', { origin, data }))
}

export const sendReady = (origin: string = PROD_ORIGIN) =>
  postFromChat({ type: POST_MESSAGE_TYPES.READY }, origin)

export const sendAppearance = (data: unknown, origin: string = PROD_ORIGIN) =>
  postFromChat({ type: POST_MESSAGE_TYPES.APPEARANCE, data }, origin)

/** Spy on postMessage of the chat iframe's window (exists once attached). */
export const spyChatPostMessage = () => {
  const win = getChatIframe()?.contentWindow
  if (!win) throw new Error('chat iframe has no contentWindow')
  return vi.spyOn(win, 'postMessage').mockImplementation(() => {})
}

/** jsdom normalises hex colours to rgb(); convert for comparisons. */
export const hexToRgb = (hex: string): string => {
  const n = parseInt(hex.slice(1), 16)
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`
}

/** Create a messenger and drive it to the READY state. */
export const createReadyMessenger = (
  config: Parameters<typeof EusateMessenger.getInstance>[0] = {
    apiKey: 'test-key',
  },
) => {
  const messenger = EusateMessenger.getInstance(config)
  sendReady()
  return messenger
}
