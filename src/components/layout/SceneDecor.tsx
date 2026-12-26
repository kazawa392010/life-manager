import type { CSSProperties } from 'react';
import type { VisualTheme } from '../../types';

/** Purely decorative background flourishes per theme. Cheap inline SVG, no
 * images to download, inert to pointer events, respects prefers-reduced-motion
 * globally (see styles/index.css). Sits behind the translucent, blurred
 * `.card` surfaces, so it can afford real presence instead of a barely-there
 * wash. */
export function SceneDecor({ theme }: { theme: VisualTheme }) {
  if (theme === 'custom') return null;

  return (
    <div className="scene-decor" aria-hidden="true">
      {theme === 'ocean' && <OceanDecor />}
      {theme === 'sky' && <SkyDecor />}
      {theme === 'cosmos' && <CosmosDecor />}
      {theme === 'forest' && <ForestDecor />}
    </div>
  );
}

function OceanDecor() {
  return (
    <>
      {/* Soft glow near the top corner so the horizon below doesn't sit in a
       * flat, single-hue void. */}
      <svg className="absolute inset-0 h-full w-full opacity-60" preserveAspectRatio="none">
        <circle cx="92%" cy="2%" r="260" className="fill-accent2/10" />
      </svg>
      <svg
        className="absolute bottom-0 left-0 h-[46vh] w-full min-h-[260px] opacity-80"
        viewBox="0 0 1440 420"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="ocean-wave-1" x1="0" x2="1">
            <stop offset="0%" stopColor="rgb(var(--color-accent))" stopOpacity="0.07" />
            <stop offset="100%" stopColor="rgb(var(--color-accent-2))" stopOpacity="0.12" />
          </linearGradient>
          <linearGradient id="ocean-wave-2" x1="0" x2="1">
            <stop offset="0%" stopColor="rgb(var(--color-accent-2))" stopOpacity="0.14" />
            <stop offset="100%" stopColor="rgb(var(--color-accent))" stopOpacity="0.08" />
          </linearGradient>
        </defs>
        <path
          d="M0,180 C240,230 480,130 720,170 C960,210 1200,150 1440,190 L1440,420 L0,420 Z"
          fill="url(#ocean-wave-1)"
        />
        <path
          d="M0,230 C240,180 480,270 720,230 C960,190 1200,260 1440,230 L1440,420 L0,420 Z"
          fill="url(#ocean-wave-2)"
          className="animate-float-slow"
        />
        <path
          d="M0,290 C260,255 460,320 720,295 C980,270 1180,320 1440,290 L1440,420 L0,420 Z"
          className="fill-accent/[0.16] animate-float-slower"
        />
      </svg>
    </>
  );
}

function SkyDecor() {
  return (
    <>
      <svg className="absolute inset-0 h-full w-full opacity-50" preserveAspectRatio="none">
        <circle cx="97%" cy="3%" r="70" className="fill-accent2/20" />
        <circle cx="97%" cy="3%" r="36" className="fill-accent2/30" />
      </svg>
      {/* Clouds stay near the edges and the lower half of the viewport so they
       * never drift behind the header actions or the first card's content. */}
      <Cloud className="top-[4%] left-[2%] w-32 opacity-50 animate-drift" />
      <Cloud className="top-[62%] right-[3%] w-28 opacity-40 animate-float-slow" style={{ animationDelay: '1.2s' }} />
      <Cloud className="bottom-[10%] left-[8%] w-24 opacity-35 animate-drift" style={{ animationDelay: '3s', animationDuration: '20s' }} />
      <Cloud className="bottom-[22%] right-[16%] w-32 opacity-40 animate-float-slower" />
    </>
  );
}

function Cloud({ className, style }: { className: string; style?: CSSProperties }) {
  return (
    <svg className={`absolute fill-current text-accent ${className}`} style={style} viewBox="0 0 64 32">
      <ellipse cx="18" cy="20" rx="16" ry="10" />
      <ellipse cx="34" cy="14" rx="14" ry="12" />
      <ellipse cx="48" cy="20" rx="14" ry="9" />
    </svg>
  );
}

function CosmosDecor() {
  const stars = Array.from({ length: 50 }, (_, i) => ({
    x: (i * 37) % 100,
    y: (i * 53) % 100,
    delay: (i % 8) * 0.4,
    size: 0.6 + (i % 4) * 0.5,
  }));
  return (
    <>
      <svg className="absolute inset-0 h-full w-full opacity-70" preserveAspectRatio="none">
        <circle cx="18%" cy="18%" r="220" className="fill-accent/10" />
        <circle cx="82%" cy="78%" r="260" className="fill-accent2/10" />
        <circle cx="70%" cy="12%" r="140" className="fill-accent2/[0.07]" />
      </svg>
      <svg className="absolute h-full w-full">
        {stars.map((s, i) => (
          <circle
            key={i}
            cx={`${s.x}%`}
            cy={`${s.y}%`}
            r={s.size}
            className={i % 3 === 0 ? 'fill-accent2 animate-twinkle' : 'fill-accent animate-twinkle'}
            style={{ animationDelay: `${s.delay}s` }}
          />
        ))}
      </svg>
    </>
  );
}

function ForestDecor() {
  return (
    <svg
      className="absolute bottom-0 left-0 h-[42vh] w-full min-h-[240px] opacity-80"
      viewBox="0 0 1440 320"
      preserveAspectRatio="none"
    >
      <defs>
        <radialGradient id="forest-sun" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgb(var(--color-accent-2))" stopOpacity="0.3" />
          <stop offset="100%" stopColor="rgb(var(--color-accent-2))" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="78%" cy="8%" r="140" fill="url(#forest-sun)" />
      <path
        d="M0,320 L0,150 Q120,100 240,150 Q360,200 480,140 Q600,90 720,150 Q840,200 960,140 Q1080,90 1200,150 Q1320,190 1440,140 L1440,320 Z"
        className="fill-accent/10"
      />
      <path
        d="M0,320 L0,230 Q160,195 320,230 Q480,265 640,225 Q800,190 960,225 Q1120,260 1280,220 Q1360,200 1440,215 L1440,320 Z"
        className="fill-accent2/[0.08] animate-float-slow"
      />
      <path
        d="M0,320 L0,210 Q140,170 280,210 Q420,250 560,200 Q700,160 840,210 Q980,250 1120,200 Q1260,160 1440,205 L1440,320 Z"
        className="fill-accent/[0.18] animate-float-slower"
      />
    </svg>
  );
}
