import { afterEach, describe, expect, it, vi } from 'vitest'
import EusateMessenger from '../src/MessengerUI'
import {
  ERROR_MESSAGES,
  EusateEnvironment,
  POST_MESSAGE_TYPES,
  minifyCSS,
} from '../src/utils'
import {
  DEV_ORIGIN,
  DEV_URL,
  PROD_ORIGIN,
  PROD_URL,
  createReadyMessenger,
  currentInstance,
  getChatIframe,
  getContainer,
  getFab,
  getFabIframe,
  getStyleTag,
  postFromChat,
  removeBody,
  resetMessenger,
  restoreBodyAndFireDomReady,
  sendReady,
  spyChatPostMessage,
} from './helpers'

afterEach(() => {
  resetMessenger()
})

const loadChatIframe = () => getChatIframe()!.dispatchEvent(new Event('load'))

const postedTypes = (spy: ReturnType<typeof spyChatPostMessage>) =>
  spy.mock.calls.map(([msg]) => (msg as { type: string }).type)

describe('EusateMessenger.getInstance (singleton)', () => {
  it('throws NO_API_KEY when called with no config and no instance', () => {
    expect(() => EusateMessenger.getInstance()).toThrow(
      ERROR_MESSAGES.NO_API_KEY,
    )
  })

  it.each([
    ['empty', ''],
    ['whitespace', '   \t\n '],
    ['undefined', undefined],
    ['null', null],
    ['a number', 12345],
  ])('throws NO_API_KEY when apiKey is %s', (_label, apiKey) => {
    expect(() =>
      EusateMessenger.getInstance({ apiKey } as unknown as { apiKey: string }),
    ).toThrow(ERROR_MESSAGES.NO_API_KEY)
    expect(currentInstance()).toBeNull()
    expect(getContainer()).toBeNull()
  })

  it('creates one instance and returns it on later calls', () => {
    const a = EusateMessenger.getInstance({ apiKey: 'key' })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const b = EusateMessenger.getInstance()
    expect(b).toBe(a)
    expect(warn).not.toHaveBeenCalled()
  })

  it('warns ALREADY_INIT when called again with a config', () => {
    const a = EusateMessenger.getInstance({ apiKey: 'key' })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const b = EusateMessenger.getInstance({ apiKey: 'other-key' })
    expect(b).toBe(a)
    expect(warn).toHaveBeenCalledWith(ERROR_MESSAGES.ALREADY_INIT)
    expect(
      document.querySelectorAll('#eusate-chat-widget-container'),
    ).toHaveLength(1)
  })

  it('trims the apiKey before sending it', async () => {
    vi.useFakeTimers()
    EusateMessenger.getInstance({ apiKey: '  padded-key  ' })
    const post = spyChatPostMessage()
    loadChatIframe()
    await vi.advanceTimersByTimeAsync(1000)
    expect(post).toHaveBeenCalledWith(
      expect.objectContaining({ data: { apiKey: 'padded-key' } }),
      PROD_URL,
    )
  })
})

