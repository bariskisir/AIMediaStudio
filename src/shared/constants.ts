export const APP_LOCALES = ['en', 'tr', 'de', 'fr', 'pt', 'zh', 'es', 'ru', 'ja', 'ko'] as const
export const THEME_MODES = ['system', 'light', 'dark'] as const
export const RESOLVED_THEMES = ['light', 'dark'] as const
export const ACCENT_COLORS = [
  'default',
  'orange',
  'bark',
  'sage',
  'olive',
  'viridian',
  'prussian-green',
  'blue',
  'purple',
  'magenta',
  'red',
] as const
export const TIME_FORMATS = ['24-hour', '12-hour'] as const
export const TRAY_ICON_PRESETS = ['default', 'bluetooth', 'weather'] as const
export const LOG_LEVELS = ['error', 'warn', 'info', 'debug', 'verbose'] as const
export const GENERATION_STATUSES = [
  'submitting',
  'pending',
  'in_progress',
  'completed',
  'failed',
  'cancelled',
  'expired',
] as const
export const PAGE_ZOOM_LIMITS = { min: 0.5, max: 2, step: 0.1, default: 1 } as const
export const WINDOW_OPACITY_LIMITS = { min: 0.1, max: 1, step: 0.1, default: 1 } as const
export const SIDEBAR_WIDTH_LIMITS = { min: 180, max: 420, default: 232 } as const
export const WORKSPACE_INPUT_PERCENT_LIMITS = { min: 25, max: 75, step: 2, default: 40 } as const
