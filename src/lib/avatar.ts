/** L'iniziale maiuscola del nome, «?» se manca. */
export const initialOf = (name?: string): string => (Array.from(name?.trim() ?? '')[0] ?? '?').toUpperCase()

/** Vero se sul colore (#rrggbb) il bianco non arriva a un contrasto di 3:1: lì il testo va scuro. */
export function isLightColor(hex: string): boolean {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) < 3
}
