import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

/**
 * Build-Varianten:
 *  - (Standard)  Web-App für GitHub Pages & Co. → dist/
 *  - single      alles in einer HTML-Datei (Vorschau/Weitergabe) → dist-single/
 *  - native      Oberfläche der Android-App (Capacitor) → dist-native/
 *  - demo        reine Demo für calls-wrapped.de/demo → dist-demo/
 */

/** Strenge Content-Security-Policy für die App: keine Verbindungen nach außen. */
function nativeCsp(): Plugin {
  const csp = [
    "default-src 'self'",
    // Capacitor fügt sein Brücken-Skript inline ein
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self' data: blob:",
    "object-src 'none'",
    "frame-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ].join('; ')
  return {
    name: 'calls-wrapped-native-csp',
    transformIndexHtml(html) {
      return html
        .replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`)
        .replace(/\s*<link rel="manifest"[^>]*>/, '')
        .replace(/\s*<link rel="apple-touch-icon"[^>]*>/, '')
    },
  }
}

export default defineConfig(({ mode }) => ({
  // Relative Pfade: läuft unter GitHub Pages (/calls-wrapped/) genauso wie lokal und in der App
  base: './',
  plugins: [react(), ...(mode === 'single' ? [viteSingleFile()] : []), ...(mode === 'native' ? [nativeCsp()] : [])],
  define: {
    __SINGLE_FILE__: JSON.stringify(mode === 'single'),
    __NATIVE__: JSON.stringify(mode === 'native'),
    __SITE_DEMO__: JSON.stringify(mode === 'demo'),
  },
  build: {
    outDir: mode === 'single' ? 'dist-single' : mode === 'native' ? 'dist-native' : mode === 'demo' ? 'dist-demo' : 'dist',
    assetsInlineLimit: mode === 'single' ? 100_000_000 : 4096,
    chunkSizeWarningLimit: 1500,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
}))
