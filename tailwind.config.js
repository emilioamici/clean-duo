// Le classi leggono i token di Material 3 (src/theme): `bg-primary`, `text-on-surface`, `rounded-lg`, `text-title-large`…
const color = (role) => `color-mix(in srgb, var(--md-sys-color-${role}) calc(<alpha-value> * 100%), transparent)`
const ROLES = [
  'primary', 'on-primary', 'primary-container', 'on-primary-container', 'inverse-primary',
  'secondary', 'on-secondary', 'secondary-container', 'on-secondary-container',
  'tertiary', 'on-tertiary', 'tertiary-container', 'on-tertiary-container',
  'error', 'on-error', 'error-container', 'on-error-container',
  'success', 'on-success', 'success-container', 'on-success-container', 'warning',
  'surface', 'surface-dim', 'surface-bright',
  'surface-container-lowest', 'surface-container-low', 'surface-container', 'surface-container-high', 'surface-container-highest',
  'on-surface', 'on-surface-variant', 'inverse-surface', 'inverse-on-surface',
  'outline', 'outline-variant', 'shadow', 'scrim',
]
const shape = (name) => `var(--md-sys-shape-corner-${name})`
const type = (size, line, tracking, weight) => [`${size / 16}rem`, { lineHeight: `${line / 16}rem`, letterSpacing: `${tracking / 16}rem`, fontWeight: String(weight) }]
const ease = (name) => `var(--md-sys-motion-easing-${name})`

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    // finestre M3: compatta < 600, media 600–839, espansa 840–1199, grande da 1200
    screens: { md: '600px', lg: '840px', xl: '1200px' },
    colors: { transparent: 'transparent', current: 'currentColor', 'on-custom': 'var(--app-color-on-custom)', 'on-custom-light': 'var(--app-color-on-custom-light)', ...Object.fromEntries(ROLES.map((r) => [r, color(r)])) },
    borderRadius: { none: shape('none'), xs: shape('extra-small'), sm: shape('small'), md: shape('medium'), lg: shape('large'), xl: shape('extra-large'), full: shape('full') },
    boxShadow: { none: 'none', 1: 'var(--md-sys-elevation-1)', 2: 'var(--md-sys-elevation-2)', 3: 'var(--md-sys-elevation-3)' },
    fontSize: {
      'display-large': type(57, 64, -0.25, 400), 'display-medium': type(45, 52, 0, 400), 'display-small': type(36, 44, 0, 400),
      'headline-large': type(32, 40, 0, 400), 'headline-medium': type(28, 36, 0, 400), 'headline-small': type(24, 32, 0, 400),
      'title-large': type(22, 28, 0, 400), 'title-medium': type(16, 24, 0.15, 500), 'title-small': type(14, 20, 0.1, 500),
      'body-large': type(16, 24, 0.5, 400), 'body-medium': type(14, 20, 0.25, 400), 'body-small': type(12, 16, 0.4, 400),
      'label-large': type(14, 20, 0.1, 500), 'label-medium': type(12, 16, 0.5, 500), 'label-small': type(11, 16, 0.5, 500),
    },
    extend: {
      fontFamily: { sans: ['var(--md-ref-typeface-plain)'] },
      transitionTimingFunction: { emphasized: ease('emphasized'), 'emphasized-decelerate': ease('emphasized-decelerate'), 'emphasized-accelerate': ease('emphasized-accelerate'), standard: ease('standard'), DEFAULT: ease('standard') },
      transitionDuration: { short: 'var(--md-sys-motion-duration-short)', medium: 'var(--md-sys-motion-duration-medium)', long: 'var(--md-sys-motion-duration-long)', DEFAULT: 'var(--md-sys-motion-duration-short)' },
    },
  },
  plugins: [],
}
