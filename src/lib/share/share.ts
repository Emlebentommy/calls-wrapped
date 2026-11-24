import { zipSync } from 'fflate'

/** Teilen, Speichern und Kopieren von Bildern – mit sinnvollen Fallbacks. */

export function canShareFiles(): boolean {
  try {
    if (typeof navigator === 'undefined' || !navigator.canShare) return false
    const probe = new File([new Uint8Array([0])], 'probe.png', { type: 'image/png' })
    return navigator.canShare({ files: [probe] })
  } catch {
    return false
  }
}

export function canCopyImage(): boolean {
  return typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write
}

// ---------------------------------------------------------------------------
// Vorschau in Claude: Dort sind normale Downloads gesperrt, die Seite kann
// Dateien aber über die „downloads“-Schnittstelle des Viewers anbieten.
// Außerhalb von Claude existiert window.claude nicht – dann passiert hier nichts.
// ---------------------------------------------------------------------------

interface HostDownloads {
  save(req: { filename: string; data: Blob }): Promise<{ status: string }>
}

let hostDownloads: HostDownloads | null = null
let hostLookup: Promise<HostDownloads | null> | null = null

/** Früh aufrufen, damit der Viewer-Speicherweg beim Klick schon bereitsteht. */
export function initHostDownloads(): Promise<HostDownloads | null> {
  if (!hostLookup) {
    const claude = (window as unknown as { claude?: { use?: (name: string) => Promise<unknown> } }).claude
    hostLookup =
      typeof claude?.use === 'function'
        ? claude
            .use('downloads')
            .then((d) => (hostDownloads = (d as HostDownloads | null) ?? null))
            .catch(() => null)
        : Promise.resolve(null)
  }
  return hostLookup
}

export function hasHostDownloads(): boolean {
  return hostDownloads !== null
}

export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled' | 'copied' | 'failed'

/** Speichert eine Datei – im Browser als Download, in der Claude-Vorschau über den Viewer. */
export async function saveFile(blob: Blob, filename: string): Promise<ShareOutcome> {
  if (hostDownloads) {
    try {
      await hostDownloads.save({ filename, data: blob })
      return 'downloaded'
    } catch (e) {
      return (e as { code?: string }).code === 'declined' ? 'cancelled' : 'failed'
    }
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
  return 'downloaded'
}

/** Packt mehrere Bilder in ein ZIP (PNGs sind schon komprimiert → nur speichern). */
export async function zipFiles(files: File[]): Promise<Blob> {
  const entries: Record<string, Uint8Array> = {}
  for (const f of files) entries[f.name] = new Uint8Array(await f.arrayBuffer())
  const zipped = zipSync(entries, { level: 0 })
  return new Blob([zipped.buffer as ArrayBuffer], { type: 'application/zip' })
}

/**
 * Teilt Dateien über das Teilen-Menü des Geräts (Instagram, WhatsApp, …).
 * Geht das nicht, wird gespeichert – mehrere Dateien als ZIP.
 */
export async function shareFiles(files: File[], text: string, title = 'Mein Calls Wrapped', zipName = 'calls-wrapped.zip'): Promise<ShareOutcome> {
  if (canShareFiles() && navigator.canShare({ files })) {
    try {
      await navigator.share({ files, text, title })
      return 'shared'
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return 'cancelled'
      // Teilen verweigert (z. B. eingebettete Seite) – dann speichern
    }
  }
  if (files.length === 1) return saveFile(files[0], files[0].name)
  return saveFile(await zipFiles(files), zipName)
}

export async function copyImage(blob: Blob): Promise<ShareOutcome> {
  try {
    await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })])
    return 'copied'
  } catch {
    return 'failed'
  }
}

export function isMobileDevice(): boolean {
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent))
}
