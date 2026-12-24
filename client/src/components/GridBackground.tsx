import React, { useEffect, useState } from 'react';
import homeTheme from '../config/homeTheme';

interface GridBackgroundProps {
  gridSize?: number;
  lineWidth?: number;
  opacity?: number;
  showDots?: boolean;
  parallaxSpeed?: number;
}

const GridBackground: React.FC<GridBackgroundProps> = ({
  gridSize = 50,
  lineWidth = 1,
  showDots = true,
  parallaxSpeed = 0.5
}) => {
  const [scrollY, setScrollY] = useState(0);

  useEffect(() => {
    const handleScroll = () => {
      setScrollY(window.scrollY);
    };

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const parallaxOffset = -scrollY * parallaxSpeed;

  return (
    <div
      className="fixed inset-0 pointer-events-none overflow-hidden"
      style={{
        zIndex: 2, // Above particles
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100vw',
          height: '300vh', // Extended height for parallax scrolling
          transform: `translateY(${parallaxOffset}px)`,
          willChange: 'transform',
        }}
      >
        {/* Simple grid using CSS background */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            backgroundImage: `
              linear-gradient(to bottom, ${homeTheme.accents.primary} ${lineWidth}px, transparent ${lineWidth}px),
              linear-gradient(to right, ${homeTheme.accents.primary} ${lineWidth}px, transparent ${lineWidth}px)
            `,
            backgroundSize: `${gridSize}px ${gridSize}px`,
            backgroundPosition: '0 0',
            opacity: 0.25,
          }}
        />

        {/* Dots at grid intersections */}
        {showDots && (
          <div
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              height: '100%',
              backgroundImage: `radial-gradient(circle at center, ${homeTheme.accents.primary} 2px, transparent 2px)`,
              backgroundSize: `${gridSize}px ${gridSize}px`,
              backgroundPosition: '0 0',
              opacity: 0.35,
            }}
          />
        )}

        {/* Fade overlay */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            background: `radial-gradient(ellipse at center, transparent 30%, ${homeTheme.background.primary} 100%)`,
          }}
        />
      </div>
    </div>
  );
};

export default GridBackground;
