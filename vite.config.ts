import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  // Only serve the demo, source, and installed packages. Keep local recordings private.
  server: {
    watch: { usePolling: true, interval: 400, ignored: ['**/media/**'] },
    fs: { allow: ['index.html', 'demo', 'src', 'node_modules'] },
  },
})
