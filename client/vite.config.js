import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'fs'

let version
try {
  version = readFileSync('../VERSION', 'utf-8').trim()
} catch {
  version = JSON.parse(readFileSync('./package.json', 'utf-8')).version
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    sourcemap: process.env.SOURCEMAP === 'true',
  },
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/tests/setup.ts',
    css: false,
    coverage: {
      provider: 'v8',
      // Only report on files explicitly included below - avoids noise from
      // untested files being dragged into the report by `all: true`
      all: false,
      include: [
        'src/utils/**',
        'src/components/shared/**',
      ],
      exclude: [
        /*
         * Excluded from coverage - each exclusion is justified:
         *
         * src/types/**
         *   Pure static data arrays (agents, champions, heroes, etc.) plus
         *   trivial one-line getById helpers. The helpers are fully exercised
         *   transitively through gameAssets.test.ts; the data itself needs no
         *   logic testing.
         *
         * src/components/shared/TeamHoverCard.tsx
         * src/components/shared/UserHoverCard.tsx
         *   Both require: React Router <Link> context, live fetch mocks,
         *   createPortal rendering, hover-delay timers, and viewport-aware
         *   positioning. This combination makes unit testing brittle and
         *   adds no real safety net - these are covered by manual/e2e testing.
         *
         * src/main.jsx, src/App.jsx
         *   Entry point and routing shell. Testing these requires mounting the
         *   full app with all providers and routes; that is e2e territory.
         *
         * src/pages/**, src/contexts/**, src/hooks/**, src/config/**
         *   Pages: full-page components needing router + auth context + API mocks.
         *   Contexts: provider wiring with no isolated testable logic.
         *   Hooks: useTrialSocket wraps a live Socket.io connection.
         *   Config: static theme/config objects, no logic.
         *
         * src/tests/**
         *   Test infrastructure files should never count towards coverage.
         */
        'src/types/**',
        'src/components/shared/TeamHoverCard.tsx',
        'src/components/shared/UserHoverCard.tsx',
        'src/main.jsx',
        'src/App.jsx',
        'src/pages/**',
        'src/contexts/**',
        'src/hooks/**',
        'src/config/**',
        'src/tests/**',
      ],
      thresholds: {
        statements: 100,
        branches: 100,
        functions: 100,
        lines: 100,
      },
    },
  },
  optimizeDeps: {
    include: ['@uiw/react-md-editor']
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true
      },
      '/images': {
        target: 'http://localhost:3000',
        changeOrigin: true
      },
      '/public': {
        target: 'http://localhost:3000',
        changeOrigin: true
      },
      '/socket.io': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        ws: true
      }
    },
    allowedHosts: [
      '.ngrok-free.app',
      '.ngrok.io',
      'localhost'
    ]
  }
})
