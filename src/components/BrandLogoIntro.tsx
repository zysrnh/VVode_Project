import React from 'react';
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT_BRAND } from '../fonts';

export const BRAND_HALF_PATH =
  'M 38 22 L 62 22 Q 75.5 22 69.5 33 L 36.8 93 A 5.25 5.25 0 0 1 27.6 88 L 45.6 55 Q 49.4 48 41 48 L 27 48 Q 18.5 48 23 39.7 L 28.8 29 Q 32.6 22 38 22 Z';

const WORDMARK_LETTERS = [
  { char: 'Z', x: 56.25, fill: '#EFDFC5', delay: 1.15 },
  { char: '.', x: 71, fill: '#8F0B13', delay: 1.2 },
  { char: 'Y', x: 86, fill: '#EFDFC5', delay: 1.25 },
  { char: 'S', x: 104.75, fill: '#EFDFC5', delay: 1.3 },
  { char: 'R', x: 123.5, fill: '#EFDFC5', delay: 1.35 },
  { char: 'N', x: 143, fill: '#EFDFC5', delay: 1.4 },
  { char: 'H', x: 163, fill: '#EFDFC5', delay: 1.45 },
] as const;

const EASE_TRACE = Easing.bezier(0.55, 0, 0.25, 1);
const EASE_WIPE = Easing.bezier(0.22, 1, 0.36, 1);
const EASE_GLIDE = Easing.bezier(0.12, 0.92, 0.24, 1);

export function getBrandIntroDurationSec(firstLyricStart: number): number {
  if (firstLyricStart <= 0) return 3.2;
  // For songs whose vocals enter early (< 5s), finish intro cleanly ~1.05s before first vocal
  if (firstLyricStart < 5.0) {
    return Math.max(1.85, Math.min(2.25, firstLyricStart - 1.05));
  }
  return Math.max(2.35, Math.min(3.4, firstLyricStart - 0.55));
}

interface BrandLogoIntroProps {
  durationSec: number;
}

/**
 * 1:1 frame-accurate Remotion port of `intrance-z-ysrnh-1b-trace-fill.svg`.
 * Driven deterministically by `useCurrentFrame()` so 60fps renders never freeze.
 */
export const BrandLogoIntro: React.FC<BrandLogoIntroProps> = ({ durationSec }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const realT = frame / fps;
  // Slightly tighten trace/wordmark tempo when intro window is compact so it holds cleanly before exit
  const animSpeed = durationSec < 2.6 ? 1.32 : 1.0;
  const t = realT * animSpeed;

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

  // 4. Wordmark wipe horizontal (-220 -> 0 over 1.15s -> 1.83s)
  const wordmarkWipeX = interpolate(t, [1.15, 1.83], [-220, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: EASE_WIPE,
  });

  // 5. Smooth cinematic exit dissolve into the code editor (uses real seconds)
  const exitStart = Math.max(1.45, durationSec - 0.58);
  const exitProgress = interpolate(realT, [exitStart, durationSec], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.cubic),
  });
  const containerOpacity = 1 - exitProgress;
  const logoScale =
    interpolate(realT, [0, durationSec], [0.97, 1.03], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.out(Easing.sin),
    }) +
    exitProgress * 0.05;
  const exitBlur = exitProgress * 6;

  // Ambient glow intensifies as the fill wipes in, then fades with exit
  const glowAlpha =
    interpolate(realT, [0.18, Math.min(1.2, exitStart - 0.1), exitStart, durationSec], [0.05, 0.2, 0.16, 0], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });

  if (containerOpacity <= 0.001) return null;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#05060a',
        opacity: containerOpacity,
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 90,
        pointerEvents: 'none',
      }}
    >
      {/* Subtle warm cream & deep crimson ambient glow behind logo */}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '47%',
          width: 760,
          height: 540,
          transform: 'translate(-50%, -50%)',
          background: `radial-gradient(ellipse at 45% 42%, rgba(239, 223, 197, ${(
            glowAlpha * 0.72
          ).toFixed(3)}) 0%, rgba(143, 11, 19, ${(glowAlpha * 0.65).toFixed(
            3
          )}) 45%, transparent 74%)`,
          filter: 'blur(84px)',
        }}
      />

      {/* Centered Z.YSRNH Stacked Trace & Fill Vector Logo */}
      <div
        style={{
          transform: `translateY(-40px) scale(${logoScale.toFixed(4)})`,
          filter:
            exitBlur > 0.1
              ? `blur(${exitBlur.toFixed(2)}px) drop-shadow(0 0 28px rgba(239, 223, 197, 0.18))`
              : 'drop-shadow(0 0 28px rgba(239, 223, 197, 0.18))',
        }}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 220 165"
          width={640}
          height={480}
          role="img"
          aria-label="Z.YSRNH Stacked Trace & Fill"
        >
          <defs>
            <path id="brand-intro-half" d={BRAND_HALF_PATH} />
            <clipPath id="brand-intro-tc1">
              <rect x={0} y={clip1Y} width={120} height={120} />
            </clipPath>
            <clipPath id="brand-intro-tc2">
              <rect x={0} y={clip2Y} width={120} height={120} />
            </clipPath>
            <clipPath id="brand-intro-wclip">
              <rect x={26 + wordmarkWipeX} y={116} width={168} height={30} />
            </clipPath>
          </defs>

          <g transform="translate(60, 8) scale(0.83)">
            <g clipPath="url(#brand-intro-tc1)">
              <use href="#brand-intro-half" fill="#EFDFC5" />
            </g>
            <g clipPath="url(#brand-intro-tc2)">
              <use href="#brand-intro-half" fill="#8F0B13" transform="rotate(180 60 60)" />
            </g>
            <use
              href="#brand-intro-half"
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
              href="#brand-intro-half"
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
            clipPath="url(#brand-intro-wclip)"
            fontFamily={`${FONT_BRAND}, system-ui, sans-serif`}
            fontWeight={700}
            fontSize={20}
            textAnchor="middle"
          >
            {WORDMARK_LETTERS.map((item) => {
              const dx = interpolate(t, [item.delay, item.delay + 0.42], [-6, 0], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
                easing: EASE_GLIDE,
              });
              return (
                <text key={item.char} x={item.x + dx} y={142} fill={item.fill}>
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
