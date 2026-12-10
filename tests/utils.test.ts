import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ENVIRONMENT_URLS,
  ERROR_MESSAGES,
  ErrorType,
  EusateEnvironment,
  POST_MESSAGE_TYPES,
  PROD_CONFIG,
  debug,
  isHexColour,
  minifyCSS,
} from '../src/utils'
import pkg from '../package.json'

describe('minifyCSS', () => {
  it('strips single-line and multi-line comments', () => {
    const css = `
      /* header */
      .a { color: red; /* inline */ }
      /*
        multi
        line
      */
      .b { color: blue; }
    `
    expect(minifyCSS(css)).toBe('.a{color: red;}.b{color: blue;}')
  })

  it('collapses whitespace and removes it around braces and semicolons', () => {
    const css = `
      #x   #y {
        position:   fixed;
        bottom:\t0px ;
      }
    `
    expect(minifyCSS(css)).toBe('#x #y{position: fixed;bottom: 0px;}')
  })

  it('keeps calc() expressions intact, including the spaces around operators', () => {
    const out = minifyCSS(`
      .w {
        max-width: calc(100dvw - 40px);
        max-height: calc(100dvh   -   140px);
      }
    `)
    expect(out).toContain('max-width: calc(100dvw - 40px);')
    expect(out).toContain('max-height: calc(100dvh - 140px);')
  })

  it('keeps pseudo-selectors and descendant combinators intact', () => {
    const out = minifyCSS(`
      #btn:not(:disabled):hover { transform: scale(1); }
      #btn.is-open .fab-icon-chat { display: none; }
    `)
    expect(out).toBe(
      '#btn:not(:disabled):hover{transform: scale(1);}' +
        '#btn.is-open .fab-icon-chat{display: none;}',
    )
  })

  it('keeps media queries', () => {
    const out = minifyCSS(`
      @media only screen and (max-width: 640px) {
        .a { height: 100dvh; }
      }
    `)
    expect(out).toBe(
      '@media only screen and (max-width: 640px){.a{height: 100dvh;}}',
    )
  })

  it('returns an empty string for empty or comment-only input', () => {
    expect(minifyCSS('')).toBe('')
    expect(minifyCSS('   \n  /* nothing */  ')).toBe('')
  })
})

describe('isHexColour', () => {
  it.each(['#000000', '#FFFFFF', '#ffffff', '#0a0A0a', '#123abc', '#ABCDEF'])(
    'accepts %s',
    (value) => {
      expect(isHexColour(value)).toBe(true)
    },
  )

  it.each([
    ['3-digit shorthand', '#FFF'],
    ['4-digit', '#FFFF'],
    ['8-digit with alpha', '#FF0000FF'],
    ['missing #', 'FF0000'],
    ['named colour', 'red'],
    ['CSS injection', '#FF0000; display:none'],
    ['trailing newline', '#FF0000\n'],
    ['leading space', ' #FF0000'],
    ['non-hex digits', '#GGGGGG'],
    ['rgb()', 'rgb(255, 0, 0)'],
    ['empty string', ''],
  ])('rejects %s (%j)', (_label, value) => {
    expect(isHexColour(value)).toBe(false)
  })

  it.each([
    ['number', 0xff0000],
    ['null', null],
    ['undefined', undefined],
    ['object', { toString: () => '#FF0000' }],
    ['array', ['#FF0000']],
    ['boolean', true],
  ])('rejects non-string %s', (_label, value) => {
    expect(isHexColour(value)).toBe(false)
  })
})

describe('debug', () => {
  afterEach(() => {
    vi.resetModules()
  })

  it('does not log in the production build (DEBUG is false)', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    expect(PROD_CONFIG.DEBUG).toBe(false)
    debug('hello', 1)
    expect(log).not.toHaveBeenCalled()
  })

  it('logs with a prefix when NODE_ENV is development', async () => {
    // DEBUG is computed once at import time, so re-import with a stubbed env.
    vi.stubEnv('NODE_ENV', 'development')
    vi.resetModules()
    const helpers = await import('../src/utils/helpers')
    const constants = await import('../src/utils/constants')
    expect(constants.PROD_CONFIG.DEBUG).toBe(true)

    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    helpers.debug('hello', { a: 1 })
    expect(log).toHaveBeenCalledWith('[Eusate SDK Debug]', 'hello', { a: 1 })
  })
})

describe('constants', () => {
  it('POST_MESSAGE_TYPES has the expected wire values', () => {
    expect(POST_MESSAGE_TYPES).toEqual({
      INIT: 'EUSATE_INIT',
      READY: 'EUSATE_READY',
      AUTH_ERROR: 'EUSATE_AUTH_ERROR',
      CLOSE_CHAT: 'CLOSE_CHAT',
      OPEN_CHAT: 'OPEN_CHAT',
      DESTROY: 'EUSATE_DESTROY',
      APPEARANCE: 'EUSATE_APPEARANCE',
    })
  })

  it('ENVIRONMENT_URLS points at the right hosts', () => {
    expect(ENVIRONMENT_URLS).toEqual({
      local: 'http://localhost:3000',
      development: 'https://chat.dev.eusate.com',
      production: 'https://chat.eusate.com',
    })
  })

  it('ENVIRONMENT_URLS has an entry for every EusateEnvironment value', () => {
    for (const env of Object.values(EusateEnvironment)) {
      expect(ENVIRONMENT_URLS[env]).toMatch(/^https:\/\//)
    }
  })

  it('PROD_CONFIG reflects the build-time globals', () => {
    expect(PROD_CONFIG).toEqual({
      VERSION: pkg.version,
      ENV: 'production',
      DEBUG: false,
    })
  })

  it('ERROR_MESSAGES are prefixed strings', () => {
    for (const message of Object.values(ERROR_MESSAGES)) {
      expect(message).toMatch(/^\[(EUSATE|Eusate) SDK\]/)
    }
    expect(ERROR_MESSAGES.NO_API_KEY).toBe(
      '[EUSATE SDK] API Key is required for initialization',
    )
  })
})

describe('types (runtime enums)', () => {
  it('EusateEnvironment', () => {
    expect(EusateEnvironment.PROD).toBe('production')
    expect(EusateEnvironment.DEV).toBe('development')
  })

  it('ErrorType', () => {
    expect(ErrorType.INIT).toBe('init')
    expect(ErrorType.AUTH).toBe('auth')
  })
})
