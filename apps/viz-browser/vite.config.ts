import { defineConfig } from 'vite'
import path from 'path'

export default defineConfig({
  server: {
    port: 3000,
  },
  // 本地开发时 @viz/core 直接读源码，热更新更顺畅
  // 用 path.resolve 避免 Windows 下 import.meta.url 产生双盘符问题
  resolve: {
    alias: {
      '@viz/core':   path.resolve(__dirname, '../../packages/viz-core/src/index.ts'),
      '@viz/schema': path.resolve(__dirname, '../../packages/viz-schema/src/index.ts'),
    }
  }
})