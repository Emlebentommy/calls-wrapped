import { registerPlugin, type PermissionState } from '@capacitor/core'

/** Ein Eintrag aus dem Android-Anrufverlauf (so, wie das native Plugin ihn liefert). */
export interface NativeCall {
  /** Startzeit in ms */
  date: number
  /** Dauer in Sekunden */
  duration: number
  /** CallLog.Calls.TYPE (1 = eingehend, 2 = ausgehend, 3 = verpasst, …) */
  type: number
  number: string
  name?: string
  presentation?: number
}

/** Ein gespeicherter Kontakt zu einer Nummer aus dem Anrufverlauf. */
export interface NativeContact {
  number: string
  contactId: number
  name?: string
  /** Profilbild als data:-URL (quadratisch, 256 px) */
  photo?: string
}

export interface CallsWrappedPermissions {
  callLog: PermissionState
  contacts: PermissionState
}

export interface CallsWrappedPlugin {
  checkPermissions(): Promise<CallsWrappedPermissions>
  requestPermissions(options?: { permissions: ('callLog' | 'contacts')[] }): Promise<CallsWrappedPermissions>
  getContacts(options: { numbers: string[] }): Promise<{ contacts: NativeContact[] }>
  countCalls(options: { from: number; to: number }): Promise<{ count: number }>
  getCalls(options: { from: number; to: number }): Promise<{ calls: NativeCall[] }>
  openSettings(): Promise<void>
  openUrl(options: { url: string }): Promise<void>
  writeShareFile(options: { data: string; filename: string }): Promise<{ path: string }>
  share(options: { paths: string[]; text?: string; title?: string; target?: string }): Promise<{ direct: boolean }>
  installedApps(): Promise<{ installed: string[] }>
  saveToGallery(options: { path: string }): Promise<{ uri: string }>
}

/**
 * Natives Plugin der Android-App. Im Browser (Entwicklung, Tests) springt eine
 * Simulation mit erfundenen Anrufen ein.
 */
// Nur eine Instanz der Browser-Simulation – Capacitor lädt sie sonst bei
// gleichzeitigen ersten Aufrufen mehrfach.
let webImpl: Promise<CallsWrappedPlugin> | undefined

export const CallsWrapped = registerPlugin<CallsWrappedPlugin>('CallsWrapped', {
  web: () => (webImpl ??= import('./web').then((m) => new m.CallsWrappedWeb())),
})
