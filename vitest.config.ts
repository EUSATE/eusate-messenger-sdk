import { readFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'

const pkg = JSON.parse(readFileSync('./package.json', 'utf8'))

// Mirror the @rollup/plugin-replace values in rollup.config.js. Tests run
// against the production build flavour (the default for `npm run build`).
export default defineConfig({
  define: {
    __VERSION__: JSON.stringify(pkg.version),
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.ts'],
    restoreMocks: true,
    unstubEnvs: true,
    coverage: {
      provider: 'v8',
      // src/** also matches non-code files (src/.DS_Store, src/assets/**),
      // which the v8 provider then fails to parse, so restrict to .ts.
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.d.ts'],
      reporter: [['text', { skipFull: false }], 'html', 'lcov'],
    },
  },
})
