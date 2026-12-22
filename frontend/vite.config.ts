import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/**
 * Donne à chaque build un identifiant dans `sw.js` (empreinte des fichiers
 * produits). Le fichier change donc à chaque déploiement : le navigateur
 * installe le nouveau service worker, qui préenregistre les nouveaux fichiers
 * et supprime les caches de la version précédente.
 */
function serviceWorkerBuildId(): Plugin {
  return {
    name: 'service-worker-build-id',
    apply: 'build',
    writeBundle(options, bundle) {
      const id = createHash('sha256').update(Object.keys(bundle).sort().join('|')).digest('hex').slice(0, 10)
      const file = join(options.dir ?? 'dist', 'sw.js')
      writeFileSync(file, readFileSync(file, 'utf8').replace('__BUILD_ID__', id))
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), serviceWorkerBuildId()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
