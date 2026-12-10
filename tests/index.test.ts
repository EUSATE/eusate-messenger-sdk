import { afterEach, describe, expect, it, vi } from 'vitest'
import Eusate, { EusateEnvironment } from '../src/index'
import * as entry from '../src/index'
import EusateMessenger from '../src/MessengerUI'
import { ERROR_MESSAGES, POST_MESSAGE_TYPES, PROD_CONFIG } from '../src/utils'
import pkg from '../package.json'
import {
  DEV_ORIGIN,
  DEV_URL,
  PROD_URL,
  currentInstance,
  getChatIframe,
  getContainer,
  resetMessenger,
  sendReady,
  spyChatPostMessage,
} from './helpers'

afterEach(() => {
  resetMessenger()
})

const silenceError = () =>
  vi.spyOn(console, 'error').mockImplementation(() => {})

describe('module exports', () => {
  it('attaches the SDK to window.Eusate', () => {
    expect(window.Eusate).toBe(Eusate)
  })

  it('exposes the public API surface', () => {
    expect(Object.keys(Eusate).sort()).toEqual(
      [
        'close',
        'destroy',
        'init',
        'isInitialized',
        'isOpen',
        'open',
        'version',
      ].sort(),
    )
    for (const key of [
      'init',
      'open',
      'close',
      'destroy',
      'isInitialized',
      'isOpen',
    ] as const) {
      expect(typeof Eusate[key]).toBe('function')
    }
  })

  it('version matches package.json (injected as __VERSION__)', () => {
    expect(Eusate.version).toBe(pkg.version)
    expect(Eusate.version).toBe(PROD_CONFIG.VERSION)
  })

  it('exports EusateEnvironment as a runtime value', () => {
    expect(entry.EusateEnvironment).toBe(EusateEnvironment)
    expect(EusateEnvironment).toEqual({
      PROD: 'production',
      DEV: 'development',
    })
    expect(entry.default).toBe(Eusate)
  })
})

describe('Eusate.init', () => {
  it('accepts an API key string', async () => {
    vi.useFakeTimers()
    Eusate.init('string-key')
    expect(getContainer()).not.toBeNull()
    expect(getChatIframe()!.getAttribute('src')).toBe(PROD_URL)

    const post = spyChatPostMessage()
    getChatIframe()!.dispatchEvent(new Event('load'))
    await vi.advanceTimersByTimeAsync(1000)
    expect(post).toHaveBeenCalledWith(
      expect.objectContaining({
        type: POST_MESSAGE_TYPES.INIT,
        data: { apiKey: 'string-key' },
      }),
      PROD_URL,
    )
  })

  it('accepts a config object with environment and callbacks', () => {
    const onReady = vi.fn()
    const onError = vi.fn()
    Eusate.init({
      apiKey: 'obj-key',
      environment: EusateEnvironment.DEV,
      onReady,
      onError,
    })
    expect(getChatIframe()!.getAttribute('src')).toBe(DEV_URL)
    expect(Eusate.isInitialized()).toBe(false)

    sendReady(DEV_ORIGIN)

    expect(onReady).toHaveBeenCalledTimes(1)
    expect(Eusate.isInitialized()).toBe(true)
    expect(onError).not.toHaveBeenCalled()
  })

  it.each([
    ['an empty string', ''],
    ['a whitespace string', '   '],
    ['a config with an empty apiKey', { apiKey: '' }],
  ])('logs and rethrows when given %s', (_label, config) => {
    const error = silenceError()
    expect(() => Eusate.init(config)).toThrow(ERROR_MESSAGES.NO_API_KEY)
    expect(error).toHaveBeenCalledWith(ERROR_MESSAGES.ERROR, expect.any(Error))
    expect(getContainer()).toBeNull()
  })

  it('warns ALREADY_INIT on a second init and keeps the first instance', () => {
    Eusate.init('first')
    const first = currentInstance()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(() => Eusate.init('second')).not.toThrow()
    expect(warn).toHaveBeenCalledWith(ERROR_MESSAGES.ALREADY_INIT)
    expect(currentInstance()).toBe(first)
  })

  it('can init again after destroy', () => {
    Eusate.init('first')
    const first = currentInstance()
    Eusate.destroy()
    Eusate.init('second')
    expect(currentInstance()).not.toBe(first)
    expect(getContainer()).not.toBeNull()
  })
})

