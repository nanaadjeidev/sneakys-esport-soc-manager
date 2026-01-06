// Homepage Theme Configuration
// Customize these colors to change the look of the homepage

export const homeTheme = {
  // Background colors
  background: {
    primary: '#0f0f17',      // Deep dark blue-black
    secondary: '#1a1a28',    // Slightly lighter for cards
    tertiary: '#252535',     // Even lighter for hover states
    gradient: {
      from: '#0f0f17',
      to: '#1a1a2e',
    },
  },

  // Particle system colors
  particles: {
    color: '#6366f1',         // Modern indigo
    lineColor: '#6366f1',     // Connection line color
    lineOpacity: 0.2,         // Subtle line opacity
    glowColor: '#6366f1',     // Glow effect color
  },

  // Grid background settings
  grid: {
    size: 50,                 // Grid cell size in pixels
    lineWidth: 1,             // Grid line width
    opacity: 0.1,             // Grid line opacity (0-1)
    showDots: false,           // Show dots at grid intersections
    parallaxSpeed: 0.5,       // Parallax scroll speed (0 = no movement, 1 = moves with scroll)
  },

  // Parallax settings
  parallax: {
    particles: 0.3,           // Particle parallax speed
    grid: 0.5,                // Grid parallax speed
  },

  // Button colors
  buttons: {
    discord: {
      background: '#5865F2',   // Discord brand blue
      hover: '#4752C4',
      text: '#ffffff',
    },
    primary: {
      background: '#6366f1',   // Modern indigo
      hover: '#4f46e5',
      text: '#ffffff',
    },
    secondary: {
      background: 'transparent',
      border: '#6366f1',
      hover: '#6366f1',
      text: '#6366f1',
      textHover: '#ffffff',
    },
  },

  // Text colors
  text: {
    primary: '#ffffff',
    secondary: '#a1a1aa',     // Neutral gray
    accent: '#6366f1',        // Indigo accent
    muted: '#71717a',         // Muted gray
  },

  // Accent colors
  accents: {
    primary: '#6366f1',       // Indigo
    secondary: '#8b5cf6',     // Purple
    tertiary: '#06b6d4',      // Cyan
  },
};

export default homeTheme;
