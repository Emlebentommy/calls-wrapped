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

export interface CallsWrappedPlugin {
  checkPermissions(): Promise<{ callLog: PermissionState }>
  requestPermissions(options?: { permissions: 'callLog'[] }): Promise<{ callLog: PermissionState }>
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
export const CallsWrapped = registerPlugin<CallsWrappedPlugin>('CallsWrapped', {
  web: () => import('./web').then((m) => new m.CallsWrappedWeb()),
})
