import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { FilmGrain } from '../components/FilmGrain';
import { FONT_INTER, FONT_MONO } from '../fonts';
import { useSong } from '../hooks/useSong';
import { getSceneContext, type SceneProps } from './types';

function toCamelCase(text: string): string {
  const words = text
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'songMemory';
  return words
    .slice(0, 3)
    .map((w, i) =>
      i === 0 ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
    )
    .join('');
}

interface CodeSegment {
  text: string;
  color: string;
}

function buildStatementTokens(phraseText: string, templateIdx: number): CodeSegment[] {
  const safeText = phraseText.replace(/"/g, "'");
  const mod = templateIdx % 3;
  if (mod === 0) {
    return [
      { text: '  ', color: '#d4d4d4' },
      { text: 'feel', color: '#9cdcfe' },
      { text: '.', color: '#d4d4d4' },
      { text: 'is', color: '#dcdcaa' },
      { text: '(', color: '#d4d4d4' },
      { text: `"${safeText}"`, color: '#ce9178' },
      { text: ');', color: '#d4d4d4' },
    ];
  }
  if (mod === 1) {
    return [
      { text: '  ', color: '#d4d4d4' },
      { text: 'await', color: '#569cd6' },
      { text: ' ', color: '#d4d4d4' },
      { text: 'heart', color: '#9cdcfe' },
      { text: '.', color: '#d4d4d4' },
      { text: 'says', color: '#dcdcaa' },
      { text: '(', color: '#d4d4d4' },
      { text: `"${safeText}"`, color: '#ce9178' },
      { text: ');', color: '#d4d4d4' },
    ];
  }
  return [
    { text: '  ', color: '#d4d4d4' },
    { text: 'return', color: '#569cd6' },
    { text: ' ', color: '#d4d4d4' },
    { text: 'memory', color: '#9cdcfe' },
    { text: '.', color: '#d4d4d4' },
    { text: 'of', color: '#dcdcaa' },
    { text: '(', color: '#d4d4d4' },
    { text: `"${safeText}"`, color: '#ce9178' },
    { text: ');', color: '#d4d4d4' },
  ];
}

function renderSlicedTokens(segments: CodeSegment[], maxChars: number): React.ReactNode[] {
  let remaining = maxChars;
  const out: React.ReactNode[] = [];
  for (let i = 0; i < segments.length; i++) {
    if (remaining <= 0) break;
    const seg = segments[i];
    const slice = seg.text.slice(0, remaining);
    remaining -= slice.length;
    out.push(
      <span key={i} style={{ color: seg.color }}>
        {slice}
      </span>
    );
  }
  return out;
}

const FAKE_FILES = ['song.js', 'heart.ts', 'memory.js', 'notes.md', 'lyrics.json', 'theme.css'];

export const CodeScene: React.FC<SceneProps> = ({ sceneIndex }) => {
  const song = useSong();
  const localFrame = useCurrentFrame();
  const { startFrame, durationFrames, displayLyrics } = getSceneContext(song, sceneIndex);
  const globalFrame = startFrame + localFrame;
  const energy = song.energy(globalFrame);

  const fnName = toCamelCase(song.title);
  const phrases = displayLyrics.slice(0, 3);

  // Build code lines
  const headerSegments: CodeSegment[] = [
    { text: 'function ', color: '#569cd6' },
    { text: fnName, color: '#dcdcaa' },
    { text: '() {', color: '#d4d4d4' },
  ];

  const bodyLines = (
    phrases.length > 0
      ? phrases
      : [{ id: 'fallback', text: song.title, start: 0, end: 3, isVocalise: false, words: [] }]
  ).map((p, idx) => ({
    segments: buildStatementTokens(p.text, idx),
    isVocalise: p.isVocalise,
  }));

  const closingSegments: CodeSegment[] = [{ text: '}', color: '#d4d4d4' }];

  // Typewriter across body statements (~28 chars/s, also ensured to finish by 75% of scene)
  const totalBodyChars = bodyLines.reduce(
    (sum, line) => sum + line.segments.reduce((a, b) => a + b.text.length, 0),
    0
  );
  const charsPerFrame = Math.max(28 / 30, totalBodyChars / Math.max(12, durationFrames * 0.72));
  const typedTotal = Math.min(totalBodyChars, Math.floor(localFrame * charsPerFrame));
  const caretOn = Math.floor(localFrame / 15) % 2 === 0;

  // Camera push-in scale 1 -> 1.12 and rotateY 0 -> -6deg (<= 8deg, perspective 2000px)
  const camScale = interpolate(localFrame, [0, durationFrames], [1.0, 1.12], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const camRotateY = interpolate(localFrame, [0, durationFrames], [0, -6], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Determine how many chars each body line receives
  let charBudget = typedTotal;
  let activeCursorLine = bodyLines.length - 1;
  const lineReveals = bodyLines.map((line, idx) => {
    const lineLen = line.segments.reduce((a, b) => a + b.text.length, 0);
    const revealed = Math.max(0, Math.min(lineLen, charBudget));
    if (charBudget >= 0 && charBudget <= lineLen) {
      activeCursorLine = idx;
    }
    charBudget -= lineLen;
    return revealed;
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#1e1e1e',
        perspective: 2000,
        overflow: 'hidden',
      }}
    >
      {/* Full-bleed VS Code Editor Window */}
      <AbsoluteFill
        style={{
          backgroundColor: '#1e1e1e',
          transform: `scale(${camScale}) rotateY(${camRotateY}deg)`,
          transformOrigin: '46% 50%',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Top Title Bar with 3 macOS dots */}
        <div
          style={{
            height: 120,
            backgroundColor: '#252526',
            borderBottom: '2px solid #333333',
            display: 'flex',
            alignItems: 'center',
            paddingLeft: 48,
            paddingRight: 48,
            gap: 24,
          }}
        >
          <div style={{ display: 'flex', gap: 18 }}>
            <div style={{ width: 28, height: 28, borderRadius: '50%', backgroundColor: '#ff5f56' }} />
            <div style={{ width: 28, height: 28, borderRadius: '50%', backgroundColor: '#ffbd2e' }} />
            <div style={{ width: 28, height: 28, borderRadius: '50%', backgroundColor: '#27c93f' }} />
          </div>
          <div
            style={{
              marginLeft: 28,
              fontFamily: FONT_INTER,
              fontSize: 40,
              fontWeight: 500,
              color: '#cccccc',
            }}
          >
            {`${fnName} — Visual Studio Code`}
          </div>
        </div>

        {/* Tab Bar */}
        <div
          style={{
            height: 92,
            backgroundColor: '#2d2d2d',
            display: 'flex',
            alignItems: 'stretch',
            borderBottom: '2px solid #181818',
          }}
        >
          <div
            style={{
              width: 240,
              backgroundColor: '#252526',
              borderRight: '2px solid #181818',
              display: 'flex',
              alignItems: 'center',
              paddingLeft: 28,
              fontFamily: FONT_INTER,
              fontSize: 40,
              fontWeight: 600,
              color: '#9e9e9e',
            }}
          >
            FILES
          </div>
          <div
            style={{
              backgroundColor: '#1e1e1e',
              borderTop: '4px solid #0a84ff',
              paddingLeft: 36,
              paddingRight: 44,
              display: 'flex',
              alignItems: 'center',
              gap: 16,
              fontFamily: FONT_MONO,
              fontSize: 40,
              fontWeight: 500,
              color: '#ffffff',
            }}
          >
            <span style={{ color: '#f1e05a' }}>JS</span>
            <span>song.js</span>
          </div>
        </div>

        {/* Main Workspace: File Tree + Code Area + Minimap */}
        <div style={{ flex: 1, display: 'flex', position: 'relative' }}>
          {/* Left File Tree (6 fake files) */}
          <div
            style={{
              width: 240,
              backgroundColor: '#252526',
              borderRight: '2px solid #2e2e2e',
              paddingTop: 32,
              paddingLeft: 20,
              paddingRight: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 24,
            }}
          >
            {FAKE_FILES.map((file, fIdx) => (
              <div
                key={file}
                style={{
                  fontFamily: FONT_MONO,
                  fontSize: 40,
                  color: fIdx === 0 ? '#ffffff' : '#858585',
                  backgroundColor: fIdx === 0 ? 'rgba(10,132,255,0.22)' : 'transparent',
                  padding: '8px 10px',
                  borderRadius: 8,
                  overflow: 'hidden',
                  whiteSpace: 'nowrap',
                  textOverflow: 'ellipsis',
                }}
              >
                {file}
              </div>
            ))}
          </div>

          {/* Code Editor Surface */}
          <div
            style={{
              flex: 1,
              paddingTop: 220,
              paddingLeft: 28,
              paddingRight: 76,
              display: 'flex',
              flexDirection: 'column',
              gap: 28,
              fontFamily: FONT_MONO,
              fontSize: 54,
              lineHeight: 1.5,
            }}
          >
            {/* Line 1: function title() { */}
            <div style={{ display: 'flex', alignItems: 'flex-start' }}>
              <span
                style={{
                  width: 68,
                  flexShrink: 0,
                  color: '#6e7681',
                  fontSize: 44,
                  paddingTop: 6,
                }}
              >
                1
              </span>
              <div style={{ flex: 1, wordBreak: 'break-word' }}>
                {renderSlicedTokens(headerSegments, 999)}
              </div>
            </div>

            {/* Body lines with typewriter + block caret */}
            {bodyLines.map((line, bIdx) => {
              const revealed = lineReveals[bIdx];
              const isCursorHere = bIdx === activeCursorLine;
              return (
                <div
                  key={bIdx}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    opacity: line.isVocalise ? 0.68 : 1,
                    fontSize: line.isVocalise ? 44 : 54,
                  }}
                >
                  <span
                    style={{
                      width: 68,
                      flexShrink: 0,
                      color: isCursorHere ? '#c6c6c6' : '#6e7681',
                      fontSize: 44,
                      paddingTop: 6,
                    }}
                  >
                    {bIdx + 2}
                  </span>
                  <div style={{ flex: 1, wordBreak: 'break-word' }}>
                    {renderSlicedTokens(line.segments, revealed)}
                    {isCursorHere && (
                      <span
                        style={{
                          display: 'inline-block',
                          width: 28,
                          height: 54,
                          backgroundColor: '#569cd6',
                          verticalAlign: '-8px',
                          marginLeft: 4,
                          opacity: caretOn ? 0.95 : 0,
                        }}
                      />
                    )}
                  </div>
                </div>
              );
            })}

            {/* Closing brace */}
            <div style={{ display: 'flex', alignItems: 'flex-start' }}>
              <span
                style={{
                  width: 68,
                  flexShrink: 0,
                  color: '#6e7681',
                  fontSize: 44,
                  paddingTop: 6,
                }}
              >
                {bodyLines.length + 2}
              </span>
              <div style={{ flex: 1 }}>{renderSlicedTokens(closingSegments, 999)}</div>
            </div>
          </div>

          {/* Right Minimap Strip */}
          <div
            style={{
              width: 64,
              backgroundColor: '#1b1b1c',
              borderLeft: '2px solid #2b2b2b',
              padding: '48px 10px',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            {Array.from({ length: 24 }, (_, idx) => {
              const barW = 16 + ((idx * 17) % 28);
              const barColor =
                idx % 4 === 0 ? '#569cd6' : idx % 3 === 0 ? '#ce9178' : '#6a737d';
              return (
                <div
                  key={idx}
                  style={{
                    width: barW,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: barColor,
                    opacity: 0.45,
                  }}
                />
              );
            })}
          </div>
        </div>

        {/* Bottom Status Bar */}
        <div
          style={{
            height: 84,
            backgroundColor: '#007acc',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingLeft: 40,
            paddingRight: 40,
            fontFamily: FONT_MONO,
            fontSize: 40,
            fontWeight: 500,
            color: '#ffffff',
          }}
        >
          <span>main*</span>
          <span>UTF-8  JavaScript</span>
        </div>
      </AbsoluteFill>

      <FilmGrain energy={energy} dark />
    </AbsoluteFill>
  );
};
