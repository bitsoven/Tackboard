import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import adonisjs from '@adonisjs/vite/client'

export default defineConfig({
  plugins: [
    vue(),
    adonisjs({ entryPoints: ['inertia/app.ts'], reload: ['resources/views/**/*.edge'] }),
  ],

  // Vite 8 also builds a built-in `ssr` environment. Without its own outDir it
  // inherits `public/assets`, overwriting the client manifest — the browser then
  // loads the SSR bundle and dies on its bare imports.
  environments: {
    ssr: {
      build: {
        outDir: 'public/assets/server',
        emptyOutDir: true,
        emitAssets: false,
      },
    },
  },

  resolve: {
    alias: {
      '~/': `${import.meta.dirname}/inertia/`,
      '@generated': `${import.meta.dirname}/.adonisjs/client/`,
    },
  },

  server: {
    watch: {
      ignored: ['**/storage/**', '**/tmp/**'],
    },
  },
})
