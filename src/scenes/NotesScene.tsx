import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { FilmGrain } from '../components/FilmGrain';
import { Typewriter } from '../components/Typewriter';
import { FONT_INTER } from '../fonts';
import { useSong } from '../hooks/useSong';
import { getActivePhraseForLocalFrame, getSceneContext, type SceneProps } from './types';

export const NotesScene: React.FC<SceneProps> = ({ sceneIndex }) => {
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
  const underlineWords = wordCount >= 4 ? 2 : 1;

  // Subtle breathing zoom 1.0 -> 1.03
  const camScale = interpolate(localFrame, [0, durationFrames], [1.0, 1.03], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#1c1c1e',
        fontFamily: FONT_INTER,
        overflow: 'hidden',
      }}
    >
      <AbsoluteFill
        style={{
          transform: `scale(${camScale})`,
          transformOrigin: 'center center',
        }}
      >
        {/* Top iOS Status Bar (time default "02:46", battery icon) */}
        <div
          style={{
            position: 'absolute',
            top: 205,
            left: 72,
            right: 72,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span
            style={{
              fontSize: 42,
              fontWeight: 600,
              color: '#ffffff',
              letterSpacing: '0.02em',
            }}
          >
            {song.fakeUi.notesTime || '02:46'}
          </span>

          {/* Signal + Battery Indicator */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
            <span style={{ fontSize: 40, fontWeight: 600, color: 'rgba(255,255,255,0.85)' }}>
              5G
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <div
                style={{
                  width: 78,
                  height: 38,
                  borderRadius: 10,
                  border: '3px solid rgba(255,255,255,0.8)',
                  padding: 4,
                  boxSizing: 'border-box',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <div
                  style={{
                    width: '62%',
                    height: '100%',
                    borderRadius: 5,
                    backgroundColor: song.theme.yellow,
                  }}
                />
              </div>
              <div
                style={{
                  width: 6,
                  height: 16,
                  borderRadius: '0 4px 4px 0',
                  backgroundColor: 'rgba(255,255,255,0.8)',
                }}
              />
            </div>
          </div>
        </div>

        {/* Navigation Bar: yellow "< Notes" (44px) and "Done" at right */}
        <div
          style={{
            position: 'absolute',
            top: 300,
            left: 72,
            right: 72,
            paddingBottom: 28,
            borderBottom: '2px solid rgba(255,255,255,0.1)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              fontSize: 44,
              fontWeight: 600,
              color: song.theme.yellow,
            }}
          >
            <span style={{ fontSize: 52, lineHeight: 1 }}>‹</span>
            <span>Notes</span>
          </div>

          <div
            style={{
              fontSize: 44,
              fontWeight: 700,
              color: song.theme.yellow,
            }}
          >
            Done
          </div>
        </div>

        {/* Subtle Note Timestamp */}
        <div
          style={{
            position: 'absolute',
            top: 440,
            left: 72,
            right: 72,
            textAlign: 'center',
            fontSize: 40,
            fontWeight: 500,
            color: 'rgba(255,255,255,0.38)',
          }}
        >
          {`${song.fakeUi.lockscreenDate} at ${song.fakeUi.notesTime || '02:46'}`}
        </div>

        {/* Main Lyric Note Text (Inter 96px weight 700 white + yellow caret + wobbly yellow underline) */}
        <div
          style={{
            position: 'absolute',
            top: 590,
            left: 72,
            right: 72,
            fontSize: isVocalise ? 64 : 96,
            fontWeight: 700,
            lineHeight: 1.24,
            color: '#ffffff',
            letterSpacing: '-0.02em',
            opacity: isVocalise ? 0.7 : 1,
          }}
        >
          <Typewriter
            text={text}
            frame={phraseLocalFrame}
            windowFrames={phraseWindowFrames}
            caretColor={song.theme.yellow}
            caretWidth={8}
            highlightLastWords={{
              count: underlineWords,
              color: '#ffffff',
              underline: 'yellow',
            }}
          />
        </div>

        {/* Subtle iOS Notes Bottom Toolbar */}
        <div
          style={{
            position: 'absolute',
            bottom: 240,
            left: 72,
            right: 72,
            paddingTop: 28,
            borderTop: '2px solid rgba(255,255,255,0.1)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            color: song.theme.yellow,
          }}
        >
          {/* Checklist icon */}
          <svg width={52} height={52} viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="9" stroke={song.theme.yellow} strokeWidth="2" />
            <path
              d="M8.5 12.2l2.2 2.2 4.8-4.8"
              stroke={song.theme.yellow}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          {/* Camera icon */}
          <svg width={52} height={52} viewBox="0 0 24 24" fill="none">
            <rect x="3" y="6" width="18" height="13" rx="3" stroke={song.theme.yellow} strokeWidth="2" />
            <circle cx="12" cy="12.5" r="3.2" stroke={song.theme.yellow} strokeWidth="2" />
          </svg>
          {/* Pen icon */}
          <svg width={52} height={52} viewBox="0 0 24 24" fill="none">
            <path
              d="M16.5 3.5l4 4L8 20H4v-4L16.5 3.5z"
              stroke={song.theme.yellow}
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </svg>
          {/* Compose icon */}
          <svg width={52} height={52} viewBox="0 0 24 24" fill="none">
            <rect x="4" y="4" width="16" height="16" rx="3" stroke={song.theme.yellow} strokeWidth="2" />
            <path d="M9 12h6M12 9v6" stroke={song.theme.yellow} strokeWidth="2" strokeLinecap="round" />
          </svg>
        </div>
      </AbsoluteFill>

      <FilmGrain energy={energy} dark />
    </AbsoluteFill>
  );
};
