// @vitest-environment node
//
// Server-side rendering: the SDK must import and no-op safely without
// `window` or `document`.
import { describe, expect, it, vi } from 'vitest'
import Eusate, { EusateEnvironment } from '../src/index'
import EusateMessenger from '../src/MessengerUI'
import pkg from '../package.json'

describe('server-side (no window)', () => {
  it('has no window and does not attach a global', () => {
    expect(typeof window).toBe('undefined')
    expect((globalThis as { Eusate?: unknown }).Eusate).toBeUndefined()
  })

  it('still exposes version and EusateEnvironment', () => {
    expect(Eusate.version).toBe(pkg.version)
    expect(EusateEnvironment.PROD).toBe('production')
  })

  it('init warns and returns without throwing', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(Eusate.init('key')).toBeUndefined()
    expect(Eusate.init({ apiKey: 'key' })).toBeUndefined()
    expect(warn).toHaveBeenCalledWith(
      '[Eusate] Cannot initialize on server-side. Will initialize when browser loads.',
    )
  })

  it('open, close and destroy are silent no-ops', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(Eusate.open()).toBeUndefined()
    expect(Eusate.close()).toBeUndefined()
    expect(Eusate.destroy()).toBeUndefined()
    expect(error).not.toHaveBeenCalled()
  })

  it('isInitialized and isOpen return false', () => {
    expect(Eusate.isInitialized()).toBe(false)
    expect(Eusate.isOpen()).toBe(false)
  })

  it('EusateMessenger.getInstance throws', () => {
    expect(() => EusateMessenger.getInstance({ apiKey: 'key' })).toThrow(
      '[Eusate] Cannot create instance on server-side',
    )
  })
})
