import React from 'react';
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT_BRAND } from '../fonts';
import { BRAND_HALF_PATH } from './BrandLogoIntro';

const WM_LETTERS = [
  { char: 'Z', x: 64, fill: '#EFDFC5', delay: 1.15 },
  { char: '.', x: 78, fill: '#8F0B13', delay: 1.2 },
  { char: 'Y', x: 92, fill: '#EFDFC5', delay: 1.25 },
  { char: 'S', x: 110, fill: '#EFDFC5', delay: 1.3 },
  { char: 'R', x: 128, fill: '#EFDFC5', delay: 1.35 },
  { char: 'N', x: 147, fill: '#EFDFC5', delay: 1.4 },
  { char: 'H', x: 166, fill: '#EFDFC5', delay: 1.45 },
] as const;

const EASE_TRACE = Easing.bezier(0.55, 0, 0.25, 1);
const EASE_WIPE = Easing.bezier(0.22, 1, 0.36, 1);
const EASE_GLIDE = Easing.bezier(0.12, 0.92, 0.24, 1);

interface BrandWatermarkProps {
  durationSec: number;
}

/**
 * 1:1 frame-accurate Remotion port of `watermark.z-ysrnh-5b-trace-fill.svg`.
 * Small subtle top-center watermark that traces in right after the brand intro
 * and fades out cleanly right before the brand outro lock-in.
 */
export const BrandWatermark: React.FC<BrandWatermarkProps> = ({ durationSec }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  // 1. Trace stroke 1 (cream half): draw 0.06s -> 0.84s, fade 0.96s -> 1.24s
  const stroke1Offset = interpolate(t, [0.06, 0.84], [295, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: EASE_TRACE,
  });
  const stroke1Opacity =
    t < 0.06
      ? 0
      : interpolate(t, [0.96, 1.24], [1, 0], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
          easing: Easing.out(Easing.ease),
        });

  // 2. Trace stroke 2 (crimson half): draw 0.20s -> 0.98s, fade 1.08s -> 1.36s
  const stroke2Offset = interpolate(t, [0.2, 0.98], [295, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: EASE_TRACE,
  });
  const stroke2Opacity =
    t < 0.2
      ? 0
      : interpolate(t, [1.08, 1.36], [1, 0], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
          easing: Easing.out(Easing.ease),
        });

  // 3. Fill clip wipes: cream down (-120 -> 0 over 0.72s -> 1.22s), crimson up (120 -> 0 over 0.84s -> 1.34s)
  const clip1Y = interpolate(t, [0.72, 1.22], [-120, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: EASE_WIPE,
  });
  const clip2Y = interpolate(t, [0.84, 1.34], [120, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: EASE_WIPE,
  });

  // 4. Wordmark horizontal wipe (-220 -> 0 over 1.15s -> 1.83s)
  const wordmarkWipeX = interpolate(t, [1.15, 1.83], [-220, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: EASE_WIPE,
  });

  // Subtle presence (0.72 max opacity) + clean fade-out right before outro logo
  const fadeOutStart = Math.max(2.0, durationSec - 0.65);
  const overallOpacity =
    0.72 *
    interpolate(t, [fadeOutStart, durationSec], [1, 0], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.inOut(Easing.quad),
    });

  if (overallOpacity <= 0.001) return null;

  return (
    <AbsoluteFill
      style={{
        pointerEvents: 'none',
        zIndex: 75,
        alignItems: 'center',
        justifyContent: 'flex-start',
        paddingTop: 112,
      }}
    >
      <div
        style={{
          opacity: overallOpacity,
          filter: 'drop-shadow(0 2px 14px rgba(0, 0, 0, 0.85))',
        }}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 182 44"
          width={232}
          height={56}
          role="img"
          aria-label="Z.YSRNH Watermark"
        >
          <defs>
            <path id="brand-wm-half" d={BRAND_HALF_PATH} />
            <clipPath id="brand-wm-tc1">
              <rect x={0} y={clip1Y} width={120} height={120} />
            </clipPath>
            <clipPath id="brand-wm-tc2">
              <rect x={0} y={clip2Y} width={120} height={120} />
            </clipPath>
            <clipPath id="brand-wm-wclip">
              <rect x={50 + wordmarkWipeX} y={10} width={140} height={24} />
            </clipPath>
          </defs>

          <g transform="translate(2, 2) scale(0.34)">
            <g clipPath="url(#brand-wm-tc1)">
              <use href="#brand-wm-half" fill="#EFDFC5" />
            </g>
            <g clipPath="url(#brand-wm-tc2)">
              <use href="#brand-wm-half" fill="#8F0B13" transform="rotate(180 60 60)" />
            </g>
            <use
              href="#brand-wm-half"
              fill="none"
              stroke="#EFDFC5"
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={295}
              strokeDashoffset={stroke1Offset}
              opacity={stroke1Opacity}
            />
            <use
              href="#brand-wm-half"
              transform="rotate(180 60 60)"
              fill="none"
              stroke="#EFDFC5"
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={295}
              strokeDashoffset={stroke2Offset}
              opacity={stroke2Opacity}
            />
          </g>

          <g
            clipPath="url(#brand-wm-wclip)"
            fontFamily={`${FONT_BRAND}, system-ui, sans-serif`}
            fontWeight={700}
            fontSize={17}
            textAnchor="middle"
          >
            {WM_LETTERS.map((item) => {
              const dx = interpolate(t, [item.delay, item.delay + 0.42], [-6, 0], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
                easing: EASE_GLIDE,
              });
              return (
                <text key={item.char} x={item.x + dx} y={29} fill={item.fill}>
                  {item.char}
                </text>
              );
            })}
          </g>
        </svg>
      </div>
    </AbsoluteFill>
  );
};
