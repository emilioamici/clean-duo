/** Molle di Material 3 Expressive per Framer Motion: `spatial` per posizione e forma (può superare il bersaglio), `effects` per colore e opacità (mai). */
const spring = (stiffness: number, ratio: number) => ({ type: 'spring' as const, stiffness, damping: 2 * ratio * Math.sqrt(stiffness) })

export const SPATIAL_FAST = spring(800, 0.6)
export const SPATIAL = spring(380, 0.8)
export const EFFECTS = spring(1600, 1)

/** Curve «emphasized»: entrata e uscita. */
export const DECELERATE = [0.05, 0.7, 0.1, 1] as const
export const ACCELERATE = [0.3, 0, 0.8, 0.15] as const
