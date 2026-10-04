// Theme configuration for the application
// Supports light and dark modes with consistent colour tokens

export type ThemeMode = 'light' | 'dark';

export interface ThemeColors {
  // Background colours
  bgPrimary: string;
  bgSecondary: string;
  bgTertiary: string;
  bgGradientFrom: string;
  bgGradientVia: string;
  bgGradientTo: string;

  // Surface colours (cards, panels)
  surface: string;
  surfaceHover: string;
  surfaceActive: string;

  // Border colours
  border: string;
  borderLight: string;
  borderStrong: string;

  // Text colours
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textOnAccent: string;

  // Accent colours
  accentPrimary: string;
  accentSecondary: string;
  accentHover: string;

  // Status colours (same across themes)
  success: string;
  warning: string;
  error: string;
  info: string;

  // Team colours
  teamBlue: string;
  teamOrange: string;
  teamPurple: string;
}

export const themes: Record<ThemeMode, ThemeColors> = {
  dark: {
    // Dark mode - purple/turquoise modern theme
    bgPrimary: 'from-slate-900 via-slate-900 to-slate-900',
    bgSecondary: 'bg-slate-800/50',
    bgTertiary: 'bg-slate-700/80',
    bgGradientFrom: 'from-purple-900/50',
    bgGradientVia: 'via-slate-800',
    bgGradientTo: 'to-cyan-900/50',

    surface: 'bg-slate-800/50',
    surfaceHover: 'hover:bg-slate-700/70',
    surfaceActive: 'bg-slate-700/50',

    border: 'border-purple-500/20',
    borderLight: 'border-purple-400/10',
    borderStrong: 'border-cyan-500/30',

    textPrimary: 'text-white',
    textSecondary: 'text-slate-200',
    textMuted: 'text-slate-400',
    textOnAccent: 'text-white',

    accentPrimary: 'bg-purple-600',
    accentSecondary: 'bg-cyan-500',
    accentHover: 'hover:bg-purple-700',

    success: 'text-emerald-400',
    warning: 'text-amber-400',
    error: 'text-rose-400',
    info: 'text-cyan-400',

    teamBlue: 'cyan',
    teamOrange: 'purple',
    teamPurple: 'fuchsia',
  },

  light: {
    // Light mode
    bgPrimary: 'from-slate-50 via-slate-100 to-slate-50',
    bgSecondary: 'bg-white/80',
    bgTertiary: 'bg-slate-100/80',
    bgGradientFrom: 'from-slate-200',
    bgGradientVia: 'via-slate-100',
    bgGradientTo: 'to-slate-200',

    surface: 'bg-white/80',
    surfaceHover: 'hover:bg-slate-100',
    surfaceActive: 'bg-slate-100/50',

    border: 'border-slate-300',
    borderLight: 'border-slate-200/80',
    borderStrong: 'border-slate-400',

    textPrimary: 'text-slate-900',
    textSecondary: 'text-slate-700',
    textMuted: 'text-slate-500',
    textOnAccent: 'text-white',

    accentPrimary: 'bg-blue-600',
    accentSecondary: 'bg-purple-600',
    accentHover: 'hover:bg-blue-700',

    success: 'text-green-600',
    warning: 'text-yellow-600',
    error: 'text-red-600',
    info: 'text-blue-600',

    teamBlue: 'blue',
    teamOrange: 'orange',
    teamPurple: 'purple',
  },
};

// Helper function to get theme classes
export function getTheme(mode: ThemeMode): ThemeColors {
  return themes[mode];
}