describe('DOM setup', () => {
  it('appends a container with both iframes to <body>', () => {
    EusateMessenger.getInstance({ apiKey: 'key' })
    const container = getContainer()!
    expect(container).toBeInstanceOf(HTMLDivElement)
    expect(container.parentElement).toBe(document.body)
    expect(container.getAttribute('data-eusate-widget')).toBe('true')
    expect(Array.from(container.children).map((c) => c.id)).toEqual([
      'eusate-chat-widget-fab',
      'eusate-chat-widget',
    ])
  })

  it('configures the fab iframe', () => {
    EusateMessenger.getInstance({ apiKey: 'key' })
    const fab = getFabIframe()!
    expect(fab.tagName).toBe('IFRAME')
    expect(fab.getAttribute('title')).toBe('Open chat support')
    expect(fab.getAttribute('aria-label')).toBe('Open chat support')
    expect(fab.getAttribute('src')).toBeNull()
  })

  it('configures the chat iframe (src, title, aria, sandbox, allow)', () => {
    EusateMessenger.getInstance({ apiKey: 'key' })
    const chat = getChatIframe()!
    expect(chat.getAttribute('src')).toBe(PROD_URL)
    expect(chat.getAttribute('title')).toBe('Eusate chat support')
    expect(chat.getAttribute('aria-hidden')).toBe('true')
    expect(chat.getAttribute('sandbox')).toBe(
      'allow-scripts allow-downloads allow-popups-to-escape-sandbox allow-forms allow-same-origin allow-popups allow-modals',
    )
    expect(chat.getAttribute('allow')).toBe(`microphone ${PROD_URL};`)
    expect(chat.classList.contains('isOpen')).toBe(false)
  })

  it('injects the minified widget stylesheet into <head>', () => {
    EusateMessenger.getInstance({ apiKey: 'key' })
    const styles = document.head.getElementsByTagName('style')
    expect(styles).toHaveLength(1)
    const css = styles[0].textContent!
    expect(css).toBe(minifyCSS(css))
    expect(css).not.toMatch(/\n/)
    expect(css).toContain('#eusate-chat-widget-container{position: fixed;')
    expect(css).toContain(
      '#eusate-chat-widget-container #eusate-chat-widget.isOpen{',
    )
    expect(css).toContain('max-width: calc(100dvw - 40px);')
    expect(css).toContain('@media only screen and (max-width: 640px){')
  })

  it('reuses an existing style tag instead of adding a second one', () => {
    const existing = document.createElement('style')
    existing.id = 'eusate-chat-widget-styles'
    existing.textContent = '.stale{color: red;}'
    document.head.appendChild(existing)

    EusateMessenger.getInstance({ apiKey: 'key' })
    const styles = document.head.getElementsByTagName('style')
    expect(styles).toHaveLength(1)
    expect(styles[0]).toBe(existing)
    expect(existing.textContent).toContain('#eusate-chat-widget-container{')
  })

  it('defaults to the production URL', () => {
    EusateMessenger.getInstance({ apiKey: 'key', environment: undefined })
    expect(getChatIframe()!.getAttribute('src')).toBe(PROD_URL)
  })

  it('uses the production URL for EusateEnvironment.PROD', () => {
    EusateMessenger.getInstance({
      apiKey: 'key',
      environment: EusateEnvironment.PROD,
    })
    expect(getChatIframe()!.getAttribute('src')).toBe(PROD_URL)
  })

  it('uses the development URL and origin for EusateEnvironment.DEV', () => {
    const onReady = vi.fn()
    const messenger = EusateMessenger.getInstance({
      apiKey: 'key',
      environment: EusateEnvironment.DEV,
      onReady,
    })
    const chat = getChatIframe()!
    expect(chat.getAttribute('src')).toBe(DEV_URL)
    expect(chat.getAttribute('allow')).toBe(`microphone ${DEV_URL};`)

    sendReady(PROD_ORIGIN)
    expect(onReady).not.toHaveBeenCalled()
    sendReady(DEV_ORIGIN)
    expect(onReady).toHaveBeenCalledTimes(1)
    expect(messenger.isInitialized()).toBe(true)
  })

  it('waits for DOMContentLoaded to append the container when there is no <body>', () => {
    removeBody()
    expect(document.body).toBeNull()

    EusateMessenger.getInstance({ apiKey: 'key' })
    expect(getContainer()).toBeNull()
    // The style tag goes into <head> straight away.
    expect(getStyleTag()).not.toBeNull()

    restoreBodyAndFireDomReady()

    expect(getContainer()!.parentElement).toBe(document.body)
  })
})

