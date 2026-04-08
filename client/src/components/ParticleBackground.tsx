import React, { useEffect, useRef, useState } from 'react';
import { useTheme } from '../contexts/ThemeContext';

interface ParticleBackgroundProps {
  particleCount?: number;
  particleSpeed?: number;
  connectionDistance?: number;
  particleSize?: number;
  parallaxSpeed?: number;
}

interface ThemeColors {
  particleColor: string;
  glowColor: string;
  lineColor: string;
  lineOpacity: number;
}

interface MousePosition {
  x: number | null;
  y: number | null;
}

const ParticleBackground: React.FC<ParticleBackgroundProps> = ({
  particleCount = 80,
  particleSpeed = 0.3,
  connectionDistance = 150,
  particleSize = 2,
  parallaxSpeed = 0.3,
}) => {
  const { mode } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<Particle[]>([]);
  const mouseRef = useRef<MousePosition>({ x: null, y: null });
  const themeColorsRef = useRef<ThemeColors>({
    particleColor: '#6366f1',
    glowColor: '#6366f1',
    lineColor: '#6366f1',
    lineOpacity: 0.2,
  });
  const [scrollY, setScrollY] = useState(0);

  // Particle class
  class Particle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    size: number;
    canvasWidth: number;
    canvasHeight: number;

    constructor(canvasWidth: number, canvasHeight: number) {
      this.canvasWidth = canvasWidth;
      this.canvasHeight = canvasHeight;
      this.x = Math.random() * canvasWidth;
      this.y = Math.random() * canvasHeight;
      this.vx = (Math.random() - 0.5) * particleSpeed;
      this.vy = (Math.random() - 0.5) * particleSpeed;
      this.size = particleSize;
    }

    update() {
      this.x += this.vx;
      this.y += this.vy;

      // Bounce off edges
      if (this.x < 0 || this.x > this.canvasWidth) this.vx *= -1;
      if (this.y < 0 || this.y > this.canvasHeight) this.vy *= -1;

      // Keep within bounds
      this.x = Math.max(0, Math.min(this.canvasWidth, this.x));
      this.y = Math.max(0, Math.min(this.canvasHeight, this.y));
    }

    draw(ctx: CanvasRenderingContext2D) {
      const { particleColor, glowColor } = themeColorsRef.current;
      ctx.shadowBlur = 20;
      ctx.shadowColor = glowColor;
      ctx.fillStyle = particleColor;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Keep theme colours in a ref so the canvas loop always reads the latest
  // without needing to restart the animation
  useEffect(() => {
    if (mode === 'light') {
      themeColorsRef.current = {
        particleColor: '#1e293b',
        glowColor:     '#475569',
        lineColor:     '#1e293b',
        lineOpacity:   0.15,
      };
    } else {
      themeColorsRef.current = {
        particleColor: '#6366f1',
        glowColor:     '#6366f1',
        lineColor:     '#6366f1',
        lineOpacity:   0.2,
      };
    }
  }, [mode]);

  // Scroll effect
  useEffect(() => {
    const handleScroll = () => {
      setScrollY(window.scrollY);
    };

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;

    // Set canvas size
    const resizeCanvas = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      initParticles(); // Re-init on resize to ensure particles are within bounds
    };
    
    // Initialize particles
    const initParticles = () => {
      particlesRef.current = [];
      for (let i = 0; i < particleCount; i++) {
        particlesRef.current.push(new Particle(canvas.width, canvas.height));
      }
    };

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    // Draw connections between particles
    const drawConnections = () => {
      const particles = particlesRef.current;

      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const distance = Math.sqrt(dx * dx + dy * dy);

          if (distance < connectionDistance) {
            const { lineColor, lineOpacity } = themeColorsRef.current;
            const opacity = (1 - distance / connectionDistance) * lineOpacity * 2.5;
            ctx.strokeStyle = `${lineColor}${Math.floor(opacity * 255).toString(16).padStart(2, '0')}`;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.stroke();
          }
        }

        // Connect to mouse if nearby
        if (mouseRef.current.x !== null && mouseRef.current.y !== null) {
          const dx = particles[i].x - mouseRef.current.x;
          const dy = particles[i].y - mouseRef.current.y;
          const distance = Math.sqrt(dx * dx + dy * dy);

          if (distance < connectionDistance * 1.5) {
            const { lineColor, lineOpacity } = themeColorsRef.current;
            const opacity = (1 - distance / (connectionDistance * 1.5)) * lineOpacity * 3;
            ctx.strokeStyle = `${lineColor}${Math.floor(opacity * 255).toString(16).padStart(2, '0')}`;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(mouseRef.current.x, mouseRef.current.y);
            ctx.stroke();
          }
        }
      }
    };

    // Animation loop
    const animate = () => {
      // Clear canvas
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.shadowBlur = 0;

      // Update and draw particles
      particlesRef.current.forEach(particle => {
        particle.update();
        particle.draw(ctx);
      });

      // Draw connections
      drawConnections();

      animationFrameId = requestAnimationFrame(animate);
    };
    animate();

    // Mouse move handler — listen on window so it works even when
    // the canvas is behind other elements (e.g. hero text, navbar)
    const handleMouseMove = (e: MouseEvent) => {
      mouseRef.current.x = e.clientX;
      mouseRef.current.y = e.clientY;
    };

    const handleMouseLeave = () => {
      mouseRef.current.x = null;
      mouseRef.current.y = null;
    };

    window.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseleave', handleMouseLeave);

    // Cleanup
    return () => {
      window.removeEventListener('resize', resizeCanvas);
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
      cancelAnimationFrame(animationFrameId);
    };
  }, [particleCount, particleSpeed, connectionDistance, particleSize]);

  const parallaxOffset = -scrollY * parallaxSpeed; // Negative for natural scrolling

  return (
    <div
      className="fixed inset-0 pointer-events-none overflow-hidden"
      style={{
        zIndex: 1,
      }}
    >
      {/* Background - extends for parallax, adapts to current theme */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100vw',
          height: '300vh',
          transform: `translateY(${parallaxOffset}px)`,
          willChange: 'transform',
          backgroundColor: 'var(--bg-primary)',
        }}
      />

      {/* Canvas - viewport sized for sharp rendering */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100vw',
          height: '100vh',
          transform: `translateY(${parallaxOffset}px)`,
          willChange: 'transform',
        }}
      >
        <canvas
          ref={canvasRef}
          className="pointer-events-auto"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
          }}
        />
      </div>
    </div>
  );
};

export default ParticleBackground;
