import React from 'react';
import {
  AbsoluteFill,
  Img,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { FilmGrain } from '../components/FilmGrain';
import { FONT_MONO, FONT_PLAYFAIR } from '../fonts';
import { useSong } from '../hooks/useSong';
import { getSceneContext, type SceneProps } from './types';

function computeTitleLayout(title: string): { lines: string[]; fontSize: number; letterSpacing: string } {
  const upper = title.toUpperCase().trim();
  if (upper.length <= 10) {
    return { lines: [upper], fontSize: 96, letterSpacing: '0.32em' };
  }
  if (upper.length <= 16) {
    return { lines: [upper], fontSize: 66, letterSpacing: '0.22em' };
  }
  // Wrap cleanly onto 2 balanced lines for long titles (e.g. "HIDUP UNTUKMU, MATI TANPAMU")
  const commaIdx = upper.indexOf(',');
  if (commaIdx > 3 && commaIdx < upper.length - 3) {
    const line1 = upper.slice(0, commaIdx + 1).trim();
    const line2 = upper.slice(commaIdx + 1).trim();
    const maxLen = Math.max(line1.length, line2.length);
    const fontSize = Math.max(48, Math.min(68, Math.floor(760 / Math.max(1, maxLen * 0.92))));
    return { lines: [line1, line2], fontSize, letterSpacing: '0.2em' };
  }

  const words = upper.split(/\s+/).filter(Boolean);
  const mid = Math.ceil(words.length / 2);
  const line1 = words.slice(0, mid).join(' ');
  const line2 = words.slice(mid).join(' ');
  const maxLen = Math.max(line1.length, line2.length);
  const fontSize = Math.max(48, Math.min(68, Math.floor(760 / Math.max(1, maxLen * 0.92))));
  return { lines: [line1, line2].filter(Boolean), fontSize, letterSpacing: '0.2em' };
}

export const IntroScene: React.FC<SceneProps> = ({ sceneIndex }) => {
  const song = useSong();
  const localFrame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { startFrame, durationFrames } = getSceneContext(song, sceneIndex);
  const globalFrame = startFrame + localFrame;
  const energy = song.energy(globalFrame);
  const beatPulse = song.beatPulse(globalFrame);

  // Slow scale drift 1.0 -> 1.05
  const scaleDrift = interpolate(localFrame, [0, durationFrames], [1.0, 1.05], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const boxEntry = spring({
    frame: localFrame,
    fps,
    config: { damping: 16, stiffness: 110 },
  });

  const sparkleRot = interpolate(localFrame, [0, durationFrames], [0, 32]);
  const { lines, fontSize, letterSpacing } = computeTitleLayout(song.title);

  // Staggered letter blur-in (3 frames per letter, clamped so it completes nicely inside intro)
  const totalChars = lines.join('').length;
  const perCharStep = Math.min(3, Math.max(1.2, (durationFrames * 0.55) / Math.max(1, totalChars)));

  let runningCharIdx = 0;

  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at 50% 44%, #151524 0%, #0d0d16 42%, ${song.theme.bg} 100%)`,
        overflow: 'hidden',
      }}
    >
      {/* Subtle audio-reactive ambient glow behind squares */}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: 840,
          width: 900,
          height: 900,
          transform: `translate(-50%, -50%) scale(${1 + energy * 0.08 + beatPulse * 0.05})`,
          background: `radial-gradient(circle, rgba(229,72,77,${(0.14 + energy * 0.1).toFixed(
            3
          )}) 0%, rgba(10,132,255,0.08) 45%, transparent 72%)`,
          filter: 'blur(40px)',
        }}
      />

      {/* Editorial Corner Framing Marks (inside safe zone) */}
      <div
        style={{
          position: 'absolute',
          top: 210,
          left: 72,
          right: 72,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontFamily: FONT_MONO,
          fontSize: 40,
          fontWeight: 500,
          letterSpacing: '0.12em',
          color: 'rgba(255,255,255,0.52)',
        }}
      >
        <span>{song.artist.toUpperCase()}</span>
        <span>TRACK 01</span>
      </div>

      <div
        style={{
          position: 'absolute',
          bottom: 360,
          left: 72,
          right: 72,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontFamily: FONT_MONO,
          fontSize: 40,
          fontWeight: 500,
          letterSpacing: '0.14em',
          color: 'rgba(255,255,255,0.44)',
        }}
      >
        <span>LYRIC EDIT</span>
        <span>{`${song.bpm} BPM`}</span>
      </div>

      {/* Main Content Container with slow drift 1.0 -> 1.05 */}
      <AbsoluteFill
        style={{
          transform: `scale(${scaleDrift})`,
          transformOrigin: 'center center',
        }}
      >
        {/* Subtle Editorial Corner Brackets around Hero Area */}
        <div
          style={{
            position: 'absolute',
            left: 88,
            top: 620,
            width: 44,
            height: 44,
            borderTop: '4px solid rgba(255,255,255,0.22)',
            borderLeft: '4px solid rgba(255,255,255,0.22)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            right: 88,
            top: 620,
            width: 44,
            height: 44,
            borderTop: '4px solid rgba(255,255,255,0.22)',
            borderRight: '4px solid rgba(255,255,255,0.22)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 88,
            top: 1360,
            width: 44,
            height: 44,
            borderBottom: '4px solid rgba(255,255,255,0.22)',
            borderLeft: '4px solid rgba(255,255,255,0.22)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            right: 88,
            top: 1360,
            width: 44,
            height: 44,
            borderBottom: '4px solid rgba(255,255,255,0.22)',
            borderRight: '4px solid rgba(255,255,255,0.22)',
          }}
        />

        {/* Row of two 240px rounded squares at y ~ 820 */}
        <div
          style={{
            position: 'absolute',
            top: 700,
            left: 72,
            right: 72,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            gap: 56,
            opacity: boxEntry,
            transform: `translateY(${(1 - boxEntry) * 32}px) scale(${0.92 + boxEntry * 0.08})`,
          }}
        >
          {/* Cover Art 240x240 */}
          <div
            style={{
              width: 240,
              height: 240,
              borderRadius: 28,
              overflow: 'hidden',
              border: '2px solid rgba(255,255,255,0.18)',
              boxShadow: '0 24px 70px rgba(0,0,0,0.65)',
              backgroundColor: '#1a1a24',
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

          {/* Small "x" separator */}
          <div
            style={{
              fontFamily: FONT_MONO,
              fontSize: 48,
              fontWeight: 500,
              color: 'rgba(255,255,255,0.48)',
            }}
          >
            ×
          </div>

          {/* Logo Box with 4-point Sparkle SVG */}
          <div
            style={{
              width: 240,
              height: 240,
              borderRadius: 28,
              backgroundColor: '#0c0c14',
              border: '2px solid rgba(255,255,255,0.22)',
              boxShadow: '0 24px 70px rgba(0,0,0,0.65)',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            <svg
              width={126}
              height={126}
              viewBox="0 0 120 120"
              style={{
                transform: `rotate(${sparkleRot}deg) scale(${1 + beatPulse * 0.1})`,
              }}
            >
              <path
                d="M60 8 C63 44, 76 57, 112 60 C76 63, 63 76, 60 112 C57 76, 44 63, 8 60 C44 57, 57 44, 60 8 Z"
                fill="#ffffff"
              />
            </svg>
          </div>
        </div>

        {/* Title at y ~ 1100 in Playfair Display 400, uppercase, wide letter-spacing, staggered blur-in */}
        <div
          style={{
            position: 'absolute',
            top: 1030,
            left: 90,
            right: 90,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 20,
            textAlign: 'center',
          }}
        >
          {lines.map((lineText, lineIdx) => (
            <div
              key={lineIdx}
              style={{
                fontFamily: FONT_PLAYFAIR,
                fontWeight: 400,
                fontSize,
                letterSpacing,
                lineHeight: 1.25,
                color: song.theme.text,
                maxWidth: 900,
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'center',
              }}
            >
              {lineText.split('').map((ch, cIdx) => {
                const idx = runningCharIdx++;
                const delay = idx * perCharStep;
                const p = interpolate(localFrame - delay, [0, 12], [0, 1], {
                  extrapolateLeft: 'clamp',
                  extrapolateRight: 'clamp',
                });
                const blurPx = (1 - p) * 14;
                return (
                  <span
                    key={`${lineIdx}-${cIdx}`}
                    style={{
                      display: 'inline-block',
                      opacity: p,
                      filter: blurPx > 0.3 ? `blur(${blurPx.toFixed(1)}px)` : 'none',
                      transform: `translateY(${(1 - p) * 18}px)`,
                      whiteSpace: 'pre',
                    }}
                  >
                    {ch}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      </AbsoluteFill>

      <FilmGrain energy={energy} dark />
    </AbsoluteFill>
  );
};
