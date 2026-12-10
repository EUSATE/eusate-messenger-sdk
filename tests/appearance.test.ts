import { afterEach, describe, expect, it } from 'vitest'
import EusateMessenger from '../src/MessengerUI'
import { EusateEnvironment, POST_MESSAGE_TYPES } from '../src/utils'
import {
  DEV_ORIGIN,
  PROD_ORIGIN,
  createReadyMessenger,
  getChatIframe,
  getContainer,
  getFab,
  getFabIframe,
  hexToRgb,
  postFromChat,
  resetMessenger,
  sendAppearance,
  sendReady,
} from './helpers'

afterEach(() => {
  resetMessenger()
})

const BRAND = '#FF5733'
const ON_BRAND = '#1A1A1A'
const VALID = { brand_colour: BRAND, on_brand_colour: ON_BRAND }

const expectColours = (bg: string, fg: string) => {
  const fab = getFab()!
  expect(fab.style.backgroundColor).toBe(hexToRgb(bg))
  expect(fab.style.color).toBe(hexToRgb(fg))
}

const expectNoInlineColours = () => {
  const fab = getFab()!
  expect(fab.style.backgroundColor).toBe('')
  expect(fab.style.color).toBe('')
}

describe('EUSATE_APPEARANCE', () => {
  it('sets the fab background and foreground colours', () => {
    createReadyMessenger()
    sendAppearance(VALID)
    expectColours(BRAND, ON_BRAND)
  })

  it('accepts lower-case hex', () => {
    createReadyMessenger()
    sendAppearance({ brand_colour: '#ab12cd', on_brand_colour: '#ffffff' })
    expectColours('#ab12cd', '#ffffff')
  })

  it('lets a later valid message replace earlier colours', () => {
    createReadyMessenger()
    sendAppearance(VALID)
    sendAppearance({ brand_colour: '#00FF00', on_brand_colour: '#000000' })
    expectColours('#00FF00', '#000000')
  })

  it('applies when it arrives before READY, and the colours survive loadFab', () => {
    EusateMessenger.getInstance({ apiKey: 'key' })
    sendAppearance(VALID)
    expect(getFab()).toBeNull() // not built yet

    sendReady()

    const fab = getFab()!
    expect(fab.id).toBe('eusate-messenger-fab-btn')
    expect(fab.querySelector('.fab-icon-chat svg')).not.toBeNull()
    expectColours(BRAND, ON_BRAND)
  })

  it('works with the dev origin in the dev environment', () => {
    EusateMessenger.getInstance({
      apiKey: 'key',
      environment: EusateEnvironment.DEV,
    })
    sendReady(DEV_ORIGIN)
    sendAppearance(VALID, PROD_ORIGIN)
    expectNoInlineColours()
    sendAppearance(VALID, DEV_ORIGIN)
    expectColours(BRAND, ON_BRAND)
  })

  it('only touches the fab, not the iframes or the container', () => {
    createReadyMessenger()
    sendAppearance(VALID)
    expect(getChatIframe()!.getAttribute('style')).toBeNull()
    expect(getFabIframe()!.getAttribute('style')).toBeNull()
    expect(getContainer()!.getAttribute('style')).toBeNull()
  })

  describe('origin check', () => {
    it.each([
      'https://evil.example.com',
      'https://chat.eusate.com.evil.com',
      'http://chat.eusate.com',
      DEV_ORIGIN,
    ])('ignores a message from %s', (origin) => {
      createReadyMessenger()
      sendAppearance(VALID, origin)
      expectNoInlineColours()
    })

    it('ignores a wrong-origin message after a valid one', () => {
      createReadyMessenger()
      sendAppearance(VALID)
      sendAppearance(
        { brand_colour: '#000000', on_brand_colour: '#FFFFFF' },
        'https://evil.example.com',
      )
      expectColours(BRAND, ON_BRAND)
    })

    it('ignores a wrong-origin message that arrives before READY', () => {
      EusateMessenger.getInstance({ apiKey: 'key' })
      sendAppearance(VALID, 'https://evil.example.com')
      sendReady()
      expectNoInlineColours()
    })
  })

  const INVALID_COLOURS: Array<[string, unknown]> = [
    ['a named colour', 'red'],
    ['a CSS injection', '#FF0000; display:none'],
    ['3-digit hex', '#FFF'],
    ['8-digit hex', '#FF0000FF'],
    ['hex without #', 'FF0000'],
    ['rgb()', 'rgb(255, 0, 0)'],
    ['a number', 0xff0000],
    ['null', null],
    ['an empty string', ''],
  ]

  describe('invalid brand_colour', () => {
    it.each(INVALID_COLOURS)(
      'ignores the whole message when brand_colour is %s',
      (_label, brand_colour) => {
        createReadyMessenger()
        sendAppearance({ brand_colour, on_brand_colour: ON_BRAND })
        expectNoInlineColours()
      },
    )

    it('ignores the whole message when brand_colour is missing', () => {
      createReadyMessenger()
      sendAppearance({ on_brand_colour: ON_BRAND })
      expectNoInlineColours()
    })

    it.each(INVALID_COLOURS)(
      'keeps the previous colours when brand_colour is %s',
      (_label, brand_colour) => {
        createReadyMessenger()
        sendAppearance(VALID)
        sendAppearance({ brand_colour, on_brand_colour: '#00FF00' })
        expectColours(BRAND, ON_BRAND)
      },
    )
  })

  describe('invalid on_brand_colour', () => {
    it.each(INVALID_COLOURS)(
      'ignores the whole message when on_brand_colour is %s',
      (_label, on_brand_colour) => {
        createReadyMessenger()
        sendAppearance({ brand_colour: BRAND, on_brand_colour })
        expectNoInlineColours()
      },
    )

    it('ignores the whole message when on_brand_colour is missing', () => {
      createReadyMessenger()
      sendAppearance({ brand_colour: BRAND })
      expectNoInlineColours()
    })

    it.each(INVALID_COLOURS)(
      'keeps the previous colours when on_brand_colour is %s',
      (_label, on_brand_colour) => {
        createReadyMessenger()
        sendAppearance(VALID)
        sendAppearance({ brand_colour: '#00FF00', on_brand_colour })
        expectColours(BRAND, ON_BRAND)
      },
    )
  })

  describe('payload shape', () => {
    it.each([
      ['null', null],
      ['undefined', undefined],
      ['a string', '#FF5733'],
      ['a number', 42],
      ['true', true],
      ['an empty object', {}],
      ['an array', [BRAND, ON_BRAND]],
    ])('ignores data that is %s', (_label, data) => {
      createReadyMessenger()
      sendAppearance(VALID)
      expect(() => sendAppearance(data)).not.toThrow()
      expectColours(BRAND, ON_BRAND)
    })

    it('ignores colours placed on the envelope instead of in data', () => {
      createReadyMessenger()
      postFromChat({ type: POST_MESSAGE_TYPES.APPEARANCE, ...VALID })
      expectNoInlineColours()
    })

    it('ignores extra fields in data and on the envelope', () => {
      createReadyMessenger()
      postFromChat({
        type: POST_MESSAGE_TYPES.APPEARANCE,
        style: 'display:none',
        data: {
          ...VALID,
          background: 'url(https://evil.example.com/x.png)',
          display: 'none',
          position: 'static',
          cssText: 'display:none',
        },
      })
      const fab = getFab()!
      expectColours(BRAND, ON_BRAND)
      expect(fab.style.display).toBe('')
      expect(fab.style.position).toBe('')
      expect(fab.style.backgroundImage).toBe('')
      expect(fab.getAttribute('style')).toBe(
        `background-color: ${hexToRgb(BRAND)}; color: ${hexToRgb(ON_BRAND)};`,
      )
    })
  })

  describe('icons and defaults', () => {
    it('icons inherit the fab colour through currentColor', () => {
      createReadyMessenger()
      const fab = getFab()!
      const chatPath = fab.querySelector('.fab-icon-chat path')!
      const chevronPath = fab.querySelector('.fab-icon-chevron path')!
      expect(chatPath.getAttribute('fill')).toBe('currentColor')
      expect(chevronPath.getAttribute('stroke')).toBe('currentColor')

      const html = fab.innerHTML
      expect(html).not.toMatch(/fill="white"/i)
      expect(html).not.toMatch(/stroke="white"/i)
      expect(html).not.toMatch(/fill="#fff/i)
      expect(html).not.toMatch(/stroke="#fff/i)
    })

    it('FAB_STYLE keeps the black and white defaults', () => {
      createReadyMessenger()
      const css =
        getFabIframe()!.contentDocument!.head.querySelector(
          'style',
        )!.textContent!
      expect(css).toMatch(
        /#eusate-messenger-fab-btn\{[^}]*background-color: #0a0a0a;/,
      )
      expect(css).toMatch(/#eusate-messenger-fab-btn\{[^}]*color: #ffffff;/)
      expect(css).not.toMatch(/color: white/)
    })

    it('the fab has no inline colours until an appearance message arrives', () => {
      createReadyMessenger()
      expectNoInlineColours()
      expect(getFab()!.getAttribute('style')).toBeNull()
    })
  })

  describe('lifecycle', () => {
    it('ignores appearance messages after destroy', () => {
      const messenger = createReadyMessenger()
      const fab = getFab()!
      messenger.destroy()
      sendAppearance(VALID)
      expect(fab.style.backgroundColor).toBe('')
      expect(fab.style.color).toBe('')
    })

    it('a fresh instance after destroy starts with the default black launcher', () => {
      const first = createReadyMessenger()
      sendAppearance(VALID)
      expectColours(BRAND, ON_BRAND)
      const oldFab = getFab()

      first.destroy()
      createReadyMessenger({ apiKey: 'key-2' })

      const fab = getFab()!
      expect(fab).not.toBe(oldFab)
      expectNoInlineColours()
      expect(
        getFabIframe()!.contentDocument!.head.querySelector('style')!
          .textContent,
      ).toContain('background-color: #0a0a0a;')

      sendAppearance({ brand_colour: '#123456', on_brand_colour: '#FEDCBA' })
      expectColours('#123456', '#FEDCBA')
    })
  })
})
