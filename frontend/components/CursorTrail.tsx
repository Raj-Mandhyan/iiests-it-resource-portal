'use client';

import { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  decay: number;
  size: number;
  color: string;
  type: 'ember' | 'spark';
}

const INTERACTIVE_SELECTOR =
  'a, button, input, select, textarea, [role="button"], .group, .cursor-pointer';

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

    const pointer = { x: width / 2, y: height / 2 };
    const core = { x: width / 2, y: height / 2 };

    const joints: { x: number; y: number }[] = Array.from({ length: 6 }, () => ({
      x: width / 2,
      y: height / 2,
    }));

    const particles: Particle[] = [];
    const maxParticles = 120;

    let lastX = width / 2;
    let lastY = height / 2;
    let isMoving = false;
    let hasEntered = false;
    let idleTimeout: ReturnType<typeof setTimeout> | null = null;
    let hoverState = false;
    let animationFrameId: number | null = null;
    let isRunning = false;

    const spawnParticles = (
      px: number,
      py: number,
      velocityX: number,
      velocityY: number,
      speed: number
    ) => {
      const numToSpawn = Math.min(Math.ceil(speed * 0.8) + (hoverState ? 2 : 1), 5);

      for (let i = 0; i < numToSpawn; i++) {
        if (particles.length >= maxParticles) break;

        const isSpark = Math.random() < 0.22 || speed > 15;
        if (isSpark) {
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
            color: '#fef08a',
            type: 'spark',
          });
        } else {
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
            color: '#f97316',
            type: 'ember',
          });
        }
      }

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
            color: '#06b6d4',
            type: 'spark',
          });
        }
      }
    };

    const stopLoop = () => {
      if (animationFrameId !== null) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = null;
      }
      isRunning = false;
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, width, height);
    };

    const render = () => {
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'screen';

      // 1. Update core & trailing joints
      core.x += (pointer.x - core.x) * 0.35;
      core.y += (pointer.y - core.y) * 0.35;

      joints[0].x = core.x;
      joints[0].y = core.y;
      let maxJointDelta = Math.abs(pointer.x - core.x) + Math.abs(pointer.y - core.y);
      for (let i = 1; i < joints.length; i++) {
        const jdx = joints[i - 1].x - joints[i].x;
        const jdy = joints[i - 1].y - joints[i].y;
        joints[i].x += jdx * 0.42;
        joints[i].y += jdy * 0.42;
        maxJointDelta = Math.max(maxJointDelta, Math.abs(jdx) + Math.abs(jdy));
      }

      const dx = core.x - lastX;
      const dy = core.y - lastY;
      const speed = Math.sqrt(dx * dx + dy * dy);
      lastX = core.x;
      lastY = core.y;

      if (speed > 0.45) {
        spawnParticles(core.x, core.y, dx, dy, speed);
      }

      // 2. Draw ambient glow & plasma core only while moving or settling
      if (isMoving || maxJointDelta > 0.5) {
        const glowRadius = hoverState ? 45 : 24;
        const gradientGlow = ctx.createRadialGradient(core.x, core.y, 0, core.x, core.y, glowRadius);
        gradientGlow.addColorStop(0, hoverState ? 'rgba(6, 182, 212, 0.28)' : 'rgba(239, 68, 68, 0.22)');
        gradientGlow.addColorStop(0.3, hoverState ? 'rgba(99, 102, 241, 0.12)' : 'rgba(249, 115, 22, 0.08)');
        gradientGlow.addColorStop(1, 'rgba(0,0,0,0)');

        ctx.fillStyle = gradientGlow;
        ctx.beginPath();
        ctx.arc(core.x, core.y, glowRadius, 0, Math.PI * 2);
        ctx.fill();

        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';

        ctx.beginPath();
        ctx.moveTo(joints[0].x, joints[0].y);
        for (let i = 1; i < joints.length; i++) ctx.lineTo(joints[i].x, joints[i].y);
        ctx.strokeStyle = hoverState ? 'rgba(99, 102, 241, 0.35)' : 'rgba(220, 38, 38, 0.45)';
        ctx.lineWidth = hoverState ? 10 : 8;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(joints[0].x, joints[0].y);
        for (let i = 1; i < joints.length; i++) ctx.lineTo(joints[i].x, joints[i].y);
        ctx.strokeStyle = hoverState ? 'rgba(6, 182, 212, 0.65)' : 'rgba(249, 115, 22, 0.8)';
        ctx.lineWidth = hoverState ? 6 : 4;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(joints[0].x, joints[0].y);
        for (let i = 1; i < joints.length; i++) ctx.lineTo(joints[i].x, joints[i].y);
        ctx.strokeStyle = '#fffbeb';
        ctx.lineWidth = hoverState ? 2.5 : 1.5;
        ctx.stroke();
      }

      // 3. Update and draw particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life -= p.decay;

        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }

        p.x += p.vx;
        p.y += p.vy;

        if (p.type === 'ember') {
          p.vx *= 0.94;
          p.vy *= 0.94;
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
          p.vx *= 0.98;
          p.vy *= 0.98;
          p.color = hoverState
            ? `rgba(6, 182, 212, ${p.life})`
            : `rgba(253, 224, 71, ${p.life})`;
        }

        ctx.beginPath();
        const currentSize = Math.max(p.size * p.life, 0.1);
        ctx.arc(p.x, p.y, currentSize, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
      }

      // Pause requestAnimationFrame completely once idle and all particles have dissipated
      if (!isMoving && particles.length === 0 && maxJointDelta <= 0.5) {
        stopLoop();
        return;
      }

      animationFrameId = requestAnimationFrame(render);
    };

    const startLoopIfNeeded = () => {
      if (!isRunning) {
        isRunning = true;
        animationFrameId = requestAnimationFrame(render);
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (!hasEntered) {
        hasEntered = true;
        core.x = pointer.x = lastX = e.clientX;
        core.y = pointer.y = lastY = e.clientY;
        for (const j of joints) {
          j.x = e.clientX;
          j.y = e.clientY;
        }
      } else {
        pointer.x = e.clientX;
        pointer.y = e.clientY;
      }

      isMoving = true;
      if (idleTimeout) clearTimeout(idleTimeout);
      idleTimeout = setTimeout(() => {
        isMoving = false;
      }, 150);

      // Avoid forced style/layout recalculation (no window.getComputedStyle on mousemove)
      const target = e.target as HTMLElement | null;
      hoverState = Boolean(target && typeof target.closest === 'function' && target.closest(INTERACTIVE_SELECTOR));

      startLoopIfNeeded();
    };

    const handleReducedMotionChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        stopLoop();
      }
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    mediaQuery.addEventListener('change', handleReducedMotionChange);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
      mediaQuery.removeEventListener('change', handleReducedMotionChange);
      if (idleTimeout) clearTimeout(idleTimeout);
      stopLoop();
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
