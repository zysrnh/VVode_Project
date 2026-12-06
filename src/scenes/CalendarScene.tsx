import React from 'react';
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { FilmGrain } from '../components/FilmGrain';
import { StickFigure } from '../components/StickFigure';
import { FONT_INTER } from '../fonts';
import { useSong } from '../hooks/useSong';
import { getActivePhraseForLocalFrame, getSceneContext, type SceneProps } from './types';

const DAY_HEADERS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

const CHIPS_BY_DAY: Record<number, { label: string; color: string }> = {
  3: { label: 'Live', color: '#1a73e8' },
  6: { label: 'Night', color: '#0b8043' },
  11: { label: 'Echo', color: '#1a73e8' },
  14: { label: 'Save', color: '#d93025' },
  19: { label: 'Memo', color: '#0b8043' },
  24: { label: 'Song', color: '#1a73e8' },
  28: { label: 'End', color: '#d93025' },
};

function cubicBezier(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const u = 1 - t;
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
}

export const CalendarScene: React.FC<SceneProps> = ({ sceneIndex }) => {
  const song = useSong();
  const localFrame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { startFrame, durationFrames, displayLyrics } = getSceneContext(song, sceneIndex);
  const globalFrame = startFrame + localFrame;
  const energy = song.energy(globalFrame);

  const { phrase } = getActivePhraseForLocalFrame(displayLyrics, localFrame, durationFrames);
  const lyricText = phrase?.text || song.title;
  const isVocalise = phrase?.isVocalise ?? false;

  // Giant ghost word = longest word in lyric phrase
  const words = lyricText.split(/\s+/).filter(Boolean);
  const ghostWord =
    words.reduce((longest, w) => (w.length > longest.length ? w : longest), words[0] || song.title)
      .replace(/[^a-zA-Z0-9]/g, '') || 'MEMORY';

  const year = song.fakeUi.calendarYear || 2026;
  const monthIdx = song.fakeUi.calendarMonthIndex ?? 11;
  const targetDay = Math.min(28, Math.max(1, song.fakeUi.calendarDay || 5));

  const firstWeekday = new Date(year, monthIdx, 1).getDay();
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const cells = Array.from({ length: 35 }, (_, idx) => {
    const dayNum = idx - firstWeekday + 1;
    return dayNum >= 1 && dayNum <= daysInMonth ? dayNum : null;
  });

  // Cursor travels along Bezier path -> clicks target cell around frame 16 -> popup springs open at frame 18 -> Yes pressed at frame 42
  const cursorT = interpolate(localFrame, [0, 16], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const targetCellIdx = firstWeekday + targetDay - 1;
  const targetCol = targetCellIdx % 7;
  const targetRow = Math.floor(targetCellIdx / 7);
  const clickX = 56 + targetCol * 138 + 69;
  const clickY = 470 + targetRow * 240 + 110;

  const cursorX = cubicBezier(860, 740, 260, clickX, cursorT);
  const cursorY = cubicBezier(360, 820, 620, clickY, cursorT);

  const rippleProg = interpolate(localFrame, [15, 30], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const popupSpring = spring({
    frame: Math.max(0, localFrame - 17),
    fps,
    config: { damping: 14, stiffness: 155 },
  });

  const yesPressed = localFrame >= Math.min(40, Math.floor(durationFrames * 0.5));
  const yesSpring = spring({
    frame: Math.max(0, localFrame - Math.min(40, Math.floor(durationFrames * 0.5))),
    fps,
    config: { damping: 12, stiffness: 200 },
  });

  // Exit zoomThrough acceleration in final 10 frames
  const exitZoom = interpolate(
    localFrame,
    [Math.max(1, durationFrames - 10), durationFrames],
    [1.0, 1.22],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#ffffff',
        fontFamily: FONT_INTER,
        overflow: 'hidden',
        transform: `scale(${exitZoom})`,
        transformOrigin: '50% 54%',
      }}
    >
      {/* Top Google Calendar Header Bar */}
      <div
        style={{
          height: 310,
          paddingTop: 195,
          paddingLeft: 48,
          paddingRight: 48,
          borderBottom: '3px solid #e0e3e8',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: '#ffffff',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
          <div
            style={{
              width: 72,
              height: 72,
              borderRadius: 16,
              backgroundColor: '#1a73e8',
              color: '#ffffff',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              fontSize: 40,
              fontWeight: 700,
            }}
          >
            {targetDay}
          </div>
          <div style={{ fontSize: 46, fontWeight: 700, color: '#202124' }}>
            {song.fakeUi.calendarMonthYear}
          </div>
        </div>

        {/* Navigation Arrows */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 24,
            fontSize: 44,
            fontWeight: 600,
            color: '#5f6368',
          }}
        >
          <span>‹</span>
          <span>›</span>
        </div>
      </div>

      {/* Day-of-Week Header Row */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(7, 1fr)',
          paddingLeft: 28,
          paddingRight: 28,
          height: 82,
          alignItems: 'center',
          borderBottom: '2px solid #e8eaed',
          backgroundColor: '#f8f9fa',
        }}
      >
        {DAY_HEADERS.map((d) => (
          <div
            key={d}
            style={{
              textAlign: 'center',
              fontSize: 40,
              fontWeight: 600,
              color: '#5f6368',
            }}
          >
            {d}
          </div>
        ))}
      </div>

      {/* Full-Bleed Month Grid (5 rows x 7 cols) */}
      <div
        style={{
          flex: 1,
          display: 'grid',
          gridTemplateColumns: 'repeat(7, 1fr)',
          gridTemplateRows: 'repeat(5, 1fr)',
          paddingLeft: 28,
          paddingRight: 28,
          paddingBottom: 40,
        }}
      >
        {cells.map((dayNum, idx) => {
          const isTarget = dayNum === targetDay;
          const chip = dayNum ? CHIPS_BY_DAY[dayNum] : undefined;
          return (
            <div
              key={idx}
              style={{
                borderRight: (idx + 1) % 7 === 0 ? 'none' : '2px solid #ebedf0',
                borderBottom: '2px solid #ebedf0',
                padding: '14px 8px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 12,
                backgroundColor: isTarget ? 'rgba(26,115,232,0.08)' : '#ffffff',
              }}
            >
              {dayNum !== null && (
                <div
                  style={{
                    width: 62,
                    height: 62,
                    borderRadius: '50%',
                    backgroundColor: isTarget ? '#1a73e8' : 'transparent',
                    color: isTarget ? '#ffffff' : '#3c4043',
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'center',
                    fontSize: 40,
                    fontWeight: isTarget ? 700 : 500,
                  }}
                >
                  {dayNum}
                </div>
              )}

              {chip && (
                <div
                  style={{
                    width: '92%',
                    borderRadius: 10,
                    backgroundColor: chip.color,
                    color: '#ffffff',
                    fontSize: 40,
                    fontWeight: 600,
                    padding: '4px 6px',
                    textAlign: 'center',
                    overflow: 'hidden',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {chip.label}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* StickFigure "walk" strolling along top of the popup / grid */}
      <div
        style={{
          position: 'absolute',
          top: 560,
          left: 80,
          zIndex: 24,
          pointerEvents: 'none',
        }}
      >
        <StickFigure
          pose="walk"
          frame={localFrame}
          color="#1f1f1f"
          strokeWidth={8}
          scale={0.78}
          walkDistance={340}
        />
      </div>

      {/* Click Ripple at Date */}
      {localFrame >= 15 && localFrame <= 32 && (
        <div
          style={{
            position: 'absolute',
            left: clickX - 80,
            top: clickY - 80,
            width: 160,
            height: 160,
            borderRadius: '50%',
            border: '6px solid #1a73e8',
            transform: `scale(${0.2 + rippleProg * 1.4})`,
            opacity: 1 - rippleProg,
            zIndex: 18,
          }}
        />
      )}

      {/* Event Popup Card (880px wide, radius 28, shadow) */}
      <div
        style={{
          position: 'absolute',
          left: 100,
          top: 800,
          width: 880,
          borderRadius: 28,
          backgroundColor: '#ffffff',
          border: '3px solid #d2e3fc',
          boxShadow: '0 34px 100px rgba(26, 52, 96, 0.28), 0 8px 26px rgba(0,0,0,0.12)',
          padding: '42px 48px 46px 48px',
          boxSizing: 'border-box',
          zIndex: 25,
          overflow: 'hidden',
          opacity: popupSpring,
          transform: `scale(${0.82 + popupSpring * 0.18}) translateY(${(1 - popupSpring) * 60}px)`,
        }}
      >
        {/* Giant Ghost Word (160px, 12% opacity blue) behind the title */}
        <div
          style={{
            position: 'absolute',
            right: -10,
            top: 90,
            fontSize: 160,
            fontWeight: 800,
            color: 'rgba(26, 115, 232, 0.12)',
            lineHeight: 0.95,
            whiteSpace: 'nowrap',
            pointerEvents: 'none',
            userSelect: 'none',
          }}
        >
          {ghostWord}
        </div>

        {/* Top Chip Row: "Going: Yes" */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 26,
            position: 'relative',
            zIndex: 2,
          }}
        >
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 14,
              backgroundColor: '#e8f0fe',
              color: '#1a73e8',
              borderRadius: 999,
              padding: '10px 26px',
              fontSize: 40,
              fontWeight: 700,
            }}
          >
            <span>●</span>
            <span>Going: Yes</span>
          </div>
          <span style={{ fontSize: 44, color: '#5f6368', fontWeight: 600 }}>✕</span>
        </div>

        {/* Title Row with Lyric Phrase (64px) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: 22,
            position: 'relative',
            zIndex: 2,
          }}
        >
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              backgroundColor: '#1a73e8',
              marginTop: 22,
              flexShrink: 0,
            }}
          />
          <div
            style={{
              fontSize: isVocalise ? 48 : 64,
              fontWeight: 800,
              lineHeight: 1.18,
              color: '#1f1f1f',
              opacity: isVocalise ? 0.7 : 1,
            }}
          >
            {lyricText}
          </div>
        </div>

        {/* Date Row */}
        <div
          style={{
            marginTop: 28,
            paddingLeft: 56,
            fontSize: 40,
            fontWeight: 500,
            color: '#5f6368',
            position: 'relative',
            zIndex: 2,
          }}
        >
          {`${song.fakeUi.lockscreenDate} • All day`}
        </div>

        {/* Going? Yes / No / Maybe */}
        <div
          style={{
            marginTop: 40,
            paddingTop: 32,
            borderTop: '2px solid #e8eaed',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            position: 'relative',
            zIndex: 2,
          }}
        >
          <span style={{ fontSize: 40, fontWeight: 600, color: '#3c4043' }}>Going?</span>
          <div style={{ display: 'flex', gap: 18 }}>
            <div
              style={{
                padding: '14px 36px',
                borderRadius: 999,
                backgroundColor: yesPressed ? '#1a73e8' : '#ffffff',
                border: '3px solid #1a73e8',
                color: yesPressed ? '#ffffff' : '#1a73e8',
                fontSize: 40,
                fontWeight: 700,
                transform: `scale(${yesPressed ? 1 + (1 - yesSpring) * 0.14 : 1})`,
                boxShadow: yesPressed ? '0 10px 26px rgba(26,115,232,0.38)' : 'none',
              }}
            >
              {yesPressed ? '✓ Yes' : 'Yes'}
            </div>
            <div
              style={{
                padding: '14px 30px',
                borderRadius: 999,
                border: '2px solid #dadce0',
                color: '#5f6368',
                fontSize: 40,
                fontWeight: 600,
              }}
            >
              No
            </div>
            <div
              style={{
                padding: '14px 28px',
                borderRadius: 999,
                border: '2px solid #dadce0',
                color: '#5f6368',
                fontSize: 40,
                fontWeight: 600,
              }}
            >
              Maybe
            </div>
          </div>
        </div>
      </div>

      {/* Arrow Cursor */}
      {localFrame < 22 && (
        <svg
          width={68}
          height={68}
          viewBox="0 0 32 32"
          style={{
            position: 'absolute',
            left: cursorX,
            top: cursorY,
            zIndex: 35,
            filter: 'drop-shadow(0 6px 10px rgba(0,0,0,0.35))',
          }}
        >
          <path
            d="M4 2 L4 26 L11 20 L16 30 L20 28 L15 18 L24 18 Z"
            fill="#111111"
            stroke="#ffffff"
            strokeWidth="2"
          />
        </svg>
      )}

      <FilmGrain energy={energy} dark={false} grainOpacity={0.025} />
    </AbsoluteFill>
  );
};
