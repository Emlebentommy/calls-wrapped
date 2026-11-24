import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'de.callswrapped.app',
  appName: 'Calls Wrapped',
  // Oberfläche aus dem Build „npm run build:native“
  webDir: 'dist-native',
  backgroundColor: '#0c0820',
  android: {
    allowMixedContent: false,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    SystemBars: {
      insetsHandling: 'native',
      initialViewportFitValueHint: 'cover',
      style: 'DARK',
    },
  },
}

export default config
