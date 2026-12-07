import React from 'react';
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT_BRAND } from '../fonts';

const LETTERS = [
  { char: 'Z', x: 55.5, delay: 0.08 },
  { char: 'Y', x: 97.5, delay: 0.15 },
  { char: 'S', x: 123.5, delay: 0.22 },
  { char: 'R', x: 149.5, delay: 0.29 },
  { char: 'N', x: 176.5, delay: 0.36 },
  { char: 'H', x: 204.5, delay: 0.43 },
] as const;

const EASE_DROP_DOWN = Easing.bezier(0.55, 0, 0.85, 0.35);
const EASE_BOUNCE_UP = Easing.bezier(0.22, 1, 0.36, 1);
const EASE_SETTLE = Easing.inOut(Easing.ease);
const EASE_DOT_DOWN = Easing.bezier(0.6, 0, 0.85, 0.35);
const EASE_DOT_RECOVER = Easing.bezier(0.24, 1.35, 0.42, 1);
const EASE_RIPPLE = Easing.bezier(0.16, 1, 0.3, 1);

function sampleLetterDrop(t: number, delay: number): { dy: number; opacity: number } {
  const dur = 0.56;
  const u = (t - delay) / dur;
  if (u <= 0) return { dy: -42, opacity: 0 };
  if (u >= 1) return { dy: 0, opacity: 1 };
  if (u <= 0.55) {
    const seg = EASE_DROP_DOWN(u / 0.55);
    return { dy: -42 + 45 * seg, opacity: seg };
  }
  if (u <= 0.78) {
    const seg = EASE_BOUNCE_UP((u - 0.55) / 0.23);
    return { dy: 3 - 6 * seg, opacity: 1 };
  }
  const seg = EASE_SETTLE((u - 0.78) / 0.22);
  return { dy: -3 + 3 * seg, opacity: 1 };
}

function sampleDotDrop(t: number): { dy: number; sx: number; sy: number; opacity: number } {
  const delay = 0.92;
  const dur = 0.52;
  const u = (t - delay) / dur;
  if (u <= 0) return { dy: -48, sx: 0.7, sy: 0.7, opacity: 0 };
  if (u >= 1) return { dy: 0, sx: 1, sy: 1, opacity: 1 };
  if (u <= 0.58) {
    const seg = EASE_DOT_DOWN(u / 0.58);
    return {
      dy: -48 + 50 * seg,
      sx: 0.7 + (1.18 - 0.7) * seg,
      sy: 0.7 + (0.86 - 0.7) * seg,
      opacity: seg,
    };
  }
  const seg = EASE_DOT_RECOVER((u - 0.58) / 0.42);
  return {
    dy: 2 - 2 * seg,
    sx: 1.18 + (1 - 1.18) * seg,
    sy: 0.86 + (1 - 0.86) * seg,
    opacity: 1,
  };
}

interface BrandWatermarkProps {
  durationSec: number;
}

/**
 * 1:1 frame-accurate Remotion port of `z-ysrnh-3c-drop-bounce-ripple.svg`.
 * Small subtle top-center wordmark-only watermark (no logo mark):
 * drops in with bounce + red dot ripple after intro, stays subtle during lyrics,
 * and fades out cleanly right before the outro lock-in mark.
 */
export const BrandWatermark: React.FC<BrandWatermarkProps> = ({ durationSec }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  // Crimson dot animation (0.92s -> 1.44s)
  const dot = sampleDotDrop(t);

  // Crimson ripple ring (1.22s -> 1.78s)
  const rippleU = (t - 1.22) / 0.56;
  const rippleProgress = rippleU <= 0 ? 0 : rippleU >= 1 ? 1 : EASE_RIPPLE(rippleU);
  const rippleScale = 0.4 + (2.4 - 0.4) * rippleProgress;
  const rippleOpacity = rippleU <= 0 || rippleU >= 1 ? 0 : 0.85 * (1 - rippleProgress);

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
        paddingTop: 94,
      }}
    >
      <div
        style={{
          opacity: overallOpacity,
          filter: 'drop-shadow(0 2px 14px rgba(0, 0, 0, 0.88))',
        }}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 260 100"
          width={234}
          height={90}
          role="img"
          aria-label="Z.YSRNH Wordmark Watermark"
        >
          <g
            fontFamily={`${FONT_BRAND}, system-ui, sans-serif`}
            fontWeight={700}
            fontSize={28}
            textAnchor="middle"
          >
            {LETTERS.map((item) => {
              const anim = sampleLetterDrop(t, item.delay);
              return (
                <text
                  key={item.char}
                  x={item.x}
                  y={62}
                  fill="#EFDFC5"
                  opacity={anim.opacity}
                  transform={`translate(0, ${anim.dy.toFixed(2)})`}
                >
                  {item.char}
                </text>
              );
            })}

            {/* Red ripple ring centered on the dot (76.5, 58.5) */}
            <g
              transform={`translate(76.5, 58.5) scale(${rippleScale.toFixed(
                4
              )}) translate(-76.5, -58.5)`}
              opacity={rippleOpacity}
            >
              <circle
                cx={76.5}
                cy={58.5}
                r={8}
                fill="none"
                stroke="#8F0B13"
                strokeWidth={1.6}
              />
            </g>

            {/* Crimson dot with drop + squash bounce */}
            <g
              transform={`translate(76.5, ${(58.5 + dot.dy).toFixed(2)}) scale(${dot.sx.toFixed(
                4
              )}, ${dot.sy.toFixed(4)}) translate(-76.5, -58.5)`}
              opacity={dot.opacity}
            >
              <text x={76.5} y={62} fill="#8F0B13" fontSize={34}>
                .
              </text>
            </g>
          </g>
        </svg>
      </div>
    </AbsoluteFill>
  );
};