describe('chat iframe load', () => {
  it('posts EUSATE_INIT with the apiKey to the chat iframe after 1000ms', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'))
    EusateMessenger.getInstance({ apiKey: 'my-key' })
    const post = spyChatPostMessage()

    loadChatIframe()
    await vi.advanceTimersByTimeAsync(999)
    expect(post).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(1)
    expect(post).toHaveBeenCalledTimes(1)
    expect(post).toHaveBeenCalledWith(
      {
        type: POST_MESSAGE_TYPES.INIT,
        data: { apiKey: 'my-key' },
        timestamp: new Date('2026-01-01T00:00:01.000Z').getTime(),
      },
      PROD_URL,
    )
  })

  it('posts EUSATE_INIT to the dev URL in the dev environment', async () => {
    vi.useFakeTimers()
    EusateMessenger.getInstance({
      apiKey: 'my-key',
      environment: EusateEnvironment.DEV,
    })
    const post = spyChatPostMessage()
    loadChatIframe()
    await vi.advanceTimersByTimeAsync(1000)
    expect(post).toHaveBeenCalledWith(
      expect.objectContaining({ type: POST_MESSAGE_TYPES.INIT }),
      DEV_URL,
    )
  })

  // Regression: the timeout used to check the always-truthy `isInitialized`
  // method instead of the `chatInitialized` flag, so it never fired.
  it('reports INIT_TIMEOUT via onError if READY never arrives within 10s', async () => {
    vi.useFakeTimers()
    const onError = vi.fn()
    EusateMessenger.getInstance({ apiKey: 'key', onError })
    loadChatIframe()

    await vi.advanceTimersByTimeAsync(9_999)
    expect(onError).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(1)
    expect(onError).toHaveBeenCalledTimes(1)
    expect(onError.mock.calls[0][0]).toBeInstanceOf(Error)
    expect(onError.mock.calls[0][0].message).toBe(ERROR_MESSAGES.INIT_TIMEOUT)
    expect(getContainer()).toBeNull()
  })

  it('does not call onError after 10s when READY arrived (timeout cleared)', async () => {
    vi.useFakeTimers()
    const onError = vi.fn()
    EusateMessenger.getInstance({ apiKey: 'key', onError })
    spyChatPostMessage()
    loadChatIframe()
    await vi.advanceTimersByTimeAsync(1000)
    expect(vi.getTimerCount()).toBe(1) // the 10s init timeout

    sendReady()
    expect(vi.getTimerCount()).toBe(0)

    await vi.advanceTimersByTimeAsync(20_000)
    expect(onError).not.toHaveBeenCalled()
    expect(getContainer()).not.toBeNull()
  })

  it('reports IFRAME_LOAD via onError and tears down when the iframe errors', async () => {
    vi.useFakeTimers()
    const onError = vi.fn()
    EusateMessenger.getInstance({ apiKey: 'key', onError })
    spyChatPostMessage()
    loadChatIframe()
    await vi.advanceTimersByTimeAsync(1000)
    expect(vi.getTimerCount()).toBe(1)

    getChatIframe()!.dispatchEvent(new Event('error'))

    expect(onError).toHaveBeenCalledTimes(1)
    expect(onError.mock.calls[0][0].message).toBe(ERROR_MESSAGES.IFRAME_LOAD)
    expect(getContainer()).toBeNull()
    expect(getStyleTag()).toBeNull()
    expect(currentInstance()).toBeNull()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('tears down on iframe error even without an onError callback', () => {
    EusateMessenger.getInstance({ apiKey: 'key' })
    expect(() =>
      getChatIframe()!.dispatchEvent(new Event('error')),
    ).not.toThrow()
    expect(getContainer()).toBeNull()
  })
})

describe('message handling', () => {
  it.each([
    ['a different site', 'https://evil.example.com'],
    ['a look-alike host', 'https://chat.eusate.com.evil.com'],
    ['the wrong scheme', 'http://chat.eusate.com'],
    ['the dev origin (in prod)', DEV_ORIGIN],
    ['an empty origin', ''],
  ])('ignores messages from %s', (_label, origin) => {
    const onReady = vi.fn()
    const onError = vi.fn()
    const messenger = EusateMessenger.getInstance({
      apiKey: 'key',
      onReady,
      onError,
    })

    sendReady(origin)
    postFromChat({ type: POST_MESSAGE_TYPES.AUTH_ERROR }, origin)

    expect(onReady).not.toHaveBeenCalled()
    expect(onError).not.toHaveBeenCalled()
    expect(messenger.isInitialized()).toBe(false)
    expect(getContainer()).not.toBeNull()
  })

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['a string', 'EUSATE_READY'],
    ['a number', 42],
    ['a boolean', true],
    ['an object without type', { foo: 'bar' }],
    ['an unknown type', { type: 'SOMETHING_ELSE' }],
    ['an array', ['EUSATE_READY']],
  ])('ignores data that is %s without throwing', (_label, data) => {
    const onReady = vi.fn()
    const messenger = EusateMessenger.getInstance({ apiKey: 'key', onReady })
    expect(() => postFromChat(data)).not.toThrow()
    expect(onReady).not.toHaveBeenCalled()
    expect(messenger.isInitialized()).toBe(false)
  })

  describe('EUSATE_READY', () => {
    it('marks the messenger initialised and calls onReady once', () => {
      const onReady = vi.fn()
      const messenger = EusateMessenger.getInstance({ apiKey: 'key', onReady })
      expect(messenger.isInitialized()).toBe(false)
      sendReady()
      expect(messenger.isInitialized()).toBe(true)
      expect(onReady).toHaveBeenCalledTimes(1)
    })

    it('works without an onReady callback', () => {
      const messenger = EusateMessenger.getInstance({ apiKey: 'key' })
      expect(() => sendReady()).not.toThrow()
      expect(messenger.isInitialized()).toBe(true)
    })

    it('builds the fab button inside the fab iframe document', () => {
      createReadyMessenger()
      const doc = getFabIframe()!.contentDocument!
      const fab = getFab()!
      expect(fab).not.toBeNull()
      expect(fab.tagName).toBe('BUTTON')
      expect(fab.parentElement).toBe(doc.body)
      expect(fab.disabled).toBe(false)

      const chat = fab.querySelector('.fab-icon-chat svg')
      const chevron = fab.querySelector('.fab-icon-chevron svg')
      expect(chat).not.toBeNull()
      expect(chevron).not.toBeNull()

      const style = doc.head.querySelector('style')!
      expect(style.textContent).toContain('#eusate-messenger-fab-btn{')
      expect(style.textContent).toContain(
        '#eusate-messenger-fab-btn.is-open .fab-icon-chevron{display: block;}',
      )
    })

    it('wires a click handler on the fab that toggles the chat', () => {
      const messenger = createReadyMessenger()
      const post = spyChatPostMessage()
      const fab = getFab()!

      fab.click()
      expect(messenger.isOpen()).toBe(true)
      expect(fab.classList.contains('is-open')).toBe(true)

      fab.click()
      expect(messenger.isOpen()).toBe(false)
      expect(fab.classList.contains('is-open')).toBe(false)

      expect(postedTypes(post)).toEqual([
        POST_MESSAGE_TYPES.OPEN_CHAT,
        POST_MESSAGE_TYPES.CLOSE_CHAT,
      ])
    })

    it('creates <head> and <body> in the fab document if they are missing', () => {
      EusateMessenger.getInstance({ apiKey: 'key' })
      const doc = getFabIframe()!.contentDocument!
      doc.head.remove()
      doc.body.remove()
      expect(doc.head).toBeNull()
      expect(doc.body).toBeNull()

      sendReady()

      expect(doc.head!.querySelector('style')!.textContent).toContain(
        '#eusate-messenger-fab-btn{',
      )
      expect(getFab()!.parentElement).toBe(doc.body)
    })

    it('retries building the fab every 100ms until the fab iframe has a document', async () => {
      vi.useFakeTimers()
      removeBody()
      EusateMessenger.getInstance({ apiKey: 'key' })

      // Container (and so the fab iframe) is detached: no contentDocument yet.
      sendReady()
      expect(getFabIframe()).toBeNull()
      await vi.advanceTimersByTimeAsync(300)
      expect(vi.getTimerCount()).toBe(1)

      restoreBodyAndFireDomReady()
      await vi.advanceTimersByTimeAsync(100)

      expect(getFab()).not.toBeNull()
      expect(vi.getTimerCount()).toBe(0)
    })

    // Regression: every READY used to add another click listener (and another
    // <style>), so after a second READY one click opened and closed the chat.
    it('keeps a single working click handler after a second READY', () => {
      const messenger = createReadyMessenger()
      sendReady()
      getFab()!.click()
      expect(messenger.isOpen()).toBe(true)
      expect(
        getFabIframe()!.contentDocument!.head.getElementsByTagName('style'),
      ).toHaveLength(1)
    })
  })

  describe('EUSATE_AUTH_ERROR', () => {
    it('calls onError with the message from the chat app and tears down', () => {
      const onError = vi.fn()
      EusateMessenger.getInstance({ apiKey: 'key', onError })
      postFromChat({ type: POST_MESSAGE_TYPES.AUTH_ERROR, message: 'Bad key' })

      expect(onError).toHaveBeenCalledTimes(1)
      expect(onError.mock.calls[0][0]).toBeInstanceOf(Error)
      expect(onError.mock.calls[0][0].message).toBe('Bad key')
      expect(getContainer()).toBeNull()
      expect(getStyleTag()).toBeNull()
      expect(currentInstance()).toBeNull()
    })

    it('uses "Authentication failed" when no message is given', () => {
      const onError = vi.fn()
      EusateMessenger.getInstance({ apiKey: 'key', onError })
      postFromChat({ type: POST_MESSAGE_TYPES.AUTH_ERROR })
      expect(onError.mock.calls[0][0].message).toBe('Authentication failed')
    })

    it('resets isInitialized when it arrives after READY', () => {
      const messenger = createReadyMessenger({ apiKey: 'key' })
      expect(messenger.isInitialized()).toBe(true)
      postFromChat({ type: POST_MESSAGE_TYPES.AUTH_ERROR })
      expect(messenger.isInitialized()).toBe(false)
    })

    it('clears a pending init timeout', async () => {
      vi.useFakeTimers()
      EusateMessenger.getInstance({ apiKey: 'key', onError: vi.fn() })
      spyChatPostMessage()
      loadChatIframe()
      await vi.advanceTimersByTimeAsync(1000)
      expect(vi.getTimerCount()).toBe(1)
      postFromChat({ type: POST_MESSAGE_TYPES.AUTH_ERROR })
      expect(vi.getTimerCount()).toBe(0)
    })

    it('does not throw without an onError callback', () => {
      EusateMessenger.getInstance({ apiKey: 'key' })
      expect(() =>
        postFromChat({ type: POST_MESSAGE_TYPES.AUTH_ERROR }),
      ).not.toThrow()
      expect(getContainer()).toBeNull()
    })
  })

  describe('CLOSE_CHAT', () => {
    it('closes an open chat', () => {
      const messenger = createReadyMessenger()
      messenger.open()
      const post = spyChatPostMessage()

      postFromChat({ type: POST_MESSAGE_TYPES.CLOSE_CHAT })

      expect(messenger.isOpen()).toBe(false)
      expect(getChatIframe()!.classList.contains('isOpen')).toBe(false)
      expect(postedTypes(post)).toEqual([POST_MESSAGE_TYPES.CLOSE_CHAT])
    })

    it('does nothing when the chat is already closed', () => {
      const messenger = createReadyMessenger()
      const post = spyChatPostMessage()
      postFromChat({ type: POST_MESSAGE_TYPES.CLOSE_CHAT })
      expect(messenger.isOpen()).toBe(false)
      expect(post).not.toHaveBeenCalled()
    })
  })
})

