'use client';

import React, { useRef, useEffect, useState, useCallback } from 'react';
import { useReducedMotion } from '@/lib/use-reduced-motion';

interface Ripple {
  id: number;
  x: number;
  y: number;
  radius: number;
  opacity: number;
}

interface LostHorizonSceneProps {
  onExploreClick?: () => void;
  interactive?: boolean;
}

/**
 * LostHorizonScene Component
 * 
 * Recreates the iconic poetic 404 artwork:
 * - Twilight starry night sky with dynamic twinkling stars & shooting stars
 * - Elegant "Page not found" typography matching the reference aesthetic
 * - Glowing "4 0 4" with a delicate halo encircling a rich autumn tree
 * - Natural shoreline meeting a tranquil mirror lake
 * - Luminous, authentic liquid water reflection with ripple effects
 * - 3D weightless parallax tilt on mousemove
 */
export function LostHorizonScene({ onExploreClick, interactive = true }: LostHorizonSceneProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const starCanvasRef = useRef<HTMLCanvasElement>(null);
  const [tilt, setTilt] = useState({ rotateX: 0, rotateY: 0 });
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const rippleIdRef = useRef(0);
  // DESIGN.md §30: with reduced motion the starfield is drawn once and the tilt is off.
  const reducedMotion = useReducedMotion();

  // 1. Dynamic Canvas Starfield with Twinkles & Shooting Stars
  useEffect(() => {
    const canvas = starCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let width = (canvas.width = canvas.parentElement?.clientWidth || 750);
    let height = (canvas.height = canvas.parentElement?.clientHeight || 480);

    const handleResize = () => {
      if (!canvas || !canvas.parentElement) return;
      width = canvas.width = canvas.parentElement.clientWidth;
      height = canvas.height = canvas.parentElement.clientHeight;
      initStars();
    };
    window.addEventListener('resize', handleResize);

    interface Star {
      x: number;
      y: number;
      size: number;
      baseAlpha: number;
      alpha: number;
      twinkleSpeed: number;
      phase: number;
    }

    interface ShootingStar {
      x: number;
      y: number;
      length: number;
      speed: number;
      angle: number;
      alpha: number;
      active: boolean;
    }

    let stars: Star[] = [];
    const initStars = () => {
      stars = [];
      // Higher density of fine crystalline stars matching the reference image
      const starCount = Math.floor((width * height) / 1200);
      for (let i = 0; i < starCount; i++) {
        stars.push({
          x: Math.random() * width,
          y: Math.random() * (height * 0.52),
          size: Math.random() * 1.3 + 0.3,
          baseAlpha: Math.random() * 0.75 + 0.25,
          alpha: Math.random(),
          twinkleSpeed: Math.random() * 0.035 + 0.01,
          phase: Math.random() * Math.PI * 2,
        });
      }
    };
    initStars();

    let shootingStar: ShootingStar | null = null;
    let lastShootingStarTime = Date.now();

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      // Render Stars
      for (let i = 0; i < stars.length; i++) {
        const star = stars[i];
        star.phase += star.twinkleSpeed;
        star.alpha = star.baseAlpha + Math.sin(star.phase) * 0.35;
        const currentAlpha = Math.max(0.12, Math.min(1, star.alpha));

        ctx.fillStyle = `rgba(240, 249, 255, ${currentAlpha})`;
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
        ctx.fill();

        if (star.size > 1.1) {
          ctx.fillStyle = `rgba(186, 230, 253, ${currentAlpha * 0.35})`;
          ctx.beginPath();
          ctx.arc(star.x, star.y, star.size * 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Random Shooting Star
      const now = Date.now();
      if (!shootingStar && now - lastShootingStarTime > 4500 && Math.random() < 0.02) {
        shootingStar = {
          x: Math.random() * (width * 0.7) + width * 0.1,
          y: Math.random() * (height * 0.22),
          length: Math.random() * 70 + 40,
          speed: Math.random() * 8 + 6,
          angle: (Math.PI / 4) + (Math.random() * 0.2 - 0.1),
          alpha: 1,
          active: true,
        };
        lastShootingStarTime = now;
      }

      if (shootingStar && shootingStar.active) {
        ctx.save();
        ctx.strokeStyle = `rgba(255, 255, 255, ${shootingStar.alpha})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(shootingStar.x, shootingStar.y);
        const tailX = shootingStar.x - Math.cos(shootingStar.angle) * shootingStar.length;
        const tailY = shootingStar.y - Math.sin(shootingStar.angle) * shootingStar.length;
        ctx.lineTo(tailX, tailY);
        ctx.stroke();
        ctx.restore();

        shootingStar.x += Math.cos(shootingStar.angle) * shootingStar.speed;
        shootingStar.y += Math.sin(shootingStar.angle) * shootingStar.speed;
        shootingStar.alpha -= 0.025;

        if (shootingStar.alpha <= 0 || shootingStar.y > height * 0.5) {
          shootingStar = null;
        }
      }

      if (!reducedMotion) animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(animationFrameId);
    };
  }, [reducedMotion]);

  // 2. Interactive Water Ripple Generator & Explore Click
  const handleWaterClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!interactive || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const clickY = e.clientY - rect.top;
    const height = rect.height;

    // In the lower lake half, create ripples
    if (clickY >= height * 0.48) {
      const clickX = e.clientX - rect.left;
      const newId = ++rippleIdRef.current;
      setRipples((prev) => [
        ...prev.slice(-6),
        { id: newId, x: clickX, y: clickY, radius: 4, opacity: 0.9 },
      ]);
    } else {
      onExploreClick?.();
    }
  }, [interactive, onExploreClick]);

  // Ripple growth and fade loop
  useEffect(() => {
    if (ripples.length === 0) return;
    const timer = setInterval(() => {
      setRipples((prev) =>
        prev
          .map((r) => ({
            ...r,
            radius: r.radius + 2.8,
            opacity: r.opacity - 0.025,
          }))
          .filter((r) => r.opacity > 0.05)
      );
    }, 24);
    return () => clearInterval(timer);
  }, [ripples]);

  // 3. Smooth 3D Cursor Parallax Physics
  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!interactive || reducedMotion || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;

    const rotateY = ((x - centerX) / centerX) * 5.0;
    const rotateX = -((y - centerY) / centerY) * 4.0;

    setTilt({ rotateX, rotateY });
  }, [interactive, reducedMotion]);

  const handleMouseLeave = useCallback(() => {
    setTilt({ rotateX: 0, rotateY: 0 });
  }, []);

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={handleWaterClick}
      style={{
        transform: `perspective(1200px) rotateX(${tilt.rotateX}deg) rotateY(${tilt.rotateY}deg)`,
        transition: 'transform 0.28s cubic-bezier(0.16, 1, 0.3, 1)',
      }}
      className="relative w-full max-w-2xl sm:max-w-3xl lg:max-w-4xl aspect-[4/3] sm:aspect-[16/11] rounded-3xl overflow-hidden shadow-[0_30px_80px_-15px_rgba(0,0,0,0.9),0_0_50px_rgba(30,58,138,0.25)] border border-slate-700/50 bg-[#060913] select-none cursor-pointer group"
      title="Click on the lake surface to create water ripples"
    >
      {/* Dynamic Starfield Canvas */}
      <canvas
        ref={starCanvasRef}
        className="absolute inset-0 z-0 pointer-events-none"
      />

      {/* Atmospheric Twilight Sky Gradient matching reference */}
      <div
        className="absolute inset-0 pointer-events-none z-0"
        style={{
          background:
            'linear-gradient(180deg, #050811 0%, #0a1124 25%, #132247 44%, #28395e 50%, #152445 56%, #070d1e 80%, #03060f 100%)',
        }}
      />

      {/* Ambient Horizon Glow */}
      <div
        className="absolute top-[50%] left-1/2 -translate-x-1/2 -translate-y-1/2 w-full h-28 blur-2xl pointer-events-none opacity-45 z-0"
        style={{
          background: 'radial-gradient(ellipse at center, rgba(96, 165, 250, 0.45) 0%, rgba(245, 158, 11, 0.2) 45%, transparent 75%)',
        }}
      />

      {/* ========================================================================= */}
      {/* UPPER SCENE (Sky, "Page not found", Numbers & Tree)                       */}
      {/* ========================================================================= */}
      <div className="absolute inset-x-0 top-0 h-1/2 flex flex-col items-center justify-end z-10">
        {/* "Page not found" Title - exact font, spacing, and casing as reference */}
        <div className="relative mb-3 sm:mb-6 text-center z-10">
          <h2 className="text-slate-200/90 font-light text-base sm:text-xl md:text-2xl tracking-[0.18em] font-sans drop-shadow-sm">
            Page not found
          </h2>
        </div>

        {/* "4 0 4" Group */}
        <div className="relative flex items-center justify-center gap-3 sm:gap-6 md:gap-8 w-full px-4 mb-[-1px]">
          {/* Left "4" */}
          <span
            className="text-6xl sm:text-7xl md:text-8xl lg:text-9xl text-white tracking-tighter drop-shadow-[0_0_20px_rgba(255,255,255,0.85)] select-none"
            style={{
              fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
              fontWeight: 200,
            }}
          >
            4
          </span>

          {/* Centerpiece: Halo Ring & Rich Autumn Oak Tree */}
          <div className="relative w-28 h-28 sm:w-36 sm:h-36 md:w-44 md:h-44 lg:w-48 lg:h-48 flex items-center justify-center">
            {/* Glowing Halo Ring (The "0") */}
            <svg
              viewBox="0 0 160 160"
              className="absolute inset-0 w-full h-full pointer-events-none drop-shadow-[0_0_18px_rgba(255,255,255,0.95)]"
            >
              <defs>
                <filter id="haloGlowUp" x="-30%" y="-30%" width="160%" height="160%">
                  <feGaussianBlur stdDeviation="2.5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>
              <circle
                cx="80"
                cy="80"
                r="70"
                fill="none"
                stroke="rgba(255, 255, 255, 0.95)"
                strokeWidth="2.0"
                filter="url(#haloGlowUp)"
              />
            </svg>

            {/* Detailed Autumn Oak Tree with Intricate Foliage */}
            <svg
              viewBox="0 0 160 160"
              className="relative w-full h-full z-10"
              preserveAspectRatio="xMidYMid meet"
            >
              <defs>
                <radialGradient id="leafAmber1" cx="40%" cy="30%" r="70%">
                  <stop offset="0%" stopColor="#fef08a" />
                  <stop offset="25%" stopColor="#f59e0b" />
                  <stop offset="65%" stopColor="#b45309" />
                  <stop offset="100%" stopColor="#451a03" />
                </radialGradient>
                <radialGradient id="leafCopper1" cx="50%" cy="40%" r="65%">
                  <stop offset="0%" stopColor="#fed7aa" />
                  <stop offset="35%" stopColor="#ea580c" />
                  <stop offset="80%" stopColor="#9a3412" />
                  <stop offset="100%" stopColor="#431407" />
                </radialGradient>
                <radialGradient id="leafRusset1" cx="45%" cy="35%" r="60%">
                  <stop offset="0%" stopColor="#fb923c" />
                  <stop offset="40%" stopColor="#c2410c" />
                  <stop offset="85%" stopColor="#7c2d12" />
                  <stop offset="100%" stopColor="#3f1406" />
                </radialGradient>
              </defs>

              {/* Central Trunk & Intricate Root/Branches */}
              <g fill="#160e08" stroke="#100a06" strokeWidth="0.8">
                {/* Main Sturdy Trunk */}
                <path d="M78 152 L76 110 Q77 94 79 82 Q80 70 81 58 L83 58 Q84 72 84 94 L86 110 L87 152 Z" />
                {/* Root Flare */}
                <path d="M73 152 Q76 140 78 134 L86 134 Q88 140 91 152 Z" />

                {/* Left Branch Spreads */}
                <path d="M78 96 Q68 88 58 80 Q52 72 46 66 L48 65 Q54 71 61 78 Q70 86 80 92 Z" />
                <path d="M62 79 Q55 68 48 56 L50 55 Q57 66 64 77 Z" />
                <path d="M71 87 Q66 74 61 62 L63 61 Q68 73 73 85 Z" />
                <path d="M54 73 Q46 66 40 60 L42 59 Q48 65 56 71 Z" />

                {/* Right Branch Spreads */}
                <path d="M83 94 Q93 86 102 78 Q110 70 116 64 L114 63 Q108 69 99 76 Q91 84 82 90 Z" />
                <path d="M98 80 Q105 69 112 58 L110 57 Q103 68 96 78 Z" />
                <path d="M89 86 Q94 74 100 63 L98 62 Q92 73 87 84 Z" />
                <path d="M106 74 Q114 67 120 61 L118 60 Q112 66 104 72 Z" />

                {/* Crown Fork Branches */}
                <path d="M80 74 Q77 60 74 48 L76 47 Q79 59 82 72 Z" />
                <path d="M82 72 Q85 60 88 50 L90 51 Q87 61 83 73 Z" />
              </g>

              {/* Fine Textured Autumn Canopy (Dozens of layered organic clusters) */}
              <g>
                {/* Deep Shadow Base Canopy */}
                <circle cx="80" cy="62" r="28" fill="#431407" opacity="0.9" />
                <circle cx="60" cy="74" r="22" fill="#3f1406" opacity="0.85" />
                <circle cx="100" cy="74" r="22" fill="#3f1406" opacity="0.85" />
                <circle cx="70" cy="48" r="20" fill="#451a03" opacity="0.85" />
                <circle cx="90" cy="48" r="20" fill="#451a03" opacity="0.85" />

                {/* Mid-Tone Russet & Terracotta Clusters */}
                <circle cx="56" cy="66" r="18" fill="url(#leafRusset1)" />
                <circle cx="104" cy="66" r="18" fill="url(#leafRusset1)" />
                <circle cx="74" cy="40" r="17" fill="url(#leafCopper1)" />
                <circle cx="86" cy="40" r="17" fill="url(#leafCopper1)" />
                <circle cx="80" cy="32" r="15" fill="url(#leafAmber1)" />
                <circle cx="66" cy="56" r="19" fill="url(#leafCopper1)" />
                <circle cx="94" cy="56" r="19" fill="url(#leafCopper1)" />
                <circle cx="80" cy="68" r="21" fill="url(#leafAmber1)" />

                {/* Outer Canopy Fluff & Realistic Irregular Edges */}
                <circle cx="46" cy="68" r="12" fill="url(#leafCopper1)" />
                <circle cx="114" cy="68" r="12" fill="url(#leafCopper1)" />
                <circle cx="50" cy="80" r="10" fill="url(#leafRusset1)" />
                <circle cx="110" cy="80" r="10" fill="url(#leafRusset1)" />
                <circle cx="58" cy="44" r="12" fill="url(#leafAmber1)" />
                <circle cx="102" cy="44" r="12" fill="url(#leafAmber1)" />
                <circle cx="72" cy="28" r="10" fill="url(#leafAmber1)" />
                <circle cx="88" cy="28" r="10" fill="url(#leafAmber1)" />

                {/* Fine Micro-clusters for leaf granularity */}
                <circle cx="38" cy="64" r="7" fill="url(#leafCopper1)" />
                <circle cx="122" cy="64" r="7" fill="url(#leafCopper1)" />
                <circle cx="44" cy="54" r="8" fill="url(#leafAmber1)" />
                <circle cx="116" cy="54" r="8" fill="url(#leafAmber1)" />
                <circle cx="66" cy="32" r="8" fill="url(#leafAmber1)" />
                <circle cx="94" cy="32" r="8" fill="url(#leafAmber1)" />
                <circle cx="80" cy="23" r="7" fill="url(#leafAmber1)" />

                {/* Luminous Golden Highlights on Foliage Edge */}
                <circle cx="76" cy="34" r="5" fill="#fde047" opacity="0.8" />
                <circle cx="84" cy="38" r="4.5" fill="#fde047" opacity="0.75" />
                <circle cx="62" cy="48" r="4.5" fill="#fde047" opacity="0.7" />
                <circle cx="98" cy="48" r="4.5" fill="#fde047" opacity="0.7" />
                <circle cx="54" cy="62" r="4" fill="#fed7aa" opacity="0.75" />
                <circle cx="106" cy="62" r="4" fill="#fed7aa" opacity="0.75" />
                <circle cx="72" cy="64" r="5" fill="#fed7aa" opacity="0.6" />
                <circle cx="88" cy="64" r="5" fill="#fed7aa" opacity="0.6" />
              </g>
            </svg>
          </div>

          {/* Right "4" */}
          <span
            className="text-6xl sm:text-7xl md:text-8xl lg:text-9xl text-white tracking-tighter drop-shadow-[0_0_20px_rgba(255,255,255,0.85)] select-none"
            style={{
              fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
              fontWeight: 200,
            }}
          >
            4
          </span>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SHORELINE HORIZON (Natural Curvature Bank matching reference)             */}
      {/* ========================================================================= */}
      <div className="absolute top-1/2 left-0 right-0 h-4 -translate-y-1/2 z-20 pointer-events-none">
        {/* Soft undulating island silhouette */}
        <svg
          viewBox="0 0 1000 24"
          preserveAspectRatio="none"
          className="w-full h-full drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]"
        >
          <path
            d="M0 14 Q250 8 500 7 Q750 8 1000 14 L1000 24 L0 24 Z"
            fill="#120c07"
          />
          {/* Subtle water-surface edge rim */}
          <path
            d="M0 14 Q250 8 500 7 Q750 8 1000 14"
            stroke="rgba(147, 197, 253, 0.4)"
            strokeWidth="0.75"
            fill="none"
          />
        </svg>
      </div>

      {/* ========================================================================= */}
      {/* LOWER SCENE: LUMINOUS LIQUID LAKE REFLECTION                              */}
      {/* ========================================================================= */}
      <div className="absolute inset-x-0 bottom-0 h-1/2 overflow-hidden z-10 pointer-events-auto">
        {/* Water Surface Depth Gradient */}
        <div
          className="absolute inset-0 pointer-events-none z-10"
          style={{
            background:
              'linear-gradient(180deg, rgba(14, 28, 56, 0.25) 0%, rgba(9, 18, 38, 0.5) 40%, rgba(3, 7, 18, 0.85) 100%)',
          }}
        />

        {/* Luminous Inverted Reflection of Upper Scene */}
        <div
          className="absolute inset-0 flex flex-col items-center justify-start pointer-events-none"
          style={{
            transform: 'scaleY(-1)',
            filter: 'blur(0.85px) brightness(95%) contrast(92%)',
            opacity: 0.82,
            maskImage:
              'linear-gradient(to top, rgba(0,0,0,1) 0%, rgba(0,0,0,0.9) 55%, rgba(0,0,0,0.35) 100%)',
            WebkitMaskImage:
              'linear-gradient(to top, rgba(0,0,0,1) 0%, rgba(0,0,0,0.9) 55%, rgba(0,0,0,0.35) 100%)',
          }}
        >
          {/* Mirrored "4 0 4" Artwork */}
          <div className="relative flex items-center justify-center gap-3 sm:gap-6 md:gap-8 w-full px-4 mb-[-1px]">
            <span
              className="text-6xl sm:text-7xl md:text-8xl lg:text-9xl text-slate-100/90 tracking-tighter select-none"
              style={{
                fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
                fontWeight: 200,
              }}
            >
              4
            </span>

            <div className="relative w-28 h-28 sm:w-36 sm:h-36 md:w-44 md:h-44 lg:w-48 lg:h-48 flex items-center justify-center">
              {/* Reflected Halo Ring */}
              <svg viewBox="0 0 160 160" className="absolute inset-0 w-full h-full opacity-90">
                <circle cx="80" cy="80" r="70" fill="none" stroke="rgba(255, 255, 255, 0.9)" strokeWidth="2.0" />
              </svg>

              {/* Reflected Autumn Tree */}
              <svg viewBox="0 0 160 160" className="relative w-full h-full">
                <defs>
                  <radialGradient id="leafAmberRef" cx="40%" cy="30%" r="70%">
                    <stop offset="0%" stopColor="#f59e0b" />
                    <stop offset="65%" stopColor="#b45309" />
                    <stop offset="100%" stopColor="#451a03" />
                  </radialGradient>
                  <radialGradient id="leafCopperRef" cx="50%" cy="40%" r="65%">
                    <stop offset="0%" stopColor="#ea580c" />
                    <stop offset="80%" stopColor="#9a3412" />
                    <stop offset="100%" stopColor="#431407" />
                  </radialGradient>
                </defs>
                <g fill="#120a05">
                  <path d="M78 152 L76 110 Q77 94 79 82 Q80 70 81 58 L83 58 Q84 72 84 94 L86 110 L87 152 Z" />
                </g>
                <g>
                  <circle cx="80" cy="62" r="28" fill="#431407" opacity="0.9" />
                  <circle cx="60" cy="74" r="22" fill="#3f1406" opacity="0.85" />
                  <circle cx="100" cy="74" r="22" fill="#3f1406" opacity="0.85" />
                  <circle cx="56" cy="66" r="18" fill="url(#leafCopperRef)" />
                  <circle cx="104" cy="66" r="18" fill="url(#leafCopperRef)" />
                  <circle cx="74" cy="40" r="17" fill="url(#leafAmberRef)" />
                  <circle cx="86" cy="40" r="17" fill="url(#leafAmberRef)" />
                  <circle cx="80" cy="32" r="15" fill="url(#leafAmberRef)" />
                  <circle cx="66" cy="56" r="19" fill="url(#leafCopperRef)" />
                  <circle cx="94" cy="56" r="19" fill="url(#leafCopperRef)" />
                  <circle cx="80" cy="68" r="21" fill="url(#leafAmberRef)" />
                  <circle cx="46" cy="68" r="12" fill="url(#leafCopperRef)" />
                  <circle cx="114" cy="68" r="12" fill="url(#leafCopperRef)" />
                </g>
              </svg>
            </div>

            <span
              className="text-6xl sm:text-7xl md:text-8xl lg:text-9xl text-slate-100/90 tracking-tighter select-none"
              style={{
                fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
                fontWeight: 200,
              }}
            >
              4
            </span>
          </div>
        </div>

        {/* Liquid Horizontal Wave Shimmer Bands */}
        <div className="absolute inset-0 pointer-events-none z-15 overflow-hidden">
          <div className="w-full h-full flex flex-col justify-around opacity-25">
            {[...Array(8)].map((_, i) => (
              <div
                key={i}
                className="w-full h-[1px] bg-gradient-to-r from-transparent via-cyan-200/60 to-transparent transform animate-pulse"
                style={{
                  animationDuration: `${3.8 + (i % 3) * 0.9}s`,
                  animationDelay: `${i * 0.4}s`,
                  opacity: 0.2 + (i / 9) * 0.35,
                }}
              />
            ))}
          </div>
        </div>

        {/* Interactive Click Ripples on Lake Surface */}
        <div className="absolute inset-0 pointer-events-none z-25 overflow-hidden">
          {ripples.map((ripple) => (
            <div
              key={ripple.id}
              className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-cyan-200/80 pointer-events-none"
              style={{
                left: `${ripple.x}px`,
                top: `${ripple.y - (containerRef.current?.clientHeight || 450) / 2}px`,
                width: `${ripple.radius * 2}px`,
                height: `${ripple.radius * 0.85}px`,
                opacity: ripple.opacity,
                boxShadow: `0 0 10px rgba(186, 230, 253, ${ripple.opacity * 0.6})`,
                transition: 'width 24ms linear, height 24ms linear, opacity 24ms linear',
              }}
            />
          ))}
        </div>

        {/* Subtle Water Hint */}
        <div className="absolute bottom-3 right-4 z-30 pointer-events-none hidden sm:flex items-center gap-1.5 text-[10px] text-slate-400/60 font-mono tracking-wider">
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-cyan-400/80 animate-ping" />
          <span>Interactive Water • Click to Ripple</span>
        </div>
      </div>

      {/* Glassmorphic Rim Bevel */}
      <div className="absolute inset-0 rounded-3xl pointer-events-none border border-white/10 z-30 shadow-[inset_0_1px_1px_rgba(255,255,255,0.25)]" />
    </div>
  );
}
