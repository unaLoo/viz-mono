import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    lib: {
      entry:    'src/index.ts',
      name:     'VizCore',
      formats:  ['es', 'umd'],
      fileName: (fmt: string) => `index.${fmt === 'es' ? 'esm' : fmt}.js`,
    },
    rollupOptions: {
      // 不打包进去，由使用方提供
      external: ['mapbox-gl'],
      output: {
        globals: { 'mapbox-gl': 'mapboxgl' }
      }
    }
  }
})