import { WebPlugin, type PermissionState } from '@capacitor/core'
import { generateDemoRecords } from '../lib/demo'
import type { CallsWrappedPermissions, CallsWrappedPlugin, NativeCall, NativeContact } from './plugin'

/**
 * Simulation des nativen Plugins für Browser-Tests der Android-Oberfläche.
 * Verhalten per URL steuerbar:
 *   ?perm=granted      Anrufliste ist schon freigegeben
 *   ?perm=denied       Nutzer lehnt im Systemdialog dauerhaft ab
 *   ?perm=blocked      wurde schon früher dauerhaft abgelehnt
 *   ?contacts=…        dasselbe für die Kontakte (ohne Angabe: wie die Anrufliste,
 *                      bei einer Anfrage wird zugestimmt)
 */
const TYPE: Record<string, number> = { incoming: 1, outgoing: 2, missed: 3, voicemail: 4, rejected: 5, blocked: 6, unknown: 0 }

/** Diese Demo-Kontakte haben ein „Profilbild“ (einfache Silhouetten). */
const PHOTOS: Record<string, [string, string]> = {
  Mama: ['#ff9a6b', '#ffe0cc'],
  'Lisa Schneider': ['#2ec4b6', '#c9fff6'],
  Jonas: ['#4f7cff', '#d6e2ff'],
  'Oma Gerda': ['#b388ff', '#efe3ff'],
  Sophie: ['#67c23a', '#e2f7d4'],
}

function silhouette([bg, fg]: [string, string]): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${bg}"/>` +
    `<circle cx="32" cy="25" r="12" fill="${fg}"/><path d="M10 64c2-15 11-22 22-22s20 7 22 22z" fill="${fg}"/></svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

interface MockLog {
  shared: { paths: string[]; target?: string; text?: string }[]
  saved: string[]
  /** Anzahl der Berechtigungsanfragen und was jeweils angefragt wurde */
  requests: number
  requested: string[][]
  /** Wie oft die Einstellungen geöffnet wurden */
  settings: number
  /** Nummern, die zuletzt mit den Kontakten abgeglichen wurden */
  lookedUp: string[]
  /** Simuliert: Nutzer erlaubt eine Berechtigung in den Android-Einstellungen */
  allowInSettings: (which: 'callLog' | 'contacts') => void
}

declare global {
  interface Window {
    __cwMock?: MockLog
  }
}

const param = (name: string) => new URLSearchParams(location.search).get(name)
const initial = (v: string | null): PermissionState => (v === 'granted' ? 'granted' : v === 'blocked' ? 'denied' : 'prompt')
const answer = (v: string | null): PermissionState => (v === 'denied' || v === 'blocked' ? 'denied' : 'granted')

export class CallsWrappedWeb extends WebPlugin implements CallsWrappedPlugin {
  private state: PermissionState
  private contactsState: PermissionState
  private files = new Map<string, string>()

  constructor() {
    super()
    this.state = initial(param('perm'))
    this.contactsState = initial(param('contacts') ?? param('perm'))
    window.__cwMock = {
      shared: [],
      saved: [],
      requests: 0,
      requested: [],
      settings: 0,
      lookedUp: [],
      allowInSettings: (which) => {
        if (which === 'callLog') this.state = 'granted'
        else this.contactsState = 'granted'
      },
    }
  }

  private perms(): CallsWrappedPermissions {
    return { callLog: this.state, contacts: this.contactsState }
  }

  async checkPermissions() {
    return this.perms()
  }

  async requestPermissions(options?: { permissions: ('callLog' | 'contacts')[] }) {
    const wanted = options?.permissions ?? ['callLog', 'contacts']
    window.__cwMock!.requests++
    window.__cwMock!.requested.push([...wanted])
    // Wie bei Android: dauerhaft abgelehnte Berechtigungen zeigen keinen Dialog mehr
    if (wanted.includes('callLog') && this.state !== 'granted') this.state = this.state === 'denied' ? 'denied' : answer(param('perm'))
    if (wanted.includes('contacts') && this.contactsState !== 'granted')
      this.contactsState = this.contactsState === 'denied' ? 'denied' : answer(param('contacts') ?? param('perm'))
    return this.perms()
  }

  async getContacts({ numbers }: { numbers: string[] }) {
    if (this.contactsState !== 'granted') throw this.unavailable('Kein Zugriff auf die Kontakte.')
    window.__cwMock!.lookedUp = [...numbers]
    const byNumber = new Map<string, string>()
    for (const r of generateDemoRecords()) if (r.number && r.name) byNumber.set(r.number, r.name)
    const ids = new Map<string, number>()
    const contacts: NativeContact[] = []
    for (const number of numbers) {
      const name = byNumber.get(number)
      if (!name) continue
      if (!ids.has(name)) ids.set(name, ids.size + 1)
      const colors = PHOTOS[name]
      contacts.push({ number, contactId: ids.get(name)!, name, ...(colors ? { photo: silhouette(colors) } : {}) })
    }
    return { contacts }
  }

  private ensure() {
    if (this.state !== 'granted') throw this.unavailable('Kein Zugriff auf den Anrufverlauf.')
  }

  async countCalls(o: { from: number; to: number }) {
    return { count: (await this.getCalls(o)).calls.length }
  }

  async getCalls({ from, to }: { from: number; to: number }) {
    this.ensure()
    const calls: NativeCall[] = generateDemoRecords()
      .filter((r) => r.timestamp >= from && r.timestamp < to)
      .map((r) => ({ date: r.timestamp, duration: r.duration, type: TYPE[r.direction], number: r.number, name: r.name, presentation: r.number ? 1 : 2 }))
    return { calls }
  }

  async openSettings() {
    window.__cwMock!.settings++
  }

  async openUrl({ url }: { url: string }) {
    window.open(url, '_blank', 'noopener')
  }

  async writeShareFile({ data, filename }: { data: string; filename: string }) {
    const path = `/cache/shared/${filename}`
    this.files.set(path, data)
    return { path }
  }

  async share(o: { paths: string[]; text?: string; target?: string }) {
    window.__cwMock!.shared.push(o)
    return { direct: !!o.target }
  }

  async installedApps() {
    return { installed: ['com.instagram.android', 'com.whatsapp'] }
  }

  async saveToGallery({ path }: { path: string }) {
    window.__cwMock!.saved.push(path)
    return { uri: `content://media/external/images/${encodeURIComponent(path)}` }
  }
}
