import React from 'react';
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { BRAND_HALF_PATH } from './BrandLogoIntro';

export const BRAND_OUTRO_TAIL_SEC = 2.2;

const EASE_CREAM_IN = Easing.bezier(0.76, 0, 0.14, 1);
const EASE_CREAM_SETTLE = Easing.bezier(0.28, 1.5, 0.44, 1);
const EASE_CRIMSON_IN = Easing.bezier(0.68, 0, 0.2, 1);
const EASE_CRIMSON_SETTLE = Easing.bezier(0.28, 1.52, 0.42, 1);
const EASE_SQUASH_IN = Easing.bezier(0.2, 0.9, 0.3, 1);
const EASE_SQUASH_OUT = Easing.bezier(0.32, 1.55, 0.52, 1);
const EASE_FLASH = Easing.bezier(0.22, 1, 0.36, 1);

function sampleThreeStage(
  t: number,
  startSec: number,
  durSec: number,
  p1: number,
  p2: number,
  fromVal: number,
  midVal: number,
  toVal: number,
  easeIn: (x: number) => number,
  easeOut: (x: number) => number
): number {
  const u = (t - startSec) / durSec;
  if (u <= 0) return fromVal;
  if (u >= 1) return toVal;
  if (u <= p1) {
    const seg = easeIn(u / p1);
    return fromVal + (midVal - fromVal) * seg;
  }
  if (u <= p2) {
    return midVal;
  }
  const seg = easeOut((u - p2) / (1 - p2));
  return midVal + (toVal - midVal) * seg;
}

interface BrandLogoOutroProps {
  durationSec: number;
}

/**
 * 1:1 frame-accurate Remotion port of `outtro-z-ysrnh-4a-lock-in.svg`.
 * Plays Mark Only Lock-in (cream + crimson collision, impact squash, diagonal flash),
 * holds briefly, then fades smoothly to black.
 */
export const BrandLogoOutro: React.FC<BrandLogoOutroProps> = ({ durationSec }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  // 1. Cream half: delay 0.08s, dur 0.80s (0% -> 70% -> 80% -> 100%)
  const creamX = sampleThreeStage(
    t,
    0.08,
    0.8,
    0.7,
    0.8,
    62,
    -1.8,
    0,
    EASE_CREAM_IN,
    EASE_CREAM_SETTLE
  );
  const creamY = sampleThreeStage(
    t,
    0.08,
    0.8,
    0.7,
    0.8,
    -112,
    3.2,
    0,
    EASE_CREAM_IN,
    EASE_CREAM_SETTLE
  );

  // 2. Crimson half: delay 0.16s, dur 0.76s (0% -> 66% -> 77% -> 100%)
  const crimsonX = sampleThreeStage(
    t,
    0.16,
    0.76,
    0.66,
    0.77,
    -62,
    1.8,
    0,
    EASE_CRIMSON_IN,
    EASE_CRIMSON_SETTLE
  );
  const crimsonY = sampleThreeStage(
    t,
    0.16,
    0.76,
    0.66,
    0.77,
    112,
    -3.2,
    0,
    EASE_CRIMSON_IN,
    EASE_CRIMSON_SETTLE
  );

  // 3. Impact squash: delay 0.65s, dur 0.30s (0% -> 20% -> 45% -> 100%)
  const impactSx = sampleThreeStage(
    t,
    0.65,
    0.3,
    0.2,
    0.45,
    1,
    1.025,
    1,
    EASE_SQUASH_IN,
    EASE_SQUASH_OUT
  );
  const impactSy = sampleThreeStage(
    t,
    0.65,
    0.3,
    0.2,
    0.45,
    1,
    0.968,
    1,
    EASE_SQUASH_IN,
    EASE_SQUASH_OUT
  );

  // 4. Seam flash: delay 0.66s, dur 0.26s
  const flashProgress = interpolate(t, [0.66, 0.92], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: EASE_FLASH,
  });
  const flashOffset = 26 + (-105 - 26) * flashProgress;
  const flashOpacity =
    t < 0.66 || t > 0.92
      ? 0
      : interpolate(
          (t - 0.66) / 0.26,
          [0, 0.2, 0.75, 1],
          [0, 0.95, 0.72, 0],
          { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
        );

  // Subtle backdrop fade-in at start of outro and calm fade to pure black at end
  const bgOpacity = interpolate(t, [0, 0.28], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.quad),
  });
  const fadeOutStart = Math.max(1.35, durationSec - 0.58);
  const markOpacity = interpolate(t, [fadeOutStart, durationSec], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.quad),
  });

  // Impact ambient glow pulse peaking right when both halves lock in (~0.68s)
  const impactGlow =
    interpolate(t, [0.35, 0.72, 1.25, fadeOutStart, durationSec], [0.04, 0.28, 0.14, 0.12, 0], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: `rgba(0, 0, 0, ${bgOpacity.toFixed(3)})`,
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 95,
        pointerEvents: 'none',
      }}
    >
      {/* Ambient glow behind mark */}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          width: 620,
          height: 620,
          transform: 'translate(-50%, -50%)',
          background: `radial-gradient(circle at 50% 48%, rgba(239, 223, 197, ${(
            impactGlow * 0.75
          ).toFixed(3)}) 0%, rgba(143, 11, 19, ${(impactGlow * 0.7).toFixed(
            3
          )}) 42%, transparent 72%)`,
          filter: 'blur(76px)',
        }}
      />

      <div
        style={{
          opacity: markOpacity,
          filter: `drop-shadow(0 0 32px rgba(239, 223, 197, ${(impactGlow * 0.85).toFixed(3)}))`,
        }}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 120 120"
          width={380}
          height={380}
          role="img"
          aria-label="Z.YSRNH Mark Only Lock-in"
        >
          <defs>
            <path id="brand-outro-half" d={BRAND_HALF_PATH} />
            <clipPath id="brand-outro-mclip">
              <rect x={6} y={6} width={108} height={108} />
            </clipPath>
            <linearGradient id="brand-outro-fgrad" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FFFDF8" stopOpacity={0} />
              <stop offset="50%" stopColor="#FFF8EC" stopOpacity={0.95} />
              <stop offset="100%" stopColor="#EFDFC5" stopOpacity={0} />
            </linearGradient>
          </defs>

          <g clipPath="url(#brand-outro-mclip)">
            <g
              transform={`translate(60, 60) scale(${impactSx.toFixed(4)}, ${impactSy.toFixed(
                4
              )}) translate(-60, -60)`}
            >
              <rect x={20} y={20} width={80} height={80} fill="none" />
              <g transform={`translate(${creamX.toFixed(2)}, ${creamY.toFixed(2)})`}>
                <use href="#brand-outro-half" fill="#EFDFC5" />
              </g>
              <g transform={`translate(${crimsonX.toFixed(2)}, ${crimsonY.toFixed(2)})`}>
                <use href="#brand-outro-half" fill="#8F0B13" transform="rotate(180 60 60)" />
              </g>
              <line
                x1={38}
                y1={100.4}
                x2={82}
                y2={19.6}
                stroke="url(#brand-outro-fgrad)"
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeDasharray="26 115"
                strokeDashoffset={flashOffset}
                opacity={flashOpacity}
              />
            </g>
          </g>
        </svg>
      </div>
    </AbsoluteFill>
  );
};
