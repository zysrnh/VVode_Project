import React from 'react';
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { FONT_BRAND, FONT_INTER, FONT_MONO } from '../fonts';
import { useSong } from '../hooks/useSong';
import type { CodeLanguage } from '../types/song';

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
  // Early-vocal songs (< 5s, e.g. The Cure at 3.25s): crisp unified opening with clean breath before vocal
  if (firstLyricStart < 5.0) {
    return Math.max(2.0, Math.min(2.48, firstLyricStart - 0.77));
  }
  // Longer instrumental intros (e.g. Noah at 6.35s): generous cinematic hold before dissolving into code
  return Math.max(3.2, Math.min(4.2, firstLyricStart - 1.9));
}

function getIntroFileName(title: string, codeLang: CodeLanguage): string {
  const words = title
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const camel =
    words.length === 0
      ? 'untitledSong'
      : words
          .slice(0, 3)
          .map((w, i) =>
            i === 0 ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
          )
          .join('');
  if (codeLang === 'py') {
    const snake =
      words.length === 0
        ? 'untitled_song'
        : words
            .slice(0, 3)
            .map((w) => w.toLowerCase())
            .join('_');
    return `${snake}.py`;
  }
  if (codeLang === 'php') return `${camel}.php`;
  if (codeLang === 'ts') return `${camel}.ts`;
  if (codeLang === 'tsx') return `${camel.charAt(0).toUpperCase() + camel.slice(1)}.tsx`;
  return `${camel}.js`;
}

interface BrandLogoIntroProps {
  durationSec: number;
}

/**
 * Unified Opening Screen:
 * - 1:1 frame-accurate Z.YSRNH Trace & Fill brand mark + wordmark
 * - Square Album Cover Art + blurred ambient cover aura + code filename pill + Title & Artist
 * Appears together cleanly at frame 0, then exits via cinema rack-focus push into the code editor.
 */
export const BrandLogoIntro: React.FC<BrandLogoIntroProps> = ({ durationSec }) => {
  const song = useSong();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const realT = frame / fps;

  // Tighten internal trace/reveal slightly on shorter intros so everything settles cleanly before dissolve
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

  // 5. Album cover + title/artist appear TOGETHER smoothly alongside the logo
  const coverIn = interpolate(t, [0.08, 0.92], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: EASE_CARD_IN,
  });
  const coverY = (1 - coverIn) * 30;
  const coverBlurIn = (1 - coverIn) * 10;
  const coverSlowZoom = interpolate(realT, [0, durationSec], [0.95, 1.035], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.sin),
  });
  const coverTilt = interpolate(realT, [0, durationSec], [-0.9, 0.7], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const metaIn = interpolate(t, [0.28, 1.08], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: EASE_CARD_IN,
  });
  const metaY = (1 - metaIn) * 20;

  // 6. Smooth unified cinema rack-focus push dissolve into the code editor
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
    exitProgress * 0.085;
  const exitBlur = exitProgress * 11;

  // Ambient aura intensifies as cover & logo appear, then melts away with exit
  const auraAlpha = interpolate(
    realT,
    [0.05, Math.min(1.1, exitStart - 0.1), exitStart, durationSec],
    [0.04, 0.24, 0.22, 0],
    {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    }
  );

  if (containerOpacity <= 0.001) return null;

  const fileName = getIntroFileName(song.title, song.codeLang);
  const titleFontSize = song.title.length > 22 ? 36 : song.title.length > 15 ? 40 : 46;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#05060a',
        opacity: containerOpacity,
        justifyContent: 'center',
        alignItems: 'center',
        overflow: 'hidden',
        zIndex: 90,
        pointerEvents: 'none',
      }}
    >
      {/* Full-bleed blurred album cover color aura in the darkroom */}
      {song.cover && (
        <AbsoluteFill
          style={{
            opacity: auraAlpha,
            transform: `scale(${(1.32 + exitProgress * 0.1).toFixed(3)})`,
            filter: 'blur(90px) saturate(1.25)',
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
        </AbsoluteFill>
      )}

      {/* Subtle warm brand glow + darkroom cinema vignette */}
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(ellipse 74% 64% at 50% 48%, rgba(5,6,10,0.34) 0%, rgba(5,6,10,0.78) 62%, rgba(2,3,6,0.97) 100%)',
        }}
      />

      {/* Unified Center Composition: Z.YSRNH Logo + Album Art + Song Meta */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          transform: `translateY(-28px) scale(${stageScale.toFixed(4)})`,
          filter: exitBlur > 0.12 ? `blur(${exitBlur.toFixed(2)}px)` : 'none',
          paddingLeft: 64,
          paddingRight: 64,
        }}
      >
        {/* Top: Z.YSRNH Trace & Fill Brand Logo */}
        <div
          style={{
            marginBottom: 22,
            filter: 'drop-shadow(0 0 24px rgba(239, 223, 197, 0.2))',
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

        {/* Center Hero: Square Album Cover Art */}
        {song.cover && (
          <div
            style={{
              position: 'relative',
              width: 420,
              height: 420,
              borderRadius: 16,
              overflow: 'hidden',
              opacity: coverIn,
              transform: `translateY(${coverY.toFixed(1)}px) scale(${coverSlowZoom.toFixed(
                4
              )}) rotate(${coverTilt.toFixed(2)}deg)`,
              filter: coverBlurIn > 0.15 ? `blur(${coverBlurIn.toFixed(2)}px)` : 'none',
              border: '1px solid rgba(255, 255, 255, 0.18)',
              boxShadow:
                '0 34px 96px rgba(0, 0, 0, 0.88), 0 0 64px rgba(239, 223, 197, 0.08)',
              marginBottom: 34,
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
            {/* Delicate darkroom glass rim & specular top highlight */}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                boxShadow:
                  'inset 0 1px 0 rgba(255, 255, 255, 0.28), inset 0 -24px 44px rgba(0, 0, 0, 0.32)',
                borderRadius: 16,
              }}
            />
          </div>
        )}

        {/* Bottom Meta: Code Filename Pill + Title + Artist */}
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
              display: 'inline-flex',
              alignItems: 'center',
              gap: 10,
              padding: '7px 20px',
              borderRadius: 999,
              backgroundColor: 'rgba(255, 255, 255, 0.06)',
              border: '1px solid rgba(255, 255, 255, 0.14)',
              fontFamily: FONT_MONO,
              fontSize: 20,
              color: 'rgba(239, 223, 197, 0.88)',
              letterSpacing: '0.02em',
              marginBottom: 18,
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                backgroundColor: '#8F0B13',
                boxShadow: '0 0 10px rgba(244, 63, 94, 0.8)',
              }}
            />
            <span>{fileName}</span>
          </div>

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
              marginBottom: 8,
            }}
          >
            {song.title}
          </div>

          <div
            style={{
              fontFamily: FONT_INTER,
              fontWeight: 500,
              fontSize: 27,
              color: 'rgba(226, 232, 240, 0.72)',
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
