import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';

interface FilmGrainProps {
  energy: number;
  dark?: boolean;
  grainOpacity?: number;
}

// Build a deterministic 128x128 pure-vector grain speck tile ONCE at module load
// (NO SVG <filter> / feTurbulence -> zero CPU noise stalls, pure GPU tiled blit!)
function buildFastGrainTileUrl(): string {
  let state = 133791;
  const nextRand = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  let rects = '';
  for (let i = 0; i < 320; i++) {
    const x = Math.floor(nextRand() * 128);
    const y = Math.floor(nextRand() * 128);
    const w = nextRand() > 0.72 ? 2 : 1;
    const h = nextRand() > 0.72 ? 2 : 1;
    const shade = Math.floor(140 + nextRand() * 115);
    const alpha = (0.18 + nextRand() * 0.55).toFixed(2);
    rects += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="rgb(${shade},${shade},${shade})" fill-opacity="${alpha}"/>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128">${rects}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

const FAST_GRAIN_URL = buildFastGrainTileUrl();

export const FilmGrain: React.FC<FilmGrainProps> = ({
  energy,
  dark = true,
  grainOpacity = 0.055,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  // Step tile offset deterministically at ~15Hz cinema film texture
  const step = Math.floor((frame / Math.max(1, fps)) * 15);
  const offsetX = (step * 47) % 128;
  const offsetY = (step * 83) % 128;

  // Audio-reactive vignette pulse +-3%
  const vignetteStrength = dark
    ? Math.max(0.28, Math.min(0.65, 0.44 + (energy - 0.5) * 0.06))
    : Math.max(0.04, Math.min(0.18, 0.09 + (energy - 0.5) * 0.06));

  return (
    <AbsoluteFill style={{ pointerEvents: 'none', zIndex: 40 }}>
      {/* Ultra-fast zero-filter tiled grain overlay */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: FAST_GRAIN_URL,
          backgroundRepeat: 'repeat',
          backgroundSize: '128px 128px',
          backgroundPosition: `${offsetX}px ${offsetY}px`,
          opacity: Math.min(0.22, grainOpacity * 2.1),
          mixBlendMode: dark ? 'screen' : 'multiply',
        }}
      />

      {/* Soft audio-reactive vignette */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: `radial-gradient(ellipse at 50% 48%, rgba(0,0,0,0) 44%, rgba(0,0,0,${vignetteStrength.toFixed(
            3
          )}) 100%)`,
        }}
      />
    </AbsoluteFill>
  );
};
