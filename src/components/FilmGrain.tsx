import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';

interface FilmGrainProps {
  energy: number;
  dark?: boolean;
  grainOpacity?: number;
}

export const FilmGrain: React.FC<FilmGrainProps> = ({
  energy,
  dark = true,
  grainOpacity = 0.055,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  // Step seed at ~15Hz cinema film texture regardless of 30fps or 60fps render
  const seed = (Math.floor((frame / Math.max(1, fps)) * 15) % 97) + 1;
  // Audio-reactive vignette pulse +-3%
  const vignetteStrength = dark
    ? Math.max(0.28, Math.min(0.65, 0.44 + (energy - 0.5) * 0.06))
    : Math.max(0.04, Math.min(0.18, 0.09 + (energy - 0.5) * 0.06));

  return (
    <AbsoluteFill style={{ pointerEvents: 'none', zIndex: 40 }}>
      {/* SVG feTurbulence Film Grain */}
      <svg
        width="1080"
        height="1920"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          opacity: grainOpacity,
          mixBlendMode: dark ? 'screen' : 'multiply',
        }}
      >
        <filter id={`film-grain-${seed}`}>
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.78"
            numOctaves={2}
            seed={seed}
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="1080" height="1920" filter={`url(#film-grain-${seed})`} />
      </svg>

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
