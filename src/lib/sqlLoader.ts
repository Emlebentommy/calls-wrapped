import type { SqlJsStatic } from 'sql.js'

let promise: Promise<SqlJsStatic> | null = null

/** Lädt sql.js (WebAssembly) erst, wenn wirklich eine Datenbank importiert wird. */
export function loadSqlJs(): Promise<SqlJsStatic> {
  if (!promise) {
    promise = Promise.all([import('sql.js'), import('sql.js/dist/sql-wasm-browser.wasm?url')]).then(
      ([mod, wasm]) => mod.default({ locateFile: () => wasm.default }),
    )
    promise.catch(() => {
      promise = null
    })
  }
  return promise
}
