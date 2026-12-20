import { defineConfig, type UserConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { pairPlugin } from './server/pairPlugin'
import { prepareDevelopment } from './server/development'
export default defineConfig(async ({ mode, command }): Promise<UserConfig> => {
  const isolated = mode === 'isolated'
  if (isolated && command !== 'serve') throw Error('개발 서버 전용 모드입니다.')
  const database = isolated ? await prepareDevelopment() : undefined
  return {
    plugins: [react(), tailwindcss(), pairPlugin(database)],
    cacheDir: isolated ? 'node_modules/.vite-isolated' : undefined,
    server: {
      host: isolated ? '127.0.0.2' : '127.0.0.1',
      port: isolated ? 5175 : 5174,
      strictPort: true,
      fs: { deny: ['.env', '.env.*', '*.{crt,pem,secret}', '**/.git/**', '**/.diary/**', '**/.artifacts/**', '**/admin/**', '**/*.sqlite*'] },
      watch: { ignored: ['**/.diary/**', '**/.artifacts/**', '**/admin/**'] },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('/node_modules/lucide-react/')) return 'icons'
            if (id.includes('/node_modules/react-dom/')) return 'react-dom'
            if (id.includes('/three/build/three.core')) return 'three-core'
            if (id.includes('/three/build/three.module')) return 'three-renderer'
            if (id.includes('/src/travel/world.ts') || id.includes('/src/travel/island.ts') || id.includes('/src/travel/campScene.ts') || id.includes('/src/travel/groundEffects.ts'))
              return 'world-scene'
          },
        },
      },
    },
  }
})
