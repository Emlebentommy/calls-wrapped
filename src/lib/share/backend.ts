import type { BrandId } from '../../components/icons'
import { canCopyImage, canShareFiles, copyImage, saveFile, shareFiles, type ShareOutcome } from './share'

/**
 * Wie Grafiken geteilt und gespeichert werden – im Browser über die Web Share API,
 * in der Android-App über native Funktionen (direkt an Instagram, WhatsApp, …).
 */
export interface ShareBackend {
  kind: 'web' | 'native'
  /** Gibt es ein Teilen-Menü des Systems? */
  canShare: boolean
  /** Kann ein Bild in die Zwischenablage kopiert werden? */
  canCopy: boolean
  /** Ziel-Apps, die direkt angesprochen werden können (nur nativ) */
  installed?: BrandId[]
  share(files: File[], text: string, brand?: BrandId): Promise<ShareOutcome>
  save(files: File[], zipName?: string): Promise<ShareOutcome>
  copy(file: File): Promise<ShareOutcome>
}

export const webShareBackend: ShareBackend = {
  kind: 'web',
  get canShare() {
    return canShareFiles()
  },
  get canCopy() {
    return canCopyImage()
  },
  share: (files, text) => shareFiles(files, text),
  save: async (files, zipName) => {
    if (files.length === 1) return saveFile(files[0], files[0].name)
    const { zipFiles } = await import('./share')
    return saveFile(await zipFiles(files), zipName ?? 'calls-wrapped.zip')
  },
  copy: (file) => copyImage(file),
}
