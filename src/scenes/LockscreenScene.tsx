import React from 'react';
import {
  AbsoluteFill,
  Img,
  interpolate,
  random,
  useCurrentFrame,
} from 'remotion';
import { FilmGrain } from '../components/FilmGrain';
import { StickFigure } from '../components/StickFigure';
import { FONT_INTER } from '../fonts';
import { useSong } from '../hooks/useSong';
import { getActivePhraseForLocalFrame, getSceneContext, type SceneProps } from './types';

export const LockscreenScene: React.FC<SceneProps> = ({ sceneIndex }) => {
  const song = useSong();
  const localFrame = useCurrentFrame();
  const { startFrame, durationFrames, displayLyrics } = getSceneContext(song, sceneIndex);
  const globalFrame = startFrame + localFrame;
  const energy = song.energy(globalFrame);
  const beatPulse = song.beatPulse(globalFrame);

  const { phrase, phraseLocalFrame, phraseWindowFrames } = getActivePhraseForLocalFrame(
    displayLyrics,
    localFrame,
    durationFrames
  );

  const lyricText = phrase?.text || song.title;
  const isVocalise = phrase?.isVocalise ?? false;
  const words = lyricText.split(/\s+/).filter(Boolean);

  // Fill words left to right; last word turns white
  const revealFloat = interpolate(
    phraseLocalFrame,
    [0, Math.max(12, phraseWindowFrames * 0.72)],
    [0, words.length],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );
  const visibleWordCount = Math.max(1, Math.min(words.length, Math.ceil(revealFloat)));

  // Slow zoom-out 1.15 -> 1.0
  const zoomOut = interpolate(localFrame, [0, durationFrames], [1.15, 1.0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Final 20 frames fade to black
  const fadeStart = Math.max(0, durationFrames - 20);
  const fadeBlack = interpolate(localFrame, [fadeStart, durationFrames], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#070a14',
        fontFamily: FONT_INTER,
        overflow: 'hidden',
      }}
    >
      {/* Slow Zoom-Out Wrapper */}
      <AbsoluteFill
        style={{
          transform: `scale(${zoomOut})`,
          transformOrigin: 'center 48%',
        }}
      >
        {/* Faint Midnight Blue Glow */}
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: 520,
            width: 980,
            height: 980,
            borderRadius: '50%',
            transform: `translate(-50%, -50%) scale(${1 + energy * 0.08})`,
            background: `radial-gradient(circle, rgba(77, 163, 255, ${(
              0.2 +
              energy * 0.12
            ).toFixed(3)}) 0%, rgba(10, 22, 54, 0.14) 48%, transparent 72%)`,
            filter: 'blur(60px)',
          }}
        />

        {/* Date (44px/500 white at 70%) */}
        <div
          style={{
            position: 'absolute',
            top: 320,
            left: 72,
            right: 72,
            textAlign: 'center',
            fontSize: 44,
            fontWeight: 500,
            color: 'rgba(255, 255, 255, 0.72)',
            letterSpacing: '0.01em',
          }}
        >
          {song.fakeUi.lockscreenDate}
        </div>

        {/* Time (260px/600 centered near y 520) */}
        <div
          style={{
            position: 'absolute',
            top: 375,
            left: 72,
            right: 72,
            textAlign: 'center',
            fontSize: 260,
            fontWeight: 600,
            lineHeight: 1.02,
            letterSpacing: '-0.04em',
            color: '#ffffff',
            textShadow: '0 14px 50px rgba(0,0,0,0.45)',
          }}
        >
          {song.fakeUi.lockscreenTime || '12:00'}
        </div>

        {/* Live Lyric Under Clock (72px bold #4da3ff filling word by word; last word turns white) */}
        <div
          style={{
            position: 'absolute',
            top: 720,
            left: 72,
            right: 72,
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: '12px 22px',
            textAlign: 'center',
            fontSize: isVocalise ? 50 : 72,
            fontWeight: 700,
            lineHeight: 1.2,
            opacity: isVocalise ? 0.72 : 1,
          }}
        >
          {words.map((word, wIdx) => {
            const isRevealed = wIdx < visibleWordCount;
            const isLast = wIdx === words.length - 1;
            const wordOpacity = isRevealed ? 1 : 0.14;
            return (
              <span
                key={`${wIdx}-${word}`}
                style={{
                  color: isLast && isRevealed ? '#ffffff' : '#4da3ff',
                  opacity: wordOpacity,
                  textShadow:
                    isLast && isRevealed
                      ? '0 0 36px rgba(255,255,255,0.55)'
                      : '0 0 28px rgba(77,163,255,0.4)',
                }}
              >
                {word}
              </span>
            );
          })}
        </div>

        {/* Subtle Rain Streaks around the Sitting StickFigure (matching ref.mp4 00:30-00:33) */}
        <div
          style={{
            position: 'absolute',
            left: 96,
            top: 1120,
            width: 240,
            height: 290,
            pointerEvents: 'none',
          }}
        >
          {Array.from({ length: 14 }, (_, i) => {
            const rx = random(`ls-rx-${i}`) * 220;
            const ryBase = random(`ls-ry-${i}`) * 280;
            const ry = (ryBase + localFrame * 14) % 280;
            return (
              <div
                key={i}
                style={{
                  position: 'absolute',
                  left: rx,
                  top: ry,
                  width: 3,
                  height: 36,
                  backgroundColor: 'rgba(140, 195, 255, 0.28)',
                  transform: 'rotate(10deg)',
                  borderRadius: 2,
                }}
              />
            );
          })}
        </div>

        {/* StickFigure "sit" perched on Now-Playing Widget's top-left edge */}
        <div
          style={{
            position: 'absolute',
            left: 62,
            top: 1185,
            zIndex: 18,
          }}
        >
          <StickFigure
            pose="sit"
            frame={localFrame}
            color="#ffffff"
            strokeWidth={8}
            scale={0.96}
          />
        </div>

        {/* Now-Playing Widget (920x180, radius 48, near y 1430 inside safe zone) */}
        <div
          style={{
            position: 'absolute',
            left: 80,
            top: 1410,
            width: 920,
            height: 180,
            borderRadius: 48,
            backgroundColor: 'rgba(26, 30, 44, 0.84)',
            border: '2px solid rgba(255,255,255,0.14)',
            boxShadow: `0 26px 80px rgba(0, 0, 0, 0.6), 0 0 ${Math.round(
              24 + energy * 30
            )}px rgba(77, 163, 255, 0.2)`,
            padding: '22px 32px',
            boxSizing: 'border-box',
            display: 'flex',
            alignItems: 'center',
            gap: 28,
            zIndex: 15,
          }}
        >
          {/* Cover Art */}
          <div
            style={{
              width: 132,
              height: 132,
              borderRadius: 26,
              overflow: 'hidden',
              flexShrink: 0,
              border: '2px solid rgba(255,255,255,0.16)',
            }}
          >
            <Img src={song.cover} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </div>

          {/* Title & Artist */}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                fontSize: 44,
                fontWeight: 700,
                color: '#ffffff',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {song.title}
            </div>
            <div
              style={{
                marginTop: 6,
                fontSize: 40,
                fontWeight: 500,
                color: 'rgba(255,255,255,0.62)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {song.artist}
            </div>
          </div>

          {/* Play Button */}
          <div
            style={{
              width: 96,
              height: 96,
              borderRadius: '50%',
              backgroundColor: '#ffffff',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              flexShrink: 0,
              transform: `scale(${1 + beatPulse * 0.08})`,
            }}
          >
            <svg width={46} height={46} viewBox="0 0 24 24" fill="#070a14">
              <path d="M8 5v14l11-7z" />
            </svg>
          </div>
        </div>

        {/* Bottom Home Indicator Pill */}
        <div
          style={{
            position: 'absolute',
            bottom: 48,
            left: '50%',
            width: 340,
            height: 10,
            borderRadius: 999,
            backgroundColor: 'rgba(255,255,255,0.36)',
            transform: 'translateX(-50%)',
          }}
        />
      </AbsoluteFill>

      <FilmGrain energy={energy} dark />

      {/* Final 20 frames Fade to Black */}
      {fadeBlack > 0 && (
        <AbsoluteFill
          style={{
            backgroundColor: '#000000',
            opacity: fadeBlack,
            zIndex: 80,
          }}
        />
      )}
    </AbsoluteFill>
  );
};
