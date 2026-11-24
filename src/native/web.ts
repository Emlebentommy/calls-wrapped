import { WebPlugin, type PermissionState } from '@capacitor/core'
import { generateDemoRecords } from '../lib/demo'
import type { CallsWrappedPlugin, NativeCall } from './plugin'

/**
 * Simulation des nativen Plugins für Browser-Tests der Android-Oberfläche.
 * Verhalten per URL steuerbar:
 *   ?perm=granted  Berechtigung liegt schon vor
 *   ?perm=denied   Nutzer lehnt im Systemdialog dauerhaft ab
 *   ?perm=blocked  wurde schon früher dauerhaft abgelehnt
 */
const TYPE: Record<string, number> = { incoming: 1, outgoing: 2, missed: 3, voicemail: 4, rejected: 5, blocked: 6, unknown: 0 }

declare global {
  interface Window {
    __cwMock?: { shared: { paths: string[]; target?: string; text?: string }[]; saved: string[]; requests: number }
  }
}

export class CallsWrappedWeb extends WebPlugin implements CallsWrappedPlugin {
  private state: PermissionState
  private files = new Map<string, string>()

  constructor() {
    super()
    const p = new URLSearchParams(location.search).get('perm')
    this.state = p === 'granted' ? 'granted' : p === 'blocked' ? 'denied' : 'prompt'
    window.__cwMock = { shared: [], saved: [], requests: 0 }
  }

  async checkPermissions() {
    return { callLog: this.state }
  }

  async requestPermissions() {
    window.__cwMock!.requests++
    const p = new URLSearchParams(location.search).get('perm')
    this.state = p === 'denied' || p === 'blocked' ? 'denied' : 'granted'
    return { callLog: this.state }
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

  async openSettings() {}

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
