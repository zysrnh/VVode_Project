import React from 'react';
import {
  AbsoluteFill,
  interpolate,
  random,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { FilmGrain } from '../components/FilmGrain';
import { FONT_INTER } from '../fonts';
import { useSong } from '../hooks/useSong';
import { getSceneContext, type SceneProps } from './types';

export const WhooshScene: React.FC<SceneProps> = ({ sceneIndex }) => {
  const song = useSong();
  const localFrame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { startFrame, durationFrames, displayLyrics } = getSceneContext(song, sceneIndex);
  const globalFrame = startFrame + localFrame;
  const energy = song.energy(globalFrame);

  const phrase = displayLyrics[0];
  const shortPhrase = phrase
    ? phrase.text.split(/\s+/).slice(0, 4).join(' ')
    : song.title.split(/\s+/).slice(0, 3).join(' ');

  // Enter from left with blur(40 -> 0), settle at center, exit right
  const enterSpring = spring({
    frame: localFrame,
    fps,
    config: { damping: 14, stiffness: 170 },
  });

  const exitStart = Math.max(Math.floor(durationFrames * 0.72), durationFrames - 10);
  const exitProgress = interpolate(localFrame, [exitStart, durationFrames], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const circleX =
    interpolate(enterSpring, [0, 1], [-580, 0]) + interpolate(exitProgress, [0, 1], [0, 860]);
  const enterBlur = interpolate(localFrame, [0, 10], [40, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const exitBlur = interpolate(exitProgress, [0, 1], [0, 36]);
  const blurPx = enterBlur + exitBlur;

  const textOpacity = interpolate(
    localFrame,
    [4, 12, exitStart, durationFrames],
    [0, 1, 1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#eef3fb',
        fontFamily: FONT_INTER,
        overflow: 'hidden',
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      {/* Subtle Radial Sky Highlight */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(circle at 50% 46%, rgba(10,132,255,0.16) 0%, rgba(238,243,251,0) 64%)',
        }}
      />

      {/* Horizontal Speed Streaks (thin blue/red bars 600-1400px rushing across) */}
      {Array.from({ length: 24 }, (_, i) => {
        const y = 120 + random(`wh-y-${i}`) * 1680;
        const w = 600 + random(`wh-w-${i}`) * 800;
        const h = 6 + random(`wh-h-${i}`) * 14;
        const speed = 55 + random(`wh-s-${i}`) * 75;
        const startOffset = random(`wh-o-${i}`) * 2400 - 1200;
        const rawX = ((startOffset + localFrame * speed) % 2800) - 1200;
        const isRed = i % 4 === 0;
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              top: y,
              left: rawX,
              width: w,
              height: h,
              borderRadius: h,
              backgroundColor: isRed ? song.theme.red : song.theme.blue,
              opacity: isRed ? 0.34 : 0.42 + energy * 0.2,
              filter: 'blur(2px)',
            }}
          />
        );
      })}

      {/* 320px #0a84ff Circle with Crisp White Airplane Icon */}
      <div
        style={{
          width: 320,
          height: 320,
          borderRadius: '50%',
          backgroundColor: song.theme.blue,
          boxShadow: `0 28px 90px rgba(10, 132, 255, ${(0.48 + energy * 0.25).toFixed(3)})`,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          transform: `translateX(${circleX}px) scale(${1 + energy * 0.06})`,
          filter: blurPx > 0.4 ? `blur(${blurPx.toFixed(1)}px)` : 'none',
          zIndex: 12,
        }}
      >
        <svg width={178} height={178} viewBox="0 0 24 24" fill="#ffffff">
          <path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" />
        </svg>
      </div>

      {/* Short Lyric Phrase (72px bold) */}
      <div
        style={{
          position: 'absolute',
          top: 1200,
          left: 72,
          right: 72,
          textAlign: 'center',
          fontSize: phrase?.isVocalise ? 52 : 72,
          fontWeight: 800,
          color: '#0e1b33',
          letterSpacing: '-0.02em',
          opacity: textOpacity * (phrase?.isVocalise ? 0.72 : 1),
          transform: `translateX(${circleX * 0.35}px)`,
          zIndex: 14,
        }}
      >
        {shortPhrase}
      </div>

      <FilmGrain energy={energy} dark={false} grainOpacity={0.025} />
    </AbsoluteFill>
  );
};