describe('Eusate.open / close', () => {
  it('warns NOT_INIT_YET when called before init, without throwing or logging an error', () => {
    const error = silenceError()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(() => Eusate.open()).not.toThrow()
    expect(() => Eusate.close()).not.toThrow()
    expect(warn).toHaveBeenCalledTimes(2)
    expect(warn).toHaveBeenNthCalledWith(1, ERROR_MESSAGES.NOT_INIT_YET)
    expect(warn).toHaveBeenNthCalledWith(2, ERROR_MESSAGES.NOT_INIT_YET)
    expect(error).not.toHaveBeenCalled()
  })

  it('open warns NOT_INIT_YET before READY', () => {
    Eusate.init('key')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    Eusate.open()
    expect(warn).toHaveBeenCalledWith(ERROR_MESSAGES.NOT_INIT_YET)
    expect(Eusate.isOpen()).toBe(false)
  })

  it('opens and closes the chat after READY', () => {
    Eusate.init('key')
    sendReady()
    const post = spyChatPostMessage()

    Eusate.open()
    expect(Eusate.isOpen()).toBe(true)
    expect(getChatIframe()!.classList.contains('isOpen')).toBe(true)

    Eusate.close()
    expect(Eusate.isOpen()).toBe(false)
    expect(getChatIframe()!.classList.contains('isOpen')).toBe(false)

    expect(post.mock.calls.map(([m]) => (m as { type: string }).type)).toEqual([
      POST_MESSAGE_TYPES.OPEN_CHAT,
      POST_MESSAGE_TYPES.CLOSE_CHAT,
    ])
  })
})

describe('Eusate.destroy', () => {
  it('tears down the widget', () => {
    Eusate.init('key')
    sendReady()
    Eusate.open()
    Eusate.destroy()
    expect(getContainer()).toBeNull()
    expect(currentInstance()).toBeNull()
    expect(Eusate.isInitialized()).toBe(false)
    expect(Eusate.isOpen()).toBe(false)
  })

  it('warns NOT_INIT_YET (not throw, no error log) when nothing is initialised', () => {
    const error = silenceError()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(() => Eusate.destroy()).not.toThrow()
    expect(warn).toHaveBeenCalledWith(ERROR_MESSAGES.NOT_INIT_YET)
    expect(error).not.toHaveBeenCalled()
  })
})

describe('Eusate.isInitialized / isOpen', () => {
  it('return false with no instance, without logging', () => {
    const error = silenceError()
    expect(Eusate.isInitialized()).toBe(false)
    expect(Eusate.isOpen()).toBe(false)
    expect(error).not.toHaveBeenCalled()
  })

  it('delegate to the instance', () => {
    Eusate.init('key')
    const instance = EusateMessenger.getInstance()
    expect(Eusate.isInitialized()).toBe(instance.isInitialized())
    sendReady()
    expect(Eusate.isInitialized()).toBe(true)
    instance.open()
    expect(Eusate.isOpen()).toBe(true)
  })
})

describe('error safety net', () => {
  it.each(['open', 'close', 'destroy'] as const)(
    'Eusate.%s logs (not throws) when the instance method throws',
    (method) => {
      Eusate.init('key')
      const instance = EusateMessenger.getExistingInstance()!
      const failure = new Error('boom')
      vi.spyOn(instance, method).mockImplementationOnce(() => {
        throw failure
      })
      const error = silenceError()

      expect(() => Eusate[method]()).not.toThrow()
      expect(error).toHaveBeenCalledWith(ERROR_MESSAGES.ERROR, failure)
    },
  )
})
