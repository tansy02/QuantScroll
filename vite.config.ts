import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }

/** Hash of the lesson data, so feedback can say exactly which wording a comment was about. */
function contentVersion(): string {
  const dir = 'src/content'
  const h = createHash('sha256')
  for (const f of readdirSync(dir).sort()) h.update(f).update(readFileSync(join(dir, f)))
  return h.digest('hex').slice(0, 10)
}

/** Writes <outDir>/sw.js from sw/sw.template.js with a version derived from the built index.html. */
function serviceWorker(outDir: string): Plugin {
  return {
    name: 'quantscroll-sw',
    apply: 'build',
    closeBundle() {
      const index = join(outDir, 'index.html')
      if (!existsSync(index)) return
      const v = createHash('sha256').update(readFileSync(index)).digest('hex').slice(0, 12)
      writeFileSync(join(outDir, 'sw.js'), readFileSync('sw/sw.template.js', 'utf8').replace("'__VERSION__'", `'${v}'`))
    },
  }
}

// `npm run build` -> normal multi-file build in dist/
// `npm run build:single` -> one self-contained dist-single/index.html (works from file://)
export default defineConfig(({ mode }) => {
  const outDir = mode === 'single' ? 'dist-single' : 'dist'
  return {
    base: './',
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version),
      __CONTENT_VERSION__: JSON.stringify(contentVersion()),
    },
    plugins: [react(), tailwindcss(), ...(mode === 'single' ? [viteSingleFile()] : []), serviceWorker(outDir)],
    build: {
      outDir,
      assetsInlineLimit: mode === 'single' ? 100_000_000 : 4096,
      chunkSizeWarningLimit: 2000,
    },
    test: { include: ['tests/**/*.test.ts'], environment: 'node' },
  }
})
