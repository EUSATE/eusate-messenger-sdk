import { PROD_CONFIG } from './constants'

export const debug = (...args: unknown[]) => {
  if (PROD_CONFIG.DEBUG) {
    console.log('[Eusate SDK Debug]', ...args)
  }
}

export const minifyCSS = (css: string): string =>
  css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{};])\s*/g, '$1')
    .trim()

export const isHexColour = (value: unknown): value is string =>
  typeof value === 'string' && /^#[0-9A-Fa-f]{6}$/.test(value)
