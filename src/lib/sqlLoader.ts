import type { SqlJsStatic } from 'sql.js'

let promise: Promise<SqlJsStatic> | null = null

function dataUrlToBuffer(url: string): ArrayBuffer {
  const binary = atob(url.slice(url.indexOf(',') + 1))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes.buffer
}

/** Lädt sql.js (WebAssembly) erst, wenn wirklich eine Datenbank importiert wird. */
export function loadSqlJs(): Promise<SqlJsStatic> {
  if (!promise) {
    promise = Promise.all([import('sql.js'), import('sql.js/dist/sql-wasm-browser.wasm?url')]).then(([mod, wasm]) => {
      const url = wasm.default
      // In der Einzeldatei-Version ist das WebAssembly-Modul eingebettet (data:-URL)
      return url.startsWith('data:')
        ? mod.default({ wasmBinary: dataUrlToBuffer(url) })
        : mod.default({ locateFile: () => url })
    })
    promise.catch(() => {
      promise = null
    })
  }
  return promise
}
