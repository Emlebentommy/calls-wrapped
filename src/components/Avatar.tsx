import { hashString } from '../lib/share/canvas'
import { initials } from '../lib/phone'

export function avatarGradient(seed: string): string {
  const hue = hashString(seed) % 360
  return `linear-gradient(135deg, hsl(${hue} 95% 62%), hsl(${(hue + 50) % 360} 90% 52%))`
}

export function Avatar({
  name,
  seed,
  size = 40,
  label,
  photo,
}: {
  name: string
  seed: string
  size?: number | string
  label?: string
  /** Profilbild aus den Kontakten (data:-URL) – ersetzt die Initialen */
  photo?: string
}) {
  const sizeVar = typeof size === 'number' ? `${size}px` : size
  if (photo) {
    return (
      <span className="avatar has-photo" aria-hidden style={{ ['--size' as string]: sizeVar, background: avatarGradient(seed) }}>
        <img src={photo} alt="" draggable={false} />
      </span>
    )
  }
  return (
    <span className="avatar" aria-hidden style={{ ['--size' as string]: sizeVar, background: avatarGradient(seed) }}>
      {label ?? initials(name)}
    </span>
  )
}
