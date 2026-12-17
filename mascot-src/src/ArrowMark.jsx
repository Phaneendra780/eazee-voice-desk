// The placeora mark: an ink tile with a coral "p" whose bowl is a location-pin ring (place + ora).
// One flat SVG, used everywhere (sidebar, login, blog). Mascot3D re-exports it as PlaceoraMark3D,
// so older imports keep working. The `flat`, `bars` and `arrow` props are accepted and ignored.
import React from 'react'

export const PLACEORA_MARK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<rect width="64" height="64" rx="16" fill="#11141B"/>
<rect x="19" y="16" width="8" height="36" rx="4" fill="#FF5B3A"/>
<circle cx="35" cy="28" r="10" fill="none" stroke="#FF5B3A" stroke-width="8"/>
<circle cx="35" cy="28" r="3" fill="#F4F1EA"/>
</svg>`

export default function ArrowMark({ size = 42, className = '' }) {
  return (
    <span className={className} role="img" aria-label="placeora"
      style={{ display: 'inline-block', width: size, height: size, flex: 'none', lineHeight: 0 }}
      dangerouslySetInnerHTML={{ __html: PLACEORA_MARK_SVG }} />
  )
}
