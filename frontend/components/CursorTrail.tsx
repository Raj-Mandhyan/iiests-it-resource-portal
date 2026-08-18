'use client';

import { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;     // 1.0 down to 0.0
  decay: number;    // rate of decay per frame
  size: number;
  color: string;
  type: 'ember' | 'spark';
}

export default function CursorTrail() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    // Honor prefers-reduced-motion accessibility
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mediaQuery.matches) return;

    // Gracefully disable on touch devices to prevent lag and visuals overlapping taps
    const isTouchDevice =
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      window.matchMedia('(pointer: coarse)').matches;
    if (isTouchDevice) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    // Easing core cursor coordinate tracking
    const pointer = { x: width / 2, y: height / 2 };
    const core = { x: width / 2, y: height / 2 };
    
    // Core trailing joints for plasma streak
    const joints: { x: number; y: number }[] = Array.from({ length: 6 }, () => ({
      x: width / 2,
      y: height / 2,
    }));

    let particles: Particle[] = [];
    const maxParticles = 120; // Tight pool for high performance

    let lastX = width / 2;
    let lastY = height / 2;
    let isMoving = false;
    let idleTimeout: NodeJS.Timeout | null = null;
    let hoverState = false;

    // Hover elements query listener
    const handleMouseMove = (e: MouseEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      isMoving = true;

      if (idleTimeout) clearTimeout(idleTimeout);
      idleTimeout = setTimeout(() => {
        isMoving = false;
      }, 150);

      // Check hover states on interactive controls
      const target = e.target as HTMLElement | null;
      if (target) {
        const isClickable =
          target.closest('a') ||
          target.closest('button') ||
          target.closest('input') ||
          target.closest('select') ||
          target.closest('textarea') ||
          target.closest('.group') || // Cards usually have group hover class
          window.getComputedStyle(target).cursor === 'pointer';
        
        hoverState = !!isClickable;
      }
    };

    window.addEventListener('mousemove', handleMouseMove);

    const spawnParticles = (cx: string, cy: string, velocityX: number, velocityY: number, speed: number) => {
      const px = parseFloat(cx);
      const py = parseFloat(cy);
      
      // Calculate how many to spawn based on mouse movement velocity
      const numToSpawn = Math.min(Math.ceil(speed * 0.8) + (hoverState ? 2 : 1), 5);
      
      for (let i = 0; i < numToSpawn; i++) {
        if (particles.length >= maxParticles) break;

        const isSpark = Math.random() < 0.22 || speed > 15;
        
        if (isSpark) {
          // Sparks: quick darting sparks shooting outwards
          const angle = Math.random() * Math.PI * 2;
          const sparkSpeed = Math.random() * 4.5 + 1.5;
          particles.push({
            x: px,
            y: py,
            vx: Math.cos(angle) * sparkSpeed + velocityX * 0.15,
            vy: Math.sin(angle) * sparkSpeed + velocityY * 0.15 - 0.5,
            life: 1.0,
            decay: Math.random() * 0.04 + 0.035,
            size: Math.random() * 1.5 + 0.8,
            color: '#fef08a', // Yellow-white spark core
            type: 'spark'
          });
        } else {
          // Embers: burning hot particles drifting upwards
          const angle = Math.random() * Math.PI * 2;
          const emberSpeed = Math.random() * 1.2;
          particles.push({
            x: px + (Math.random() - 0.5) * 4,
            y: py + (Math.random() - 0.5) * 4,
            vx: Math.cos(angle) * emberSpeed + velocityX * 0.08,
            vy: Math.sin(angle) * emberSpeed - (Math.random() * 1.5 + 0.5) + velocityY * 0.05,
            life: 1.0,
            decay: Math.random() * 0.025 + 0.015,
            size: Math.random() * 4.5 + 2.0,
            color: '#f97316', // Orange ember
            type: 'ember'
          });
        }
      }

      // Small burst ring of sparks on hovering interactive triggers
      if (hoverState && Math.random() < 0.15) {
        for (let a = 0; a < 6; a++) {
          if (particles.length >= maxParticles) break;
          const angle = (a / 6) * Math.PI * 2 + Math.random() * 0.3;
          particles.push({
            x: px,
            y: py,
            vx: Math.cos(angle) * 3.0,
            vy: Math.sin(angle) * 3.0 - 0.3,
            life: 0.9,
            decay: 0.05,
            size: 1.0,
            color: '#06b6d4', // Cyan electric energy sparks
            type: 'spark'
          });
        }
      }
    };

    let animationFrameId: number;

    const render = () => {
      // Additive screen blending for plasma combustion style
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'screen';

      // 1. Update Core Position with Easing
      core.x += (pointer.x - core.x) * 0.35;
      core.y += (pointer.y - core.y) * 0.35;

      // Update trailing joints
      joints[0].x = core.x;
      joints[0].y = core.y;
      for (let i = 1; i < joints.length; i++) {
        joints[i].x += (joints[i - 1].x - joints[i].x) * 0.42;
        joints[i].y += (joints[i - 1].y - joints[i].y) * 0.42;
      }

      // Calculate instantaneous speed
      const dx = core.x - lastX;
      const dy = core.y - lastY;
      const speed = Math.sqrt(dx * dx + dy * dy);
      
      lastX = core.x;
      lastY = core.y;

      // Spawn particles along the core trail if pointer moves
      if (speed > 0.45) {
        spawnParticles(core.x.toFixed(1), core.y.toFixed(1), dx, dy, speed);
      }

      // 2. Draw Ambient Heat Glow behind core
      const glowRadius = hoverState ? 45 : 24;
      const gradientGlow = ctx.createRadialGradient(core.x, core.y, 0, core.x, core.y, glowRadius);
      gradientGlow.addColorStop(0, hoverState ? 'rgba(6, 182, 212, 0.28)' : 'rgba(239, 68, 68, 0.22)');
      gradientGlow.addColorStop(0.3, hoverState ? 'rgba(99, 102, 241, 0.12)' : 'rgba(249, 115, 22, 0.08)');
      gradientGlow.addColorStop(1, 'rgba(0,0,0,0)');
      
      ctx.fillStyle = gradientGlow;
      ctx.beginPath();
      ctx.arc(core.x, core.y, glowRadius, 0, Math.PI * 2);
      ctx.fill();

      // 3. Draw Connected Plasma Fire Core Line
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // Layer 1: Crimson Wide outer glow boundary
      ctx.beginPath();
      ctx.moveTo(joints[0].x, joints[0].y);
      for (let i = 1; i < joints.length; i++) {
        ctx.lineTo(joints[i].x, joints[i].y);
      }
      ctx.strokeStyle = hoverState ? 'rgba(99, 102, 241, 0.35)' : 'rgba(220, 38, 38, 0.45)';
      ctx.lineWidth = hoverState ? 10 : 8;
      ctx.stroke();

      // Layer 2: Orange Hot mid boundary
      ctx.beginPath();
      ctx.moveTo(joints[0].x, joints[0].y);
      for (let i = 1; i < joints.length; i++) {
        ctx.lineTo(joints[i].x, joints[i].y);
      }
      ctx.strokeStyle = hoverState ? 'rgba(6, 182, 212, 0.65)' : 'rgba(249, 115, 22, 0.8)';
      ctx.lineWidth = hoverState ? 6 : 4;
      ctx.stroke();

      // Layer 3: Yellow-White Hot Inner core
      ctx.beginPath();
      ctx.moveTo(joints[0].x, joints[0].y);
      for (let i = 1; i < joints.length; i++) {
        ctx.lineTo(joints[i].x, joints[i].y);
      }
      ctx.strokeStyle = '#fffbeb';
      ctx.lineWidth = hoverState ? 2.5 : 1.5;
      ctx.stroke();

      // 4. Update and Draw Particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life -= p.decay;

        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }

        // Apply velocities and air friction/drag
        p.x += p.vx;
        p.y += p.vy;
        
        if (p.type === 'ember') {
          p.vx *= 0.94;
          p.vy *= 0.94; // Embers slow down and drift
          
          // Interpolate ember fire colors based on life span
          // 1.0 -> 0.7: Yellow-White (#fff5c0)
          // 0.7 -> 0.4: Hot Orange (#f97316)
          // 0.4 -> 0.1: Dark Crimson/Red (#991b1b)
          // 0.1 -> 0.0: Faint Smoke Gray (#334155)
          if (p.life > 0.7) {
            p.color = `rgba(254, 240, 138, ${p.life})`;
          } else if (p.life > 0.4) {
            p.color = `rgba(249, 115, 22, ${p.life})`;
          } else if (p.life > 0.15) {
            p.color = `rgba(220, 38, 38, ${p.life})`;
          } else {
            p.color = `rgba(71, 85, 105, ${p.life * 0.6})`;
          }
        } else {
          // Sparks maintain straight velocity and shrink fast
          p.vx *= 0.98;
          p.vy *= 0.98;
          if (hoverState) {
            p.color = `rgba(6, 182, 212, ${p.life})`;
          } else {
            p.color = `rgba(253, 224, 71, ${p.life})`;
          }
        }

        // Draw particle
        ctx.beginPath();
        const currentSize = Math.max(p.size * p.life, 0.1);
        ctx.arc(p.x, p.y, currentSize, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
      }

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
      if (idleTimeout) clearTimeout(idleTimeout);
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-50 mix-blend-screen"
      style={{ opacity: 0.95 }}
    />
  );
}
