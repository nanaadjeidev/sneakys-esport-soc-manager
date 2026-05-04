import React, { useEffect, useRef, useState } from 'react';
import { useTheme } from '../contexts/ThemeContext';

interface ParticleBackgroundProps {
  particleCount?: number;
  particleSpeed?: number;
  connectionDistance?: number;
  particleSize?: number;
  parallaxSpeed?: number;
  reducedMode?: boolean;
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

interface Ripple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  opacity: number;
}

const ParticleBackground: React.FC<ParticleBackgroundProps> = ({
  particleCount = 80,
  particleSpeed = 0.3,
  connectionDistance = 150,
  particleSize = 2,
  parallaxSpeed = 0.3,
  reducedMode = false,
}) => {
  const { mode } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<Particle[]>([]);
  const mouseRef = useRef<MousePosition>({ x: null, y: null });
  const ripplesRef = useRef<Ripple[]>([]);
  // Keep scroll position in a ref so event handlers always read the latest
  // value without needing to be re-registered on every scroll event.
  const scrollYRef = useRef(0);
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
      // Gradually damp excess speed from ripple impulses back toward natural speed
      const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
      const maxSpeed = particleSpeed * 6;
      if (speed > maxSpeed) {
        this.vx = (this.vx / speed) * maxSpeed;
        this.vy = (this.vy / speed) * maxSpeed;
      } else if (speed > particleSpeed) {
        this.vx *= 0.97;
        this.vy *= 0.97;
      }

      this.x += this.vx;
      this.y += this.vy;

      // Bounce off edges
      if (this.x < 0 || this.x > this.canvasWidth) this.vx *= -1;
      if (this.y < 0 || this.y > this.canvasHeight) this.vy *= -1;

      // Keep within bounds
      this.x = Math.max(0, Math.min(this.canvasWidth, this.x));
      this.y = Math.max(0, Math.min(this.canvasHeight, this.y));
    }

    draw(ctx: CanvasRenderingContext2D, noGlow = false) {
      const { particleColor, glowColor } = themeColorsRef.current;
      ctx.shadowBlur = noGlow ? 0 : 20;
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

  // Scroll effect - update both state (for CSS parallax) and ref (for event handlers)
  useEffect(() => {
    const handleScroll = () => {
      scrollYRef.current = window.scrollY;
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

    // Set canvas size - extend to 3× viewport height so particles populate
    // the areas revealed as parallax scrolling pulls the canvas upward.
    // We set both the bitmap dimensions AND the CSS display size explicitly
    // so they always match 1:1 (CSS percentage resolution on canvas inside
    // overflow:hidden fixed containers is unreliable).
    const resizeCanvas = () => {
      const w = window.innerWidth;
      const h = window.innerHeight * 3;
      canvas.width = w;
      canvas.height = h;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      initParticles();
    };

    // ── Hardware capability tier (computed once, doesn't change mid-session) ──
    // hardwareConcurrency: logical CPU cores - universally supported.
    // deviceMemory: bucketed RAM in GB (Chrome/Edge only; fall back to 4 if absent).
    // We take the lower of the two multipliers so a low-RAM high-core device (common
    // on Android) isn't overloaded.
    const getHardwareMultiplier = (): number => {
      const cores  = navigator.hardwareConcurrency ?? 4;
      const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;

      const coreMult   = cores  <= 2 ? 0.25 : cores  <= 4 ? 0.55 : cores  <= 8 ? 0.80 : 1.0;
      const memoryMult = memory <= 1 ? 0.25 : memory <= 2 ? 0.55 : memory <= 4 ? 0.80 : 1.0;

      return Math.min(coreMult, memoryMult);
    };
    const hardwareMult = getHardwareMultiplier();

    // Scale particle count and size down for small screens, hardware tier, and reduced mode.
    const getResponsiveParticleCount = () => {
      if (reducedMode) return Math.min(20, Math.floor(particleCount * 0.15));

      const w = window.innerWidth;
      const viewportMult =
        w < 480  ? 0.25 :
        w < 768  ? 0.45 :
        w < 1024 ? 0.65 :
        w < 1440 ? 0.85 :
        w < 1920 ? 1.0  : 1.3;

      return Math.max(5, Math.floor(particleCount * viewportMult * hardwareMult));
    };

    const getResponsiveParticleSize = () => {
      if (reducedMode) return Math.max(1, particleSize * 0.6);
      const w = window.innerWidth;
      if (w < 480) return Math.max(1, particleSize * 0.65);
      if (w < 768) return Math.max(1, particleSize * 0.8);
      return particleSize;
    };

    // Initialize particles
    const initParticles = () => {
      const count = getResponsiveParticleCount();
      const size  = getResponsiveParticleSize();
      particlesRef.current = [];
      for (let i = 0; i < count; i++) {
        const p = new Particle(canvas.width, canvas.height);
        p.size = size;
        particlesRef.current.push(p);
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

    // Draw and update ripples, applying outward impulses to nearby particles
    const updateRipples = () => {
      const { lineColor } = themeColorsRef.current;
      const waveThickness = 35;

      ripplesRef.current = ripplesRef.current.filter(r => r.opacity > 0.01);

      ripplesRef.current.forEach(ripple => {
        // Apply outward velocity to particles near the wave front
        particlesRef.current.forEach(p => {
          const dx = p.x - ripple.x;
          const dy = p.y - ripple.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const distFromWave = Math.abs(dist - ripple.radius);

          if (distFromWave < waveThickness && dist > 0) {
            const force = (1 - distFromWave / waveThickness) * 1.8 * ripple.opacity;
            p.vx += (dx / dist) * force;
            p.vy += (dy / dist) * force;
          }
        });

        // Draw the ripple ring
        ctx.shadowBlur = 0;
        ctx.strokeStyle = `${lineColor}${Math.floor(ripple.opacity * 180).toString(16).padStart(2, '0')}`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ripple.x, ripple.y, ripple.radius, 0, Math.PI * 2);
        ctx.stroke();

        // Expand and fade
        ripple.radius += 5;
        ripple.opacity -= 0.018;
      });
    };

    // Animation loop
    const animate = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.shadowBlur = 0;

      particlesRef.current.forEach(particle => {
        particle.update();
        particle.draw(ctx, reducedMode);
      });

      drawConnections();
      updateRipples();

      animationFrameId = requestAnimationFrame(animate);
    };
    animate();

    // Mouse move handler - correct for parallax offset so mouse coordinates
    // map to canvas-space rather than viewport-space.
    const handleMouseMove = (e: MouseEvent) => {
      const parallaxOffset = -scrollYRef.current * parallaxSpeed;
      mouseRef.current.x = e.clientX;
      mouseRef.current.y = e.clientY - parallaxOffset;
    };

    const handleMouseLeave = () => {
      mouseRef.current.x = null;
      mouseRef.current.y = null;
    };

    // Click handler - spawn a ripple at the corrected canvas coordinate
    const handleClick = (e: MouseEvent) => {
      const parallaxOffset = -scrollYRef.current * parallaxSpeed;
      ripplesRef.current.push({
        x: e.clientX,
        y: e.clientY - parallaxOffset,
        radius: 0,
        maxRadius: 180,
        opacity: 0.7,
      });
    };

    window.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseleave', handleMouseLeave);
    window.addEventListener('click', handleClick);

    return () => {
      window.removeEventListener('resize', resizeCanvas);
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
      window.removeEventListener('click', handleClick);
      cancelAnimationFrame(animationFrameId);
    };
  }, [particleCount, particleSpeed, connectionDistance, particleSize, parallaxSpeed, reducedMode]);

  const parallaxOffset = -scrollY * parallaxSpeed;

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

      {/* Canvas - dimensions set directly via JS in resizeCanvas, no CSS sizing needed */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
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
            display: 'block',
          }}
        />
      </div>
    </div>
  );
};

export default ParticleBackground;
