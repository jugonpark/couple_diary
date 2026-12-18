import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { pairPlugin } from './server/pair'
export default defineConfig({
  plugins: [react(), tailwindcss(), pairPlugin()],
  server: {
    host: '127.0.0.1',
    port: 5174,
    strictPort: true,
    fs: { deny: ['.env', '.env.*', '*.{crt,pem,secret}', '**/.git/**', '**/.diary/**', '**/.artifacts/**', '**/*.sqlite*'] },
    watch: { ignored: ['**/.diary/**'] },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/lucide-react/')) return 'icons'
          if (id.includes('/node_modules/react-dom/')) return 'react-dom'
          if (id.includes('/three/build/three.core')) return 'three-core'
          if (id.includes('/three/build/three.module')) return 'three-renderer'
          if (id.includes('/src/world.ts') || id.includes('/src/island.ts') || id.includes('/src/campScene.ts') || id.includes('/src/groundEffects.ts'))
            return 'world-scene'
        },
      },
    },
  },
})
