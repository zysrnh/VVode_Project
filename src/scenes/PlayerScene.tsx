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
import { FONT_INTER, FONT_MONO } from '../fonts';
import { useSong } from '../hooks/useSong';
import { getActivePhraseForLocalFrame, getSceneContext, type SceneProps } from './types';

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export const PlayerScene: React.FC<SceneProps> = ({ sceneIndex }) => {
  const song = useSong();
  const localFrame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { startFrame, durationFrames, displayLyrics } = getSceneContext(song, sceneIndex);
  const globalFrame = startFrame + localFrame;
  const globalTimeSec = globalFrame / fps;
  const energy = song.energy(globalFrame);
  const beatPulse = song.beatPulse(globalFrame);

  const { phrase, phraseIndex, phraseLocalFrame, phraseWindowFrames } =
    getActivePhraseForLocalFrame(displayLyrics, localFrame, durationFrames);

  // Locate prev / active / next in full song lyrics for authentic karaoke context
  const fullIdx = phrase ? song.lyrics.findIndex((l) => l.id === phrase.id) : -1;
  const prevLine =
    fullIdx > 0
      ? song.lyrics[fullIdx - 1]
      : phraseIndex > 0
        ? displayLyrics[phraseIndex - 1]
        : null;
  const nextLine =
    fullIdx >= 0 && fullIdx < song.lyrics.length - 1
      ? song.lyrics[fullIdx + 1]
      : phraseIndex < displayLyrics.length - 1
        ? displayLyrics[phraseIndex + 1]
        : null;

  const activeText = phrase?.fullLineText || phrase?.text || song.title;
  const activeWords = activeText.split(/\s+/).filter(Boolean);
  const isVocalise = phrase?.isVocalise ?? false;

  // Word-by-word highlight progress
  const wordProgress = interpolate(
    phraseLocalFrame,
    [0, Math.max(10, phraseWindowFrames * 0.82)],
    [0, activeWords.length],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );
  const activeWordIdx = Math.min(activeWords.length - 1, Math.floor(wordProgress));

  // Spring slide-up on lyric change
  const lineSlide = spring({
    frame: phraseLocalFrame,
    fps,
    config: { damping: 16, stiffness: 150 },
  });
  const karaokeOffsetY = interpolate(lineSlide, [0, 1], [34, 0]);

  // Continuous vinyl rotation (45 deg/sec)
  const vinylDeg = (globalFrame / fps) * 48;
  const progressRatio = Math.min(1, Math.max(0, globalTimeSec / Math.max(1, song.durationSec)));

  return (
    <AbsoluteFill
      style={{
        background: 'linear-gradient(180deg, #1a0509 0%, #2b0810 52%, #3a0b14 100%)',
        fontFamily: FONT_INTER,
        overflow: 'hidden',
      }}
    >
      {/* Blurred Cover Glow Background */}
      <AbsoluteFill style={{ opacity: 0.34 + energy * 0.14 }}>
        <Img
          src={song.cover}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            filter: 'blur(90px) saturate(1.4)',
            transform: `scale(${1.18 + energy * 0.06})`,
          }}
        />
      </AbsoluteFill>
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(circle at 50% 34%, rgba(255,77,90,0.16) 0%, rgba(26,5,9,0.78) 66%, rgba(16,3,6,0.92) 100%)',
        }}
      />

      {/* Upper Half: Glass Card 760x760 */}
      <div
        style={{
          position: 'absolute',
          top: 215,
          left: 160,
          width: 760,
          height: 760,
          borderRadius: 48,
          backgroundColor: 'rgba(18, 8, 12, 0.72)',
          border: '2px solid rgba(255, 255, 255, 0.14)',
          boxShadow: `0 30px 90px rgba(0, 0, 0, 0.65), 0 0 ${Math.round(
            50 + energy * 70
          )}px rgba(255, 77, 90, ${(0.22 + energy * 0.24).toFixed(3)})`,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          padding: '34px 42px 30px 42px',
          boxSizing: 'border-box',
        }}
      >
        {/* Spinning Vinyl Disc (420px) with Cover in Center */}
        <div
          style={{
            width: 420,
            height: 420,
            borderRadius: '50%',
            position: 'relative',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            transform: `rotate(${vinylDeg}deg) scale(${1 + beatPulse * 0.025})`,
            background:
              'repeating-radial-gradient(circle at center, #141418 0px, #141418 7px, #1e1e24 8px, #121216 12px)',
            boxShadow: `0 0 ${Math.round(28 + energy * 48)}px rgba(255, 77, 90, ${(
              0.3 +
              energy * 0.35
            ).toFixed(3)}), inset 0 0 28px rgba(255,255,255,0.08)`,
            border: '3px solid rgba(255,255,255,0.12)',
          }}
        >
          {/* Specular Vinyl Light Sweep */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '50%',
              background:
                'conic-gradient(from 40deg, transparent 0deg, rgba(255,255,255,0.14) 24deg, transparent 58deg, transparent 180deg, rgba(255,255,255,0.1) 210deg, transparent 245deg)',
            }}
          />
          {/* Center Album Cover Label */}
          <div
            style={{
              width: 196,
              height: 196,
              borderRadius: '50%',
              overflow: 'hidden',
              border: '6px solid #0e0e12',
              position: 'relative',
              zIndex: 2,
            }}
          >
            <Img src={song.cover} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            {/* Spindle Hole */}
            <div
              style={{
                position: 'absolute',
                left: '50%',
                top: '50%',
                width: 24,
                height: 24,
                borderRadius: '50%',
                backgroundColor: '#120609',
                border: '2px solid rgba(255,255,255,0.35)',
                transform: 'translate(-50%, -50%)',
              }}
            />
          </div>
        </div>

        {/* Title (56px bold) + Artist (40px 60% opacity) */}
        <div
          style={{
            marginTop: 20,
            width: '100%',
            textAlign: 'left',
          }}
        >
          <div
            style={{
              fontSize: 56,
              fontWeight: 700,
              color: '#ffffff',
              lineHeight: 1.12,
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

        {/* 48 Red (#ff4d5a) Energy-Driven EQ Bars */}
        <div
          style={{
            marginTop: 18,
            width: '100%',
            height: 68,
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: 4,
          }}
        >
          {Array.from({ length: 48 }, (_, idx) => {
            const centerDist = Math.abs(idx - 23.5) / 24;
            const envelope = 1 - centerDist * 0.42;
            const wave1 = Math.abs(Math.sin(globalFrame * 0.22 + idx * 0.43));
            const wave2 = Math.abs(Math.cos(globalFrame * 0.14 - idx * 0.29));
            const level = Math.min(
              1,
              Math.max(0.14, (0.2 + energy * 0.85) * envelope * (0.45 + 0.35 * wave1 + 0.2 * wave2) + beatPulse * 0.16)
            );
            return (
              <div
                key={idx}
                style={{
                  flex: 1,
                  height: Math.round(level * 64),
                  borderRadius: 4,
                  backgroundColor: '#ff4d5a',
                  boxShadow: level > 0.7 ? '0 0 10px rgba(255,77,90,0.75)' : 'none',
                }}
              />
            );
          })}
        </div>

        {/* Progress Bar + Current/Total Time */}
        <div style={{ marginTop: 16, width: '100%' }}>
          <div
            style={{
              width: '100%',
              height: 8,
              borderRadius: 4,
              backgroundColor: 'rgba(255,255,255,0.18)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${(progressRatio * 100).toFixed(2)}%`,
                height: '100%',
                backgroundColor: '#ff4d5a',
                borderRadius: 4,
              }}
            />
          </div>
          <div
            style={{
              marginTop: 10,
              display: 'flex',
              justifyContent: 'space-between',
              fontFamily: FONT_MONO,
              fontSize: 40,
              fontWeight: 500,
              color: 'rgba(255,255,255,0.68)',
            }}
          >
            <span>{formatTime(globalTimeSec)}</span>
            <span>{formatTime(song.durationSec)}</span>
          </div>
        </div>
      </div>

      {/* Lower Half (y 1060..1620): Karaoke Lyrics */}
      <div
        style={{
          position: 'absolute',
          top: 1040,
          left: 72,
          right: 72,
          height: 540,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          gap: 32,
          transform: `translateY(${karaokeOffsetY}px)`,
        }}
      >
        {/* Previous Line (35% opacity) */}
        {prevLine && (
          <div
            style={{
              fontSize: 44,
              fontWeight: 600,
              lineHeight: 1.2,
              color: 'rgba(255,255,255,0.35)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {prevLine.text}
          </div>
        )}

        {/* Active Line (white 84px bold with word-by-word highlight) */}
        <div
          style={{
            fontSize: isVocalise ? 56 : 84,
            fontWeight: 800,
            lineHeight: 1.15,
            opacity: isVocalise ? 0.7 : 1,
            display: 'flex',
            flexWrap: 'wrap',
            gap: '10px 22px',
          }}
        >
          {activeWords.map((w, wIdx) => {
            const isPast = wIdx < activeWordIdx;
            const isCurrent = wIdx === activeWordIdx;
            return (
              <span
                key={`${wIdx}-${w}`}
                style={{
                  color: isCurrent
                    ? '#ff5a67'
                    : isPast
                      ? '#ffffff'
                      : 'rgba(255,255,255,0.45)',
                  textShadow: isCurrent ? '0 0 36px rgba(255,77,90,0.65)' : 'none',
                  transform: isCurrent ? 'scale(1.04)' : 'scale(1)',
                  display: 'inline-block',
                }}
              >
                {w}
              </span>
            );
          })}
        </div>

        {/* Next Line (35% opacity) */}
        {nextLine && (
          <div
            style={{
              fontSize: 44,
              fontWeight: 600,
              lineHeight: 1.2,
              color: 'rgba(255,255,255,0.35)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {nextLine.text}
          </div>
        )}
      </div>

      <FilmGrain energy={energy} dark />
    </AbsoluteFill>
  );
};
