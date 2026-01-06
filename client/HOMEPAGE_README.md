# SneakyUniHub Homepage

## Overview

The homepage features an interactive particle background with floating points that connect to each other, creating a dynamic and engaging visual experience. The page is fully SEO-optimized and includes all necessary meta tags for social media sharing.

## Features

### 🎨 Layered Background System
**Grid Background:**
- **Subtle grid pattern** for a professional tech aesthetic
- **Dot intersections** at grid crossings for visual depth
- **Radial fade** for a 3D depth effect
- **Fully customizable** grid size, opacity, and style

**Particle Background:**
- **Floating particles** that move across the screen
- **Dynamic connections** that form between nearby particles
- **Mouse interaction** - particles connect to the cursor when nearby
- **Customizable colors** for particles, connections, and glow effects
- **Smooth animations** with optimized performance

### 🔘 Navigation Buttons
1. **Sign in with Discord** - Discord OAuth integration ready
2. **View Registered Universities** - Browse all participating universities
3. **Go to Your University Page** - Direct access for signed-in users (shown only when authenticated)

### 📱 Responsive Design
- Fully responsive across all device sizes
- Mobile-first approach
- Smooth transitions and hover effects
- Optimized for performance

### 🔍 SEO Optimization
The homepage includes comprehensive SEO meta tags:
- Primary meta tags (title, description, keywords)
- Open Graph tags for Facebook sharing
- Twitter Card tags
- Schema.org JSON-LD structured data
- Canonical URL
- Theme color
- Robots meta tags

## Customizing Colors

All colors can be customized in `/src/config/homeTheme.js`:

```javascript
export const homeTheme = {
  // Background colors
  background: {
    primary: '#0a0a0f',      // Main dark background
    secondary: '#12121a',    // Slightly lighter for cards/sections
    gradient: {
      from: '#0a0a0f',
      to: '#1a1a2e',
    },
  },

  // Particle system colors
  particles: {
    color: '#4a90e2',         // Particle/dot color
    lineColor: '#4a90e2',     // Connection line color
    lineOpacity: 0.3,         // Line opacity (0-1)
    glowColor: '#4a90e2',     // Glow effect color
  },

  // Grid background settings
  grid: {
    size: 50,                 // Grid cell size in pixels
    lineWidth: 1,             // Grid line width
    opacity: 0.15,            // Grid line opacity (0-1)
    showDots: true,           // Show dots at grid intersections
  },

  // Button colors
  buttons: {
    discord: {
      background: '#5865F2',   // Discord brand blue
      hover: '#4752C4',
      text: '#ffffff',
    },
    primary: {
      background: '#4a90e2',
      hover: '#357abd',
      text: '#ffffff',
    },
    secondary: {
      background: 'transparent',
      border: '#4a90e2',
      hover: '#4a90e2',
      text: '#4a90e2',
      textHover: '#ffffff',
    },
  },

  // Text colors
  text: {
    primary: '#ffffff',
    secondary: '#a0a0b0',
    accent: '#4a90e2',
    muted: '#606070',
  },

  // Accent colors
  accents: {
    primary: '#4a90e2',
    secondary: '#e24a90',
    tertiary: '#90e24a',
  },
};
```

### Quick Color Changes

**For a different theme, try these presets:**

#### Purple Theme
```javascript
particles: { color: '#9b59b6', lineColor: '#9b59b6', glowColor: '#9b59b6' }
accents: { primary: '#9b59b6' }
buttons.primary: { background: '#9b59b6', hover: '#7d3c98' }
```

#### Green Theme
```javascript
particles: { color: '#2ecc71', lineColor: '#2ecc71', glowColor: '#2ecc71' }
accents: { primary: '#2ecc71' }
buttons.primary: { background: '#2ecc71', hover: '#27ae60' }
```

#### Red Theme
```javascript
particles: { color: '#e74c3c', lineColor: '#e74c3c', glowColor: '#e74c3c' }
accents: { primary: '#e74c3c' }
buttons.primary: { background: '#e74c3c', hover: '#c0392b' }
```

## Particle System Configuration

You can adjust particle behavior in the `Homepage.jsx` component:

```jsx
<ParticleBackground
  particleCount={80}           // Number of particles (default: 80)
  particleSpeed={0.3}          // Speed of particle movement (default: 0.3)
  connectionDistance={150}     // Distance for particle connections (default: 150)
  particleSize={2}             // Size of each particle (default: 2)
/>
```

### Recommended Settings

**Minimal Effect:**
```jsx
particleCount={40}
particleSpeed={0.2}
connectionDistance={100}
```

**Intense Effect:**
```jsx
particleCount={150}
particleSpeed={0.5}
connectionDistance={200}
```

**Static (slow):**
```jsx
particleCount={60}
particleSpeed={0.1}
connectionDistance={120}
```

## File Structure

```
client/src/
├── components/
│   ├── Homepage.jsx              # Main homepage component
│   ├── ParticleBackground.jsx    # Particle animation component
│   └── UniversitiesPage.jsx      # Universities listing page
├── config/
│   └── homeTheme.js              # Color theme configuration
└── App.jsx                       # Main app with routing
```

## Running the Homepage

```bash
# Navigate to client directory
cd client

# Install dependencies (if not already installed)
npm install

# Start development server
npm run dev

# Visit http://localhost:5173/
```

## Routes

- `/` - Homepage with particle background
- `/universities` - List of registered universities
- `/trials` - Trials management page
- `/university` - User's university page (when signed in)

## Implementing Discord OAuth

To implement Discord login, update the `handleDiscordLogin` function in `Homepage.jsx`:

```javascript
const handleDiscordLogin = () => {
  const discordClientId = 'YOUR_DISCORD_CLIENT_ID';
  const redirectUri = encodeURIComponent('http://localhost:5173/auth/callback');
  const scope = encodeURIComponent('identify email guilds');

  window.location.href = `https://discord.com/api/oauth2/authorize?client_id=${discordClientId}&redirect_uri=${redirectUri}&response_type=code&scope=${scope}`;
};
```

## Performance Optimization

The particle system is optimized for performance:
- Uses `requestAnimationFrame` for smooth 60fps animations
- Canvas-based rendering for efficient graphics
- Particle connections calculated only for nearby particles
- Mouse interaction limited to connection distance

## Browser Compatibility

The homepage is compatible with all modern browsers:
- Chrome/Edge (latest)
- Firefox (latest)
- Safari (latest)
- Mobile browsers (iOS Safari, Chrome Mobile)

## Accessibility

- Semantic HTML structure
- ARIA labels where appropriate
- Keyboard navigation support
- High contrast text for readability
- Responsive touch targets for mobile

## Next Steps

1. **Add Discord OAuth** - Implement authentication flow
2. **Connect to Database** - Load universities from PostgreSQL
3. **User Dashboard** - Create personalized university pages
4. **Analytics** - Add tracking for user behavior
5. **Social Sharing** - Create OG images for better social media previews

## Support

For issues or questions about the homepage, check the main project README or open an issue on GitHub.