describe('open / close / toggle', () => {
  it('open() before READY warns NOT_INIT_YET and does nothing', () => {
    const messenger = EusateMessenger.getInstance({ apiKey: 'key' })
    const post = spyChatPostMessage()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    messenger.open()
    expect(warn).toHaveBeenCalledWith(ERROR_MESSAGES.NOT_INIT_YET)
    expect(messenger.isOpen()).toBe(false)
    expect(getChatIframe()!.classList.contains('isOpen')).toBe(false)
    expect(post).not.toHaveBeenCalled()
  })

  it('toggle() before READY warns NOT_INIT_YET and does nothing', () => {
    const messenger = EusateMessenger.getInstance({ apiKey: 'key' })
    const post = spyChatPostMessage()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    messenger.toggle()
    expect(warn).toHaveBeenCalledWith(ERROR_MESSAGES.NOT_INIT_YET)
    expect(messenger.isOpen()).toBe(false)
    expect(post).not.toHaveBeenCalled()
  })

  it('close() when not open does nothing', () => {
    const messenger = EusateMessenger.getInstance({ apiKey: 'key' })
    const post = spyChatPostMessage()
    messenger.close()
    expect(messenger.isOpen()).toBe(false)
    expect(post).not.toHaveBeenCalled()
  })

  it('open() adds the classes and posts OPEN_CHAT to the chat URL', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-02-02T00:00:00.000Z'))
    const messenger = createReadyMessenger()
    const post = spyChatPostMessage()

    messenger.open()

    expect(messenger.isOpen()).toBe(true)
    expect(getChatIframe()!.classList.contains('isOpen')).toBe(true)
    expect(getFab()!.classList.contains('is-open')).toBe(true)
    expect(post).toHaveBeenCalledWith(
      {
        type: POST_MESSAGE_TYPES.OPEN_CHAT,
        timestamp: new Date('2026-02-02T00:00:00.000Z').getTime(),
      },
      PROD_URL,
    )
  })

  it('open() twice only opens and posts once', () => {
    const messenger = createReadyMessenger()
    const post = spyChatPostMessage()
    messenger.open()
    messenger.open()
    expect(post).toHaveBeenCalledTimes(1)
    expect(messenger.isOpen()).toBe(true)
  })

  it('close() removes the classes and posts CLOSE_CHAT to the chat URL', () => {
    const messenger = createReadyMessenger()
    messenger.open()
    const post = spyChatPostMessage()

    messenger.close()

    expect(messenger.isOpen()).toBe(false)
    expect(getChatIframe()!.classList.contains('isOpen')).toBe(false)
    expect(getFab()!.classList.contains('is-open')).toBe(false)
    expect(post).toHaveBeenCalledWith(
      { type: POST_MESSAGE_TYPES.CLOSE_CHAT, timestamp: expect.any(Number) },
      PROD_URL,
    )
  })

  it('close() twice only closes and posts once', () => {
    const messenger = createReadyMessenger()
    messenger.open()
    const post = spyChatPostMessage()
    messenger.close()
    messenger.close()
    expect(post).toHaveBeenCalledTimes(1)
  })

  it('toggle() alternates between open and closed', () => {
    const messenger = createReadyMessenger()
    const post = spyChatPostMessage()
    messenger.toggle()
    expect(messenger.isOpen()).toBe(true)
    messenger.toggle()
    expect(messenger.isOpen()).toBe(false)
    messenger.toggle()
    expect(messenger.isOpen()).toBe(true)
    expect(postedTypes(post)).toEqual([
      POST_MESSAGE_TYPES.OPEN_CHAT,
      POST_MESSAGE_TYPES.CLOSE_CHAT,
      POST_MESSAGE_TYPES.OPEN_CHAT,
    ])
  })

  it('posts OPEN_CHAT to the dev URL in the dev environment', () => {
    const messenger = EusateMessenger.getInstance({
      apiKey: 'key',
      environment: EusateEnvironment.DEV,
    })
    sendReady(DEV_ORIGIN)
    const post = spyChatPostMessage()
    messenger.open()
    expect(post).toHaveBeenCalledWith(expect.anything(), DEV_URL)
  })
})

