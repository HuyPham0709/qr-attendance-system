export type Theme = 'light' | 'dark'

export function initialTheme(): Theme {
  const saved = localStorage.getItem('venue-signal-theme')
  return saved === 'light' || saved === 'dark'
    ? saved
    : window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
  document.documentElement.style.colorScheme = theme
  localStorage.setItem('venue-signal-theme', theme)
}
