import React from 'react';
import { AbsoluteFill, interpolate, random, useCurrentFrame } from 'remotion';
import { FilmGrain } from '../components/FilmGrain';
import { Typewriter } from '../components/Typewriter';
import { FONT_INTER, FONT_PLAYFAIR } from '../fonts';
import { useSong } from '../hooks/useSong';
import { getActivePhraseForLocalFrame, getSceneContext, type SceneProps } from './types';

const RIBBON_TABS = ['Home', 'Insert', 'Draw', 'Design', 'Layout'];

const PETAL_COLORS = ['#d6204a', '#b3123a', '#e83b63', '#9e0e32', '#c81c45'];

export const WordScene: React.FC<SceneProps> = ({ sceneIndex }) => {
  const song = useSong();
  const localFrame = useCurrentFrame();
  const { startFrame, durationFrames, displayLyrics } = getSceneContext(song, sceneIndex);
  const globalFrame = startFrame + localFrame;
  const energy = song.energy(globalFrame);

  const { phrase, phraseLocalFrame, phraseWindowFrames } = getActivePhraseForLocalFrame(
    displayLyrics,
    localFrame,
    durationFrames
  );

  const text = phrase?.text || song.title;
  const isVocalise = phrase?.isVocalise ?? false;
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  const crimsonWords = wordCount >= 4 ? 2 : 1;

  // Crimson word appears around 48% of phrase typing window -> trigger 30 rose petals
  const typingFrames = Math.max(8, Math.round(phraseWindowFrames * 0.7));
  const crimsonTriggerFrame = Math.round(typingFrames * 0.45);
  const petalElapsed = Math.max(0, phraseLocalFrame - crimsonTriggerFrame);

  // Subtle organic document tilt (max 4deg, well within 8deg limit)
  const pageRotate = interpolate(localFrame, [0, durationFrames], [-3.5, 1.5], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const pageScale = interpolate(localFrame, [0, durationFrames], [1.0, 1.04], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#e9e9ee',
        perspective: 2000,
        overflow: 'hidden',
      }}
    >
      {/* Word Top Blue Window Chrome */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 290,
          backgroundColor: '#f7f8fa',
          borderBottom: '3px solid #d4d7df',
          zIndex: 10,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-end',
        }}
      >
        {/* Top Blue Title Strip */}
        <div
          style={{
            height: 112,
            backgroundColor: '#1b5ebe',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingLeft: 56,
            paddingRight: 56,
            fontFamily: FONT_INTER,
            fontSize: 42,
            fontWeight: 600,
            color: '#ffffff',
          }}
        >
          <span>Document1.docx</span>
          <span style={{ opacity: 0.85 }}>Saved</span>
        </div>

        {/* Ribbon Tabs: Home / Insert / Draw / Design / Layout */}
        <div
          style={{
            height: 110,
            backgroundColor: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingLeft: 48,
            paddingRight: 48,
            fontFamily: FONT_INTER,
            fontSize: 40,
            fontWeight: 500,
            color: '#444854',
          }}
        >
          {RIBBON_TABS.map((tab, idx) => (
            <div
              key={tab}
              style={{
                paddingBottom: 12,
                color: idx === 0 ? '#1b5ebe' : '#444854',
                fontWeight: idx === 0 ? 700 : 500,
                borderBottom: idx === 0 ? '6px solid #1b5ebe' : '6px solid transparent',
              }}
            >
              {tab}
            </div>
          ))}
        </div>
      </div>

      {/* White 960px Page Filling the Frame */}
      <div
        style={{
          position: 'absolute',
          top: 320,
          left: 60,
          width: 960,
          bottom: 40,
          backgroundColor: '#ffffff',
          borderRadius: 14,
          boxShadow: '0 30px 90px rgba(15, 20, 40, 0.16), 0 4px 18px rgba(15, 20, 40, 0.08)',
          transform: `scale(${pageScale}) rotate(${pageRotate}deg)`,
          transformOrigin: 'center 35%',
          padding: '150px 86px 120px 86px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-start',
        }}
      >
        {/* Faint margin ruler marks */}
        <div
          style={{
            position: 'absolute',
            top: 48,
            left: 86,
            right: 86,
            height: 3,
            backgroundColor: '#eceef3',
          }}
        />

        {/* Lyric Text in Playfair Display 84px #111 */}
        <div
          style={{
            marginTop: 140,
            fontFamily: FONT_PLAYFAIR,
            fontSize: isVocalise ? 56 : 84,
            fontWeight: 500,
            lineHeight: 1.32,
            color: '#111111',
            opacity: isVocalise ? 0.68 : 1,
          }}
        >
          <Typewriter
            text={text}
            frame={phraseLocalFrame}
            windowFrames={phraseWindowFrames}
            caretColor="#111111"
            caretWidth={5}
            highlightLastWords={{
              count: crimsonWords,
              color: '#b3123a',
              underline: 'crimson',
            }}
          />
        </div>

        {/* Subtle footer line inside document */}
        <div
          style={{
            marginTop: 'auto',
            paddingTop: 40,
            borderTop: '2px solid #f0f0f4',
            display: 'flex',
            justifyContent: 'space-between',
            fontFamily: FONT_INTER,
            fontSize: 40,
            color: '#999da8',
          }}
        >
          <span>Page 1 of 1</span>
          <span>{`${wordCount} words`}</span>
        </div>
      </div>

      {/* 30 Seeded Falling Rose Petals once crimson word appears */}
      {petalElapsed > 0 && (
        <AbsoluteFill style={{ pointerEvents: 'none', zIndex: 25 }}>
          {Array.from({ length: 30 }, (_, i) => {
            const startX = 40 + random(`petal-x-${i}`) * 1000;
            const startY = -120 - random(`petal-y-${i}`) * 500;
            const speed = 15 + random(`petal-spd-${i}`) * 16;
            const swayAmp = 40 + random(`petal-sway-${i}`) * 70;
            const swayFreq = 0.06 + random(`petal-freq-${i}`) * 0.06;
            const rotStart = random(`petal-rot-${i}`) * 360;
            const rotSpeed = (random(`petal-rspd-${i}`) - 0.5) * 10;
            const size = 28 + random(`petal-sz-${i}`) * 30;
            const color = PETAL_COLORS[i % PETAL_COLORS.length];

            const y = startY + petalElapsed * speed;
            const x = startX + Math.sin(petalElapsed * swayFreq + i) * swayAmp;
            const rot = rotStart + petalElapsed * rotSpeed;
            const opacity = interpolate(y, [-80, 140, 1780, 1980], [0, 0.92, 0.9, 0], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            });

            return (
              <svg
                key={i}
                width={size}
                height={size * 1.3}
                viewBox="0 0 40 52"
                style={{
                  position: 'absolute',
                  left: x,
                  top: y,
                  opacity,
                  transform: `rotate(${rot}deg)`,
                  filter: 'drop-shadow(0 6px 10px rgba(179,18,58,0.28))',
                }}
              >
                <path
                  d="M20 2 C34 10, 39 28, 28 44 C22 51, 14 51, 10 42 C2 28, 6 10, 20 2 Z"
                  fill={color}
                />
              </svg>
            );
          })}
        </AbsoluteFill>
      )}

      <FilmGrain energy={energy} dark={false} grainOpacity={0.03} />
    </AbsoluteFill>
  );
};
