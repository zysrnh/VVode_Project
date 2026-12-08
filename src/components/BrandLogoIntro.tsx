import React from 'react';
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { FONT_BRAND, FONT_INTER } from '../fonts';
import { useSong } from '../hooks/useSong';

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
const EASE_CARD_IN = Easing.bezier(0.16, 1, 0.3, 1);

export function getBrandIntroDurationSec(firstLyricStart: number): number {
  if (firstLyricStart <= 0) return 3.6;
  if (firstLyricStart < 5.0) {
    return Math.max(2.0, Math.min(2.48, firstLyricStart - 0.77));
  }
  return Math.max(3.2, Math.min(4.2, firstLyricStart - 1.9));
}

interface BrandLogoIntroProps {
  durationSec: number;
}

/**
 * Unified 3D Opening Screen:
 * - 1:1 frame-accurate Z.YSRNH Trace & Fill brand mark + wordmark
 * - 3D orbiting Square Album Cover Art + moving glass glare sheen + clean Title & Artist
 * Appears together cleanly at frame 0, then dives via 3D perspective push into the angled code monitor.
 */
export const BrandLogoIntro: React.FC<BrandLogoIntroProps> = ({ durationSec }) => {
  const song = useSong();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const realT = frame / fps;

  const animSpeed = durationSec < 2.8 ? 1.28 : 1.0;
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

  // 3. Fill clip wipes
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

  // 4. Wordmark wipe horizontal
  const wordmarkWipeX = interpolate(t, [1.15, 1.83], [-220, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: EASE_WIPE,
  });

  // 5. 3D orbiting album cover + diagonal glass glare sheen
  const coverIn = interpolate(t, [0.06, 0.9], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: EASE_CARD_IN,
  });
  const coverY = (1 - coverIn) * 34;
  const coverSlowZoom = interpolate(realT, [0, durationSec], [0.94, 1.045], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.sin),
  });
  const coverRotY = interpolate(realT, [0, durationSec], [-15, 6], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.sin),
  });
  const coverRotX = interpolate(realT, [0, durationSec], [9, 2], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.sin),
  });
  const coverRotZ = interpolate(realT, [0, durationSec], [-2.2, 0.8], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const glareX = interpolate(realT, [0.1, durationSec], [-140, 180], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const metaIn = interpolate(t, [0.24, 1.04], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: EASE_CARD_IN,
  });
  const metaY = (1 - metaIn) * 20;

  // 6. Smooth 3D dive-in exit into the angled code monitor
  const exitDur = durationSec < 2.8 ? 0.56 : 0.7;
  const exitStart = Math.max(1.5, durationSec - exitDur);
  const exitProgress = interpolate(realT, [exitStart, durationSec], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.cubic),
  });
  const containerOpacity = 1 - exitProgress;
  const stageScale =
    interpolate(realT, [0, durationSec], [0.985, 1.02], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.out(Easing.sin),
    }) +
    exitProgress * 0.14;
  const stageExitRotY = exitProgress * -16;
  const stageExitRotX = exitProgress * 8;
  const exitBlur = exitProgress * 9;

  const auraAlpha = interpolate(
    realT,
    [0.05, Math.min(1.1, exitStart - 0.1), exitStart, durationSec],
    [0.05, 0.25, 0.22, 0],
    {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    }
  );

  if (containerOpacity <= 0.001) return null;

  const titleFontSize = song.title.length > 22 ? 38 : song.title.length > 15 ? 42 : 48;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#05060a',
        opacity: containerOpacity,
        justifyContent: 'center',
        alignItems: 'center',
        overflow: 'hidden',
        perspective: 920,
        zIndex: 90,
        pointerEvents: 'none',
      }}
    >
      {/* Fast downscaled blurred album cover aura (16x fewer pixels to blur -> fast 60fps!) */}
      {song.cover && (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: '48%',
            width: 270,
            height: 480,
            marginLeft: -135,
            marginTop: -240,
            opacity: auraAlpha,
            transform: `scale(${(4.6 + exitProgress * 0.4).toFixed(3)})`,
            filter: 'blur(22px) saturate(1.25)',
          }}
        >
          <Img
            src={song.cover}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
            }}
          />
        </div>
      )}

      {/* Darkroom cinema vignette */}
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(ellipse 74% 64% at 50% 48%, rgba(5,6,10,0.32) 0%, rgba(5,6,10,0.78) 62%, rgba(2,3,6,0.97) 100%)',
        }}
      />

      {/* Unified 3D Center Composition: Z.YSRNH Logo + 3D Album Art + Title & Artist */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          transformStyle: 'preserve-3d',
          transform: `translateY(-24px) scale(${stageScale.toFixed(4)}) rotateY(${stageExitRotY.toFixed(
            2
          )}deg) rotateX(${stageExitRotX.toFixed(2)}deg)`,
          filter: exitBlur > 0.15 ? `blur(${exitBlur.toFixed(2)}px)` : 'none',
          paddingLeft: 64,
          paddingRight: 64,
        }}
      >
        {/* Top: Z.YSRNH Trace & Fill Brand Logo */}
        <div
          style={{
            marginBottom: 24,
            filter: 'drop-shadow(0 0 22px rgba(239, 223, 197, 0.2))',
          }}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 220 165"
            width={296}
            height={222}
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

        {/* Center Hero: 3D Perspective Orbiting Album Cover Art */}
        {song.cover && (
          <div style={{ perspective: 860, marginBottom: 34 }}>
            <div
              style={{
                position: 'relative',
                width: 430,
                height: 430,
                borderRadius: 16,
                overflow: 'hidden',
                opacity: coverIn,
                transform: `translateY(${coverY.toFixed(1)}px) scale(${coverSlowZoom.toFixed(
                  4
                )}) rotateY(${coverRotY.toFixed(2)}deg) rotateX(${coverRotX.toFixed(
                  2
                )}deg) rotateZ(${coverRotZ.toFixed(2)}deg)`,
                border: '1px solid rgba(255, 255, 255, 0.2)',
                boxShadow:
                  '22px 34px 82px rgba(0, 0, 0, 0.9), -6px -4px 28px rgba(239, 223, 197, 0.08)',
              }}
            >
              <Img
                src={song.cover}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                }}
              />
              {/* Sweeping diagonal glass light reflection across the 3D cover */}
              <div
                style={{
                  position: 'absolute',
                  inset: -40,
                  background:
                    'linear-gradient(112deg, transparent 34%, rgba(255,255,255,0.22) 50%, transparent 64%)',
                  transform: `translateX(${glareX.toFixed(1)}%)`,
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  boxShadow:
                    'inset 0 1px 0 rgba(255, 255, 255, 0.3), inset 0 -24px 44px rgba(0, 0, 0, 0.34)',
                  borderRadius: 16,
                }}
              />
            </div>
          </div>
        )}

        {/* Bottom Meta: Clean Song Title + Artist */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            opacity: metaIn,
            transform: `translateY(${metaY.toFixed(1)}px)`,
          }}
        >
          <div
            style={{
              fontFamily: FONT_INTER,
              fontWeight: 700,
              fontSize: titleFontSize,
              lineHeight: 1.16,
              color: '#f8fafc',
              letterSpacing: '-0.02em',
              textShadow: '0 6px 28px rgba(0, 0, 0, 0.8)',
              maxWidth: 860,
              marginBottom: 10,
            }}
          >
            {song.title}
          </div>

          <div
            style={{
              fontFamily: FONT_INTER,
              fontWeight: 500,
              fontSize: 28,
              color: 'rgba(226, 232, 240, 0.74)',
              letterSpacing: '0.01em',
            }}
          >
            {song.artist}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