describe('destroy', () => {
  it('closes the chat first if it is open, then posts EUSATE_DESTROY', () => {
    const messenger = createReadyMessenger()
    messenger.open()
    const post = spyChatPostMessage()

    messenger.destroy()

    expect(messenger.isOpen()).toBe(false)
    expect(postedTypes(post)).toEqual([
      POST_MESSAGE_TYPES.CLOSE_CHAT,
      POST_MESSAGE_TYPES.DESTROY,
    ])
    expect(post).toHaveBeenLastCalledWith(
      { type: POST_MESSAGE_TYPES.DESTROY, timestamp: expect.any(Number) },
      PROD_URL,
    )
  })

  it('posts only EUSATE_DESTROY when the chat is closed', () => {
    const messenger = EusateMessenger.getInstance({ apiKey: 'key' })
    const post = spyChatPostMessage()
    messenger.destroy()
    expect(postedTypes(post)).toEqual([POST_MESSAGE_TYPES.DESTROY])
  })

  it('removes the window message listener so later messages are ignored', () => {
    const onReady = vi.fn()
    const remove = vi.spyOn(window, 'removeEventListener')
    const messenger = EusateMessenger.getInstance({ apiKey: 'key', onReady })

    messenger.destroy()

    expect(remove).toHaveBeenCalledWith('message', expect.any(Function), false)
    sendReady()
    expect(onReady).not.toHaveBeenCalled()
    expect(messenger.isInitialized()).toBe(false)
  })

  it('removes the fab click listener', () => {
    const messenger = createReadyMessenger()
    const fab = getFab()!
    const remove = vi.spyOn(fab, 'removeEventListener')

    messenger.destroy()

    expect(remove).toHaveBeenCalledWith('click', expect.any(Function), false)
    fab.click()
    expect(messenger.isOpen()).toBe(false)
  })

  it('removes the container and the style tag', () => {
    const messenger = EusateMessenger.getInstance({ apiKey: 'key' })
    expect(getContainer()).not.toBeNull()
    expect(getStyleTag()).not.toBeNull()
    messenger.destroy()
    expect(getContainer()).toBeNull()
    expect(getStyleTag()).toBeNull()
    expect(document.querySelector('#eusate-chat-widget')).toBeNull()
  })

  it('clears the pending init timeout', async () => {
    vi.useFakeTimers()
    const messenger = EusateMessenger.getInstance({ apiKey: 'key' })
    spyChatPostMessage()
    loadChatIframe()
    await vi.advanceTimersByTimeAsync(1000)
    expect(vi.getTimerCount()).toBe(1)
    messenger.destroy()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('resets the singleton so getInstance creates a fresh instance', () => {
    const first = EusateMessenger.getInstance({ apiKey: 'key' })
    first.destroy()
    expect(currentInstance()).toBeNull()

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const second = EusateMessenger.getInstance({ apiKey: 'key-2' })
    expect(second).not.toBe(first)
    expect(warn).not.toHaveBeenCalled()
    expect(second.isInitialized()).toBe(false)
    expect(second.isOpen()).toBe(false)
    expect(
      document.querySelectorAll('#eusate-chat-widget-container'),
    ).toHaveLength(1)
    expect(document.head.getElementsByTagName('style')).toHaveLength(1)
  })

  it('warns DESTROYED_ALREADY on a second destroy and does nothing else', () => {
    const messenger = EusateMessenger.getInstance({ apiKey: 'key' })
    const post = spyChatPostMessage()
    messenger.destroy()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    messenger.destroy()

    expect(warn).toHaveBeenCalledWith(ERROR_MESSAGES.DESTROYED_ALREADY)
    expect(post).toHaveBeenCalledTimes(1)
  })

  it('does not post EUSATE_DESTROY when the chat iframe was never attached', () => {
    removeBody()
    const messenger = EusateMessenger.getInstance({ apiKey: 'key' })
    expect(getChatIframe()).toBeNull()
    expect(() => messenger.destroy()).not.toThrow()
    expect(getStyleTag()).toBeNull()
    expect(currentInstance()).toBeNull()
  })

  // Regression: the DOMContentLoaded listener was never removed, so destroy()
  // before the DOM was ready still left an orphaned widget on the page.
  it('does not append the container on DOMContentLoaded after destroy', () => {
    removeBody()
    const messenger = EusateMessenger.getInstance({ apiKey: 'key' })
    messenger.destroy()

    restoreBodyAndFireDomReady()

    expect(getContainer()).toBeNull()
  })

  // Regression: loadFab() kept rescheduling itself every 100ms after destroy().
  it('stops retrying loadFab after destroy', async () => {
    vi.useFakeTimers()
    removeBody()
    const messenger = EusateMessenger.getInstance({ apiKey: 'key' })
    sendReady()
    messenger.destroy()

    await vi.advanceTimersByTimeAsync(1000)
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('setup failure', () => {
  const breakMessageListener = () => {
    const original = window.addEventListener.bind(window)
    vi.spyOn(window, 'addEventListener').mockImplementation(
      (type: string, ...rest: unknown[]) => {
        if (type === 'message') throw new Error('boom')
        return (original as (...a: unknown[]) => void)(type, ...rest)
      },
    )
  }

  it('reports the error via onError and leaves nothing in the DOM', () => {
    breakMessageListener()
    const onError = vi.fn()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    expect(() =>
      EusateMessenger.getInstance({ apiKey: 'key', onError }),
    ).not.toThrow()

    expect(onError).toHaveBeenCalledTimes(1)
    expect(onError.mock.calls[0][0].message).toBe(
      `${ERROR_MESSAGES.ERROR}, boom`,
    )
    expect(getContainer()).toBeNull()
    expect(getStyleTag()).toBeNull()
    expect(warn).not.toHaveBeenCalled()
  })

  it('handles a failure before the message listener is registered', () => {
    vi.spyOn(document.head, 'append').mockImplementation(() => {
      throw new Error('no head')
    })
    const remove = vi.spyOn(window, 'removeEventListener')
    const onError = vi.fn()

    EusateMessenger.getInstance({ apiKey: 'key', onError })

    expect(onError.mock.calls[0][0].message).toBe(
      `${ERROR_MESSAGES.ERROR}, no head`,
    )
    expect(remove).not.toHaveBeenCalledWith(
      'message',
      expect.anything(),
      expect.anything(),
    )
    expect(getContainer()).toBeNull()
  })

  // Regression: getInstance used to store the instance even when the
  // constructor had already destroyed it, leaving a dead singleton behind.
  it('allows a fresh init after a setup failure', () => {
    breakMessageListener()
    const broken = EusateMessenger.getInstance({
      apiKey: 'key',
      onError: vi.fn(),
    })
    vi.mocked(window.addEventListener).mockRestore()

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const fresh = EusateMessenger.getInstance({ apiKey: 'key' })

    expect(warn).not.toHaveBeenCalled()
    expect(fresh).not.toBe(broken)
    expect(getContainer()).not.toBeNull()
  })
})

describe('element ids', () => {
  it('gives the chat iframe and the style tag different ids', () => {
    EusateMessenger.getInstance({ apiKey: 'key' })
    expect(document.getElementById('eusate-chat-widget')).toBe(getChatIframe())
    expect(document.getElementById('eusate-chat-widget-styles')).toBe(
      getStyleTag(),
    )
    expect(document.querySelectorAll('#eusate-chat-widget')).toHaveLength(1)
    expect(document.querySelector('iframe#eusate-chat-widget')).toBe(
      getChatIframe(),
    )
  })
})

describe('init timers', () => {
  it('does not post EUSATE_INIT when destroyed before the 1000ms delay', async () => {
    vi.useFakeTimers()
    const messenger = EusateMessenger.getInstance({ apiKey: 'key' })
    const post = spyChatPostMessage()
    loadChatIframe()

    messenger.destroy()
    expect(vi.getTimerCount()).toBe(0)

    await vi.advanceTimersByTimeAsync(20_000)
    expect(postedTypes(post)).not.toContain(POST_MESSAGE_TYPES.INIT)
  })

  it('does not stack timers when the chat iframe fires load twice', async () => {
    vi.useFakeTimers()
    const onError = vi.fn()
    EusateMessenger.getInstance({ apiKey: 'key', onError })
    const post = spyChatPostMessage()

    loadChatIframe()
    loadChatIframe()
    expect(vi.getTimerCount()).toBe(2) // one INIT delay + one 10s timeout

    await vi.advanceTimersByTimeAsync(1000)
    expect(
      postedTypes(post).filter((t) => t === POST_MESSAGE_TYPES.INIT),
    ).toHaveLength(1)

    await vi.advanceTimersByTimeAsync(9_000)
    expect(onError).toHaveBeenCalledTimes(1)
  })
})

describe('DOMContentLoaded listener', () => {
  it('is removed once it has appended the container', () => {
    removeBody()
    EusateMessenger.getInstance({ apiKey: 'key' })
    const remove = vi.spyOn(document, 'removeEventListener')

    restoreBodyAndFireDomReady()
    expect(getContainer()).not.toBeNull()

    // already gone, so destroy has nothing to remove
    currentInstance()!.destroy()
    expect(remove).not.toHaveBeenCalledWith(
      'DOMContentLoaded',
      expect.anything(),
    )
  })
})

describe('EusateMessenger.getExistingInstance', () => {
  it('returns null when nothing is initialised, without throwing', () => {
    expect(EusateMessenger.getExistingInstance()).toBeNull()
  })

  it('returns the live instance, and null again after destroy', () => {
    const messenger = EusateMessenger.getInstance({ apiKey: 'key' })
    expect(EusateMessenger.getExistingInstance()).toBe(messenger)
    messenger.destroy()
    expect(EusateMessenger.getExistingInstance()).toBeNull()
  })
})
