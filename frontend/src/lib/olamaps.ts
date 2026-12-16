export type OlaMapStyle = 'light' | 'dark' | 'satellite';

export const OLA_MAPS_ATTRIBUTION =
  '&copy; <a href="https://maps.olacabs.com" target="_blank" rel="noopener noreferrer">Ola Maps</a> | SafarAI Intelligence';

export const FALLBACK_MAP_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

/**
 * High-reliability backup tile URL (CartoDB Positron for light, Dark Matter for dark).
 */
export function getFallbackTileUrl(style: OlaMapStyle = 'light'): string {
  if (style === 'dark') {
    return 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';
  }
  return 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';
}
