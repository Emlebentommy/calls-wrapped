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

export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled' | 'copied' | 'failed'

export async function shareFiles(files: File[], text: string, title = 'Mein Calls Wrapped'): Promise<ShareOutcome> {
  if (canShareFiles() && navigator.canShare({ files })) {
    try {
      await navigator.share({ files, text, title })
      return 'shared'
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return 'cancelled'
      // Manche Browser erlauben kein Teilen mehrerer Dateien – dann speichern
    }
  }
  for (const f of files) downloadBlob(f, f.name)
  return 'downloaded'
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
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
