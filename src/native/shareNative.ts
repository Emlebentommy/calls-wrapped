import type { BrandId } from '../components/icons'
import type { ShareBackend } from '../lib/share/backend'
import type { ShareOutcome } from '../lib/share/share'
import { CallsWrapped } from './plugin'
import { installedBrands, packageFor } from './records'

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

async function writeAll(files: File[]): Promise<string[]> {
  const paths: string[] = []
  for (const f of files) {
    const { path } = await CallsWrapped.writeShareFile({ data: await fileToDataUrl(f), filename: f.name })
    paths.push(path)
  }
  return paths
}

/** Teilen & Speichern über das native Plugin der Android-App. */
export async function createNativeShareBackend(): Promise<ShareBackend> {
  let installed: string[] = []
  try {
    installed = (await CallsWrapped.installedApps()).installed
  } catch {
    /* ohne Liste wird immer das Teilen-Menü genutzt */
  }
  return {
    kind: 'native',
    canShare: true,
    canCopy: false,
    installed: installedBrands(installed),
    async share(files: File[], text: string, brand?: BrandId): Promise<ShareOutcome> {
      try {
        const paths = await writeAll(files)
        const target = brand ? packageFor(brand, installed) : undefined
        await CallsWrapped.share({ paths, text, title: 'Calls Wrapped teilen', target })
        return 'shared'
      } catch {
        return 'failed'
      }
    },
    async save(files: File[]): Promise<ShareOutcome> {
      try {
        const paths = await writeAll(files)
        for (const path of paths) await CallsWrapped.saveToGallery({ path })
        return 'downloaded'
      } catch (e) {
        // Android < 10: stattdessen über das Teilen-Menü (z. B. „In Fotos speichern“)
        if ((e as { code?: string }).code === 'UNSUPPORTED') {
          const paths = await writeAll(files)
          await CallsWrapped.share({ paths, title: 'Speichern' })
          return 'shared'
        }
        return 'failed'
      }
    },
    async copy(): Promise<ShareOutcome> {
      return 'failed'
    },
  }
}
