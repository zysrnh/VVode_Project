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
import { StickFigure } from '../components/StickFigure';
import { FONT_INTER } from '../fonts';
import { useSong } from '../hooks/useSong';
import { getActivePhraseForLocalFrame, getSceneContext, type SceneProps } from './types';

function splitCaptionAndHero(text: string): { caption: string; hero: string } {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length <= 2) {
    return { caption: text.toUpperCase(), hero: text };
  }
  const split = Math.max(1, Math.floor(words.length / 2));
  return {
    caption: words.slice(0, split).join(' ').toUpperCase(),
    hero: words.slice(split).join(' '),
  };
}

export const HeartbreakScene: React.FC<SceneProps> = ({ sceneIndex }) => {
  const song = useSong();
  const localFrame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { startFrame, durationFrames, displayLyrics } = getSceneContext(song, sceneIndex);
  const globalFrame = startFrame + localFrame;
  const energy = song.energy(globalFrame);
  const beatPulse = song.beatPulse(globalFrame);

  const { phrase } = getActivePhraseForLocalFrame(displayLyrics, localFrame, durationFrames);
  const rawText = phrase?.text || song.title;
  const isVocalise = phrase?.isVocalise ?? false;
  const { caption, hero } = splitCaptionAndHero(rawText);

  // Impact crack happens at frame 12 -> 8-frame shake + spring heart split
  const crackFrame = 12;
  const crackSpring = spring({
    frame: Math.max(0, localFrame - crackFrame),
    fps,
    config: { damping: 12, stiffness: 150 },
  });

  const inImpactShake = localFrame >= crackFrame && localFrame < crackFrame + 8;
  const shakeIntensity = (inImpactShake ? 18 : 0) + energy * 5 + beatPulse * 7;
  const shakeX = (random(`hb-sx-${localFrame}`) - 0.5) * 2 * shakeIntensity;
  const shakeY = (random(`hb-sy-${localFrame}`) - 0.5) * 2 * shakeIntensity;

  // Heart halves rotate +-12deg and drift apart
  const leftRot = -12 * crackSpring;
  const rightRot = 12 * crackSpring;
  const driftX = 34 * crackSpring;
  const driftY = 10 * crackSpring;

  // Audio-reactive heart pulse: scale 1 + 0.06 * energy
  const heartPulse = 1 + 0.06 * energy + beatPulse * 0.04;

  // Chromatic aberration jitter on impact beat (6px offset)
  const caOffset = inImpactShake || beatPulse > 0.35 ? 6 : 2.5;

  // Fit hero text cleanly inside safe width (936px) up to 150px
  const heroLen = hero.length;
  const heroFontSize = isVocalise
    ? 88
    : heroLen <= 9
      ? 150
      : heroLen <= 14
        ? 126
        : heroLen <= 20
          ? 104
          : 86;

  return (
    <AbsoluteFill
      style={{
        background: 'linear-gradient(180deg, #05070f 0%, #070d20 50%, #0a1230 100%)',
        fontFamily: FONT_INTER,
        overflow: 'hidden',
      }}
    >
      {/* Audio-Reactive Camera Shake Wrapper */}
      <AbsoluteFill
        style={{
          transform: `translate(${shakeX.toFixed(1)}px, ${shakeY.toFixed(1)}px) scale(1.04)`,
        }}
      >
        {/* Ambient Storm Glow */}
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: 460,
            width: 780,
            height: 780,
            borderRadius: '50%',
            transform: 'translate(-50%, -50%)',
            background: `radial-gradient(circle, rgba(229,72,77,${(0.22 + energy * 0.16).toFixed(
              3
            )}) 0%, rgba(10,18,48,0) 68%)`,
            filter: 'blur(36px)',
          }}
        />

        {/* Rain Layer 1 (Far, 70 diagonal streaks) */}
        {Array.from({ length: 70 }, (_, i) => {
          const baseX = random(`rain1-x-${i}`) * 1300 - 100;
          const baseY = random(`rain1-y-${i}`) * 2200;
          const speed = 34 + random(`rain1-s-${i}`) * 20;
          const len = 70 + random(`rain1-l-${i}`) * 70;
          const y = ((baseY + localFrame * speed) % 2100) - 150;
          const x = baseX - (y * 0.18);
          return (
            <div
              key={`r1-${i}`}
              style={{
                position: 'absolute',
                left: x,
                top: y,
                width: 3,
                height: len,
                backgroundColor: 'rgba(165, 200, 255, 0.2)',
                transform: 'rotate(11deg)',
                borderRadius: 2,
              }}
            />
          );
        })}

        {/* Giant Outlined Ghost Text (stroke 3px, white 15%, no fill, 220px) */}
        <svg
          width="1080"
          height="1100"
          viewBox="0 0 1080 1100"
          style={{
            position: 'absolute',
            top: 360,
            left: 0,
            pointerEvents: 'none',
          }}
        >
          <text
            x="540"
            y="420"
            textAnchor="middle"
            fontFamily={FONT_INTER}
            fontWeight="800"
            fontSize="210"
            fill="none"
            stroke="rgba(255,255,255,0.15)"
            strokeWidth="3"
          >
            {caption.split(' ').slice(0, 2).join(' ')}
          </text>
          <text
            x="540"
            y="660"
            textAnchor="middle"
            fontFamily={FONT_INTER}
            fontWeight="800"
            fontSize="210"
            fill="none"
            stroke="rgba(255,255,255,0.15)"
            strokeWidth="3"
          >
            {hero.toUpperCase().split(' ').slice(0, 2).join(' ')}
          </text>
        </svg>

        {/* Cracking Red Heart SVG (320px) */}
        <div
          style={{
            position: 'absolute',
            top: 290,
            left: '50%',
            width: 320,
            height: 320,
            transform: `translateX(-50%) scale(${heartPulse})`,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            filter: `drop-shadow(0 0 ${Math.round(36 + energy * 40)}px rgba(229,72,77,0.72))`,
          }}
        >
          <svg width={320} height={320} viewBox="0 0 200 200" style={{ overflow: 'visible' }}>
            {/* Left Half of Heart */}
            <g
              style={{
                transform: `translate(${-driftX}px, ${driftY}px) rotate(${leftRot}deg)`,
                transformOrigin: '100px 165px',
              }}
            >
              <path
                d="M100 172 L92 142 L106 116 L90 88 L104 62 L97 44 C78 20, 32 22, 24 62 C16 102, 58 138, 100 172 Z"
                fill={song.theme.red}
              />
            </g>

            {/* Right Half of Heart */}
            <g
              style={{
                transform: `translate(${driftX}px, ${driftY}px) rotate(${rightRot}deg)`,
                transformOrigin: '100px 165px',
              }}
            >
              <path
                d="M100 172 L92 142 L106 116 L90 88 L104 62 L97 44 C116 20, 168 22, 176 62 C184 102, 142 138, 100 172 Z"
                fill="#ff5c66"
              />
            </g>

            {/* Bright Crack Bolt Flash at moment of split */}
            {localFrame >= crackFrame && localFrame <= crackFrame + 10 && (
              <polyline
                points="97,44 104,62 90,88 106,116 92,142 100,172"
                fill="none"
                stroke="#ffffff"
                strokeWidth="5"
                strokeLinecap="round"
                opacity={interpolate(localFrame, [crackFrame, crackFrame + 10], [1, 0])}
              />
            )}
          </svg>
        </div>

        {/* StickFigure "collapse" beneath the heart */}
        <div
          style={{
            position: 'absolute',
            top: 600,
            left: '50%',
            transform: 'translateX(-50%)',
          }}
        >
          <StickFigure
            pose="collapse"
            frame={localFrame}
            color="#ffffff"
            strokeWidth={8}
            scale={1.15}
          />
        </div>

        {/* Floor Horizon Glow Line under collapsed StickFigure */}
        <div
          style={{
            position: 'absolute',
            top: 965,
            left: 160,
            right: 160,
            height: 4,
            background:
              'linear-gradient(90deg, transparent 0%, rgba(94,160,255,0.45) 50%, transparent 100%)',
          }}
        />

        {/* Caption Small Caps (42px blue #5ea0ff letter-spacing 0.2em) */}
        <div
          style={{
            position: 'absolute',
            top: 1030,
            left: 72,
            right: 72,
            textAlign: 'center',
            fontSize: 42,
            fontWeight: 700,
            letterSpacing: '0.2em',
            color: '#5ea0ff',
            textTransform: 'uppercase',
            opacity: isVocalise ? 0.7 : 0.95,
          }}
        >
          {caption}
        </div>

        {/* Main Lyric Hero (up to 150px weight 800 white with RGB chromatic aberration) */}
        <div
          style={{
            position: 'absolute',
            top: 1140,
            left: 72,
            right: 72,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            textAlign: 'center',
            opacity: isVocalise ? 0.72 : 1,
          }}
        >
          <div style={{ position: 'relative', maxWidth: 936 }}>
            {/* Red Channel Offset */}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                fontSize: heroFontSize,
                fontWeight: 800,
                lineHeight: 1.08,
                color: 'rgba(255, 45, 85, 0.75)',
                transform: `translate(${-caOffset}px, 0px)`,
                mixBlendMode: 'screen',
                userSelect: 'none',
              }}
            >
              {hero}
            </div>
            {/* Cyan Channel Offset */}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                fontSize: heroFontSize,
                fontWeight: 800,
                lineHeight: 1.08,
                color: 'rgba(0, 224, 255, 0.75)',
                transform: `translate(${caOffset}px, 0px)`,
                mixBlendMode: 'screen',
                userSelect: 'none',
              }}
            >
              {hero}
            </div>
            {/* Pure White Primary Layer */}
            <div
              style={{
                position: 'relative',
                fontSize: heroFontSize,
                fontWeight: 800,
                lineHeight: 1.08,
                color: '#ffffff',
                textShadow: '0 10px 44px rgba(0,0,0,0.65)',
              }}
            >
              {hero}
            </div>
          </div>
        </div>

        {/* Rain Layer 2 (Near, 70 faster brighter diagonal streaks -> total 140 streaks) */}
        {Array.from({ length: 70 }, (_, i) => {
          const baseX = random(`rain2-x-${i}`) * 1300 - 80;
          const baseY = random(`rain2-y-${i}`) * 2200;
          const speed = 58 + random(`rain2-s-${i}`) * 28;
          const len = 100 + random(`rain2-l-${i}`) * 110;
          const y = ((baseY + localFrame * speed) % 2100) - 180;
          const x = baseX - (y * 0.2);
          return (
            <div
              key={`r2-${i}`}
              style={{
                position: 'absolute',
                left: x,
                top: y,
                width: 4,
                height: len,
                backgroundColor: 'rgba(210, 232, 255, 0.32)',
                transform: 'rotate(11deg)',
                borderRadius: 2,
              }}
            />
          );
        })}
      </AbsoluteFill>

      <FilmGrain energy={energy} dark />
    </AbsoluteFill>
  );
};
