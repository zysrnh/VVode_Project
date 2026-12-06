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
import type { CodeLanguage, LyricLine } from '../types/song';

interface SyntaxToken {
  text: string;
  color: string;
  glow?: string;
  italic?: boolean;
  isString?: boolean;
  isKeyword?: boolean;
}

const KEYWORDS = new Set([
  'async',
  'function',
  'def',
  'if',
  'else',
  'elif',
  'return',
  'await',
  'throw',
  'raise',
  'new',
  'const',
  'let',
  'var',
  'try',
  'catch',
  'while',
  'for',
  'true',
  'false',
  'null',
  'None',
  'export',
]);

function slugCamel(title: string): string {
  const words = title
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'untitledSong';
  return words
    .slice(0, 3)
    .map((w, i) =>
      i === 0 ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
    )
    .join('');
}

function slugSnake(title: string): string {
  const words = title
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'untitled_song';
  return words
    .slice(0, 3)
    .map((w) => w.toLowerCase())
    .join('_');
}

function getLangChrome(codeLang: CodeLanguage, title: string): {
  fileName: string;
  neighborTab: string;
  badgeText: string;
  badgeColor: string;
  headerCode: string;
  closingCode: string;
  fnLabel: string;
} {
  const camel = slugCamel(title);
  const snake = slugSnake(title);

  if (codeLang === 'php') {
    return {
      fileName: `${camel}.php`,
      neighborTab: 'SongController.php',
      badgeText: 'PHP',
      badgeColor: '#8892bf',
      headerCode: `function ${camel}($kamu) {`,
      closingCode: '}',
      fnLabel: `fn ${camel}`,
    };
  }
  if (codeLang === 'py') {
    return {
      fileName: `${snake}.py`,
      neighborTab: 'lyrics.py',
      badgeText: 'PY',
      badgeColor: '#facc15',
      headerCode: `async def ${snake}(kamu):`,
      closingCode: '# selesai',
      fnLabel: `def ${snake}`,
    };
  }
  if (codeLang === 'tsx') {
    const pascal = camel.charAt(0).toUpperCase() + camel.slice(1);
    return {
      fileName: `${pascal}.tsx`,
      neighborTab: 'App.tsx',
      badgeText: 'TSX',
      badgeColor: '#38bdf8',
      headerCode: `export function ${pascal}() {`,
      closingCode: '}',
      fnLabel: `<${pascal} />`,
    };
  }
  return {
    fileName: `${camel}.ts`,
    neighborTab: 'memories.ts',
    badgeText: 'TS',
    badgeColor: '#3b82f6',
    headerCode: `async function ${camel}(kamu) {`,
    closingCode: '}',
    fnLabel: `fn ${camel}`,
  };
}

function tokenizeCode(code: string): SyntaxToken[] {
  const trimmed = code.trimStart();
  if (trimmed.startsWith('//') || trimmed.startsWith('#')) {
    return [
      {
        text: code,
        color: '#f472b6',
        glow: '0 0 18px rgba(244,114,182,0.45)',
        italic: true,
      },
    ];
  }

  const tokens: SyntaxToken[] = [];
  // Matches: strings, JSX tags, PHP $vars, identifiers, arrow/ops, punctuation, spaces
  const regex =
    /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`|<\/?[A-Z][A-Za-z0-9]*|\$[A-Za-z_][A-Za-z0-9_]*|[A-Za-z_][A-Za-z0-9_]*|->|=>|\/>|[(){}\[\].,;:=<>!?+\-/*]|\s+)/g;

  let lastIndex = 0;
  let m: RegExpExecArray | null;

  while ((m = regex.exec(code)) !== null) {
    if (m.index > lastIndex) {
      tokens.push({ text: code.slice(lastIndex, m.index), color: '#cbd5e1' });
    }
    const piece = m[0];
    lastIndex = m.index + piece.length;

    if (/^\s+$/.test(piece)) {
      tokens.push({ text: piece, color: '#cbd5e1' });
    } else if (
      (piece.startsWith('"') && piece.endsWith('"')) ||
      (piece.startsWith("'") && piece.endsWith("'")) ||
      (piece.startsWith('`') && piece.endsWith('`'))
    ) {
      tokens.push({
        text: piece,
        color: '#ffe082',
        glow: '0 0 22px rgba(255, 214, 102, 0.42)',
        isString: true,
      });
    } else if (piece.startsWith('<')) {
      tokens.push({
        text: piece,
        color: '#38bdf8',
        glow: '0 0 16px rgba(56,189,248,0.4)',
      });
    } else if (piece.startsWith('$')) {
      tokens.push({
        text: piece,
        color: '#ff5c7c',
        glow: '0 0 16px rgba(255,92,124,0.38)',
      });
    } else if (KEYWORDS.has(piece)) {
      tokens.push({
        text: piece,
        color: '#c77dff',
        glow: '0 0 18px rgba(199,125,255,0.42)',
        isKeyword: true,
      });
    } else if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(piece)) {
      // Check if immediately followed by "(" -> function call in electric blue
      const nextChar = code.slice(lastIndex).trimStart()[0];
      if (nextChar === '(') {
        tokens.push({
          text: piece,
          color: '#60a5fa',
          glow: '0 0 16px rgba(96,165,250,0.42)',
        });
      } else {
        tokens.push({
          text: piece,
          color: '#ff5c7c',
          glow: '0 0 14px rgba(255,92,124,0.32)',
        });
      }
    } else if (piece === '{' || piece === '}') {
      tokens.push({ text: piece, color: '#c77dff' });
    } else {
      tokens.push({ text: piece, color: '#7c8db5' });
    }
  }

  if (lastIndex < code.length) {
    tokens.push({ text: code.slice(lastIndex), color: '#cbd5e1' });
  }

  return tokens;
}

function renderSlicedTokens(
  tokens: SyntaxToken[],
  maxChars: number,
  isActive: boolean,
  hasErrorSquiggle: boolean
): React.ReactNode[] {
  let remaining = maxChars;
  const out: React.ReactNode[] = [];
  let squiggleApplied = false;

  for (let i = 0; i < tokens.length; i++) {
    if (remaining <= 0) break;
    const tok = tokens[i];
    const slice = tok.text.slice(0, remaining);
    remaining -= slice.length;

    const showSquiggle =
      hasErrorSquiggle && !squiggleApplied && tok.isString && slice.length >= 3;
    if (showSquiggle) squiggleApplied = true;

    out.push(
      <span
        key={i}
        style={{
          color: tok.color,
          fontStyle: tok.italic ? 'italic' : 'normal',
          fontWeight: tok.isString ? 600 : tok.isKeyword ? 600 : 500,
          textShadow: isActive && tok.glow ? tok.glow : 'none',
          textDecorationLine: showSquiggle ? 'underline' : 'none',
          textDecorationStyle: showSquiggle ? 'wavy' : 'solid',
          textDecorationColor: showSquiggle ? '#ef4444' : 'transparent',
          textUnderlineOffset: showSquiggle ? '8px' : undefined,
        }}
      >
        {slice}
      </span>
    );
  }
  return out;
}

function getLineCodeText(line: LyricLine, codeLang: CodeLanguage): {
  code: string;
  indent: number;
  errorHint?: string;
  autocomplete?: string[];
} {
  if (line.codeLine?.code) {
    return line.codeLine;
  }
  const safe = line.text.replace(/"/g, "'");
  if (line.isVocalise) {
    return { code: codeLang === 'py' ? `# ${safe}` : `// ${safe}`, indent: 1 };
  }
  if (codeLang === 'php') {
    return { code: `$aku->rasa("${safe}");`, indent: 1 };
  }
  if (codeLang === 'py') {
    return { code: `aku("${safe}")`, indent: 1 };
  }
  if (codeLang === 'tsx') {
    return { code: `<Lirik text="${safe}" />`, indent: 1 };
  }
  return { code: `aku.rasa("${safe}");`, indent: 1 };
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export const CodeFlowScene: React.FC = () => {
  const song = useSong();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const timeSec = frame / fps;
  const energy = song.energy(frame);
  const beatPulse = song.beatPulse(frame);

  const chrome = getLangChrome(song.codeLang, song.title);
  const lyrics = song.lyrics;

  // Build editor rows: [0] header, [1..N] lyric code lines, [N+1] closing brace
  const codeEntries = lyrics.map((line) => ({
    line,
    meta: getLineCodeText(line, song.codeLang),
  }));

  const firstLyricStart = lyrics.length > 0 ? lyrics[0].start : 2.0;
  const lastLyricEnd =
    lyrics.length > 0 ? lyrics[lyrics.length - 1].end : Math.max(2, song.durationSec - 1);

  // Header types smoothly during intro (0s -> min(firstLyricStart * 0.85, 2.2s))
  const headerTypeEndSec = Math.max(0.9, Math.min(2.2, firstLyricStart * 0.8));
  const headerProgress = interpolate(timeSec, [0.15, headerTypeEndSec], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const headerRevealed = Math.floor(headerProgress * chrome.headerCode.length);

  // Determine active lyric index (the line currently being sung, or most recently started)
  let activeIdx = -1;
  for (let i = 0; i < lyrics.length; i++) {
    if (timeSec >= lyrics[i].start - 0.12) {
      activeIdx = i;
    }
  }

  // Row height in virtual editor (generous spacing so text is super easy to read & never crowded)
  const ROW_STEP = 152;
  const HEADER_Y = 0;
  const targetRowIndex = activeIdx >= 0 ? activeIdx + 1 : 0;

  // Smooth vertical camera follow using spring-like transitions between rows
  let smoothRow = 0;
  for (let i = 0; i < lyrics.length; i++) {
    const startFrame = Math.max(0, Math.round((lyrics[i].start - 0.15) * fps));
    const stepSpring = spring({
      frame: Math.max(0, frame - startFrame),
      fps,
      config: { damping: 18, stiffness: 115, mass: 0.9 },
    });
    smoothRow += stepSpring;
  }

  // Keep active row comfortably centered near y = 890 (middle of 1920 vertical frame)
  const scrollOffsetY = 890 - (HEADER_Y + smoothRow * ROW_STEP);

  // Gentle, non-dizzying 3D monitor perspective (max +-2.5deg so text stays super crisp & readable)
  const tiltY = Math.sin(timeSec * 0.45) * 2.2;
  const tiltX = 2.6 + Math.cos(timeSec * 0.35) * 0.8;
  const microZoom = 1.01 + energy * 0.025 + beatPulse * 0.015;

  const caretBlink = Math.floor(frame / 14) % 2 === 0;
  const progressRatio = Math.min(1, Math.max(0, timeSec / Math.max(1, song.durationSec)));

  // Fade out softly in final 18 frames
  const totalFrames = Math.max(1, Math.ceil(song.durationSec * fps));
  const outroFade = interpolate(frame, [Math.max(0, totalFrames - 18), totalFrames], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Closing line appears after final lyric completes
  const showClosing = timeSec >= lastLyricEnd - 0.2;
  const closingOpacity = showClosing
    ? interpolate(timeSec, [lastLyricEnd - 0.2, lastLyricEnd + 0.4], [0, 0.72], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      })
    : 0;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#04050a',
        fontFamily: FONT_MONO,
        overflow: 'hidden',
      }}
    >
      {/* Subtle OLED Ambient Glow reacting gently to audio energy */}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '48%',
          width: 1100,
          height: 900,
          transform: `translate(-50%, -50%) scale(${1 + energy * 0.08})`,
          background: `radial-gradient(ellipse at center, rgba(96, 165, 250, ${(
            0.09 +
            energy * 0.06
          ).toFixed(3)}) 0%, rgba(199, 125, 255, ${(0.05 + beatPulse * 0.04).toFixed(
            3
          )}) 45%, transparent 75%)`,
          filter: 'blur(70px)',
          pointerEvents: 'none',
        }}
      />

      {/* Top VS Code Chrome (Tabs + Breadcrumb, inside safe zone) */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          zIndex: 30,
          backgroundColor: 'rgba(7, 9, 16, 0.94)',
          borderBottom: '2px solid rgba(148, 163, 184, 0.12)',
          paddingTop: 110,
        }}
      >
        {/* Tab Row */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            paddingLeft: 44,
            paddingRight: 44,
            height: 76,
          }}
        >
          {/* Active File Tab */}
          <div
            style={{
              height: '100%',
              backgroundColor: '#0c0f1a',
              borderTop: `3px solid ${chrome.badgeColor}`,
              borderLeft: '1px solid rgba(148,163,184,0.14)',
              borderRight: '1px solid rgba(148,163,184,0.14)',
              paddingLeft: 26,
              paddingRight: 28,
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              borderRadius: '8px 8px 0 0',
            }}
          >
            <span
              style={{
                fontSize: 24,
                fontWeight: 800,
                color: chrome.badgeColor,
                letterSpacing: '0.03em',
              }}
            >
              {chrome.badgeText}
            </span>
            <span
              style={{
                fontSize: 30,
                fontWeight: 600,
                color: '#f1f5f9',
              }}
            >
              {chrome.fileName}
            </span>
            <span
              style={{
                width: 12,
                height: 12,
                borderRadius: '50%',
                backgroundColor: '#ffe082',
                boxShadow: '0 0 12px rgba(255,224,130,0.8)',
              }}
            />
          </div>

          {/* Secondary Dim Tab */}
          <div
            style={{
              height: '100%',
              paddingLeft: 22,
              paddingRight: 22,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              opacity: 0.42,
            }}
          >
            <span style={{ fontSize: 22, fontWeight: 700, color: '#94a3b8' }}>
              {chrome.badgeText}
            </span>
            <span style={{ fontSize: 28, color: '#94a3b8' }}>{chrome.neighborTab}</span>
          </div>
        </div>

        {/* Breadcrumb Bar */}
        <div
          style={{
            height: 54,
            backgroundColor: '#070911',
            borderTop: '1px solid rgba(148,163,184,0.08)',
            paddingLeft: 52,
            paddingRight: 52,
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            fontSize: 24,
            color: '#64748b',
          }}
        >
          <span>src</span>
          <span>›</span>
          <span style={{ color: '#94a3b8' }}>{chrome.fileName}</span>
          <span>›</span>
          <span style={{ color: '#c77dff', fontWeight: 600 }}>{chrome.fnLabel}</span>
        </div>
      </div>

      {/* 3D Monitor Perspective Stage */}
      <AbsoluteFill
        style={{
          perspective: 1800,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 0,
            bottom: 0,
            transform: `scale(${microZoom.toFixed(4)}) rotateX(${tiltX.toFixed(2)}deg) rotateY(${tiltY.toFixed(2)}deg)`,
            transformOrigin: '50% 50%',
          }}
        >
          {/* Scrolling Code Canvas */}
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: scrollOffsetY,
              paddingLeft: 44,
              paddingRight: 44,
            }}
          >
            {/* Row 0: Function Header */}
            {(() => {
              const isHeaderActive = activeIdx === -1;
              const headerTokens = tokenizeCode(chrome.headerCode);
              return (
                <div
                  style={{
                    height: ROW_STEP,
                    display: 'flex',
                    alignItems: 'center',
                    position: 'relative',
                    paddingLeft: 18,
                    paddingRight: 18,
                    borderRadius: 10,
                    backgroundColor: isHeaderActive
                      ? 'rgba(56, 189, 248, 0.07)'
                      : 'transparent',
                    borderLeft: isHeaderActive
                      ? '5px solid #38bdf8'
                      : '5px solid transparent',
                    opacity: isHeaderActive ? 1 : 0.45,
                  }}
                >
                  <span
                    style={{
                      width: 66,
                      flexShrink: 0,
                      fontSize: 32,
                      color: isHeaderActive ? '#94a3b8' : '#334155',
                      userSelect: 'none',
                    }}
                  >
                    01
                  </span>
                  <div
                    style={{
                      flex: 1,
                      fontSize: 42,
                      lineHeight: 1.25,
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-word',
                    }}
                  >
                    {renderSlicedTokens(headerTokens, headerRevealed, isHeaderActive, false)}
                    {isHeaderActive && (
                      <span
                        style={{
                          display: 'inline-block',
                          width: 5,
                          height: '1.08em',
                          backgroundColor: '#fff8e7',
                          marginLeft: 3,
                          verticalAlign: '-0.14em',
                          boxShadow:
                            '0 0 16px 3px rgba(255,224,130,0.9), 0 0 34px 6px rgba(199,125,255,0.5)',
                          opacity: headerProgress < 1 || caretBlink ? 1 : 0.1,
                        }}
                      />
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Rows 1..N: Synced Lyric Code Lines */}
            {codeEntries.map((entry, idx) => {
              const { line, meta } = entry;
              const rowNum = String(idx + 2).padStart(2, '0');
              const isFuture = idx > activeIdx;
              const isActive = idx === activeIdx;
              const isPast = idx < activeIdx;

              if (isFuture) {
                return <div key={line.id} style={{ height: ROW_STEP }} />;
              }

              // Typewriter timing directly synced to Gemini/LRC vocal start -> end!
              const lineDur = Math.max(0.45, line.end - line.start);
              const typingDur = Math.max(0.35, lineDur * 0.82);
              const elapsed = Math.max(0, timeSec - line.start);
              const typeProgress = isPast
                ? 1
                : interpolate(elapsed, [0, typingDur], [0, 1], {
                    extrapolateLeft: 'clamp',
                    extrapolateRight: 'clamp',
                  });

              const fullCode = meta.code;
              const revealedChars = Math.max(1, Math.ceil(typeProgress * fullCode.length));
              const tokens = tokenizeCode(fullCode);

              // Auto-fit font size so the ENTIRE line fits comfortably inside 1080px without clipping!
              const codeLen = fullCode.length + meta.indent * 2;
              const fontSize =
                codeLen <= 28 ? 44 : codeLen <= 36 ? 39 : codeLen <= 46 ? 34 : 30;

              // Subtle entrance pop when a new line starts
              const lineStartFrame = Math.max(0, Math.round((line.start - 0.08) * fps));
              const entrySpring = spring({
                frame: Math.max(0, frame - lineStartFrame),
                fps,
                config: { damping: 16, stiffness: 170 },
              });

              const indentPx = Math.min(2, meta.indent) * 28;
              const showErrorLens =
                Boolean(meta.errorHint) && (isPast || typeProgress >= 0.78);
              const showAutocomplete =
                isActive &&
                Array.isArray(meta.autocomplete) &&
                meta.autocomplete.length >= 2 &&
                typeProgress > 0.28 &&
                typeProgress < 0.94;

              const distanceFromActive = Math.abs(idx - targetRowIndex + 1);
              const pastOpacity = Math.max(0.18, 0.44 - distanceFromActive * 0.08);

              return (
                <div
                  key={line.id}
                  style={{
                    minHeight: ROW_STEP,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    position: 'relative',
                    paddingLeft: 18,
                    paddingRight: 18,
                    paddingTop: 12,
                    paddingBottom: 12,
                    borderRadius: 10,
                    backgroundColor: isActive
                      ? 'rgba(56, 189, 248, 0.075)'
                      : 'transparent',
                    borderLeft: isActive
                      ? '5px solid #ffe082'
                      : '5px solid transparent',
                    opacity: isActive ? 1 : pastOpacity,
                    transform: isActive
                      ? `translateY(${((1 - entrySpring) * 16).toFixed(1)}px) scale(${(
                          1 +
                          beatPulse * 0.012
                        ).toFixed(4)})`
                      : 'none',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start' }}>
                    {/* Line Number */}
                    <span
                      style={{
                        width: 66,
                        flexShrink: 0,
                        fontSize: 32,
                        paddingTop: 6,
                        color: isActive ? '#e2e8f0' : '#334155',
                        fontWeight: isActive ? 600 : 400,
                        userSelect: 'none',
                      }}
                    >
                      {rowNum}
                    </span>

                    {/* Code Line + Caret + Subtle Mirror Reflection */}
                    <div
                      style={{
                        flex: 1,
                        paddingLeft: indentPx,
                        position: 'relative',
                        minWidth: 0,
                      }}
                    >
                      <div
                        style={{
                          fontSize,
                          lineHeight: 1.32,
                          whiteSpace: 'pre-wrap',
                          wordBreak: 'break-word',
                        }}
                      >
                        {renderSlicedTokens(
                          tokens,
                          revealedChars,
                          isActive,
                          Boolean(meta.errorHint) && typeProgress >= 0.65
                        )}

                        {isActive && (
                          <span
                            style={{
                              display: 'inline-block',
                              width: 5,
                              height: '1.08em',
                              backgroundColor: '#fff8e7',
                              marginLeft: 3,
                              verticalAlign: '-0.14em',
                              boxShadow:
                                '0 0 18px 4px rgba(255,224,130,0.92), 0 0 38px 8px rgba(255,92,124,0.48)',
                              opacity: typeProgress < 1 || caretBlink ? 1 : 0.12,
                            }}
                          />
                        )}
                      </div>

                      {/* Signature Glass-Monitor Reflection underneath active line */}
                      {isActive && (
                        <div
                          style={{
                            position: 'absolute',
                            left: indentPx,
                            right: 0,
                            top: '94%',
                            fontSize,
                            lineHeight: 1.2,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            transform: 'scaleY(-0.68)',
                            transformOrigin: 'top left',
                            opacity: 0.15,
                            filter: 'blur(2px)',
                            pointerEvents: 'none',
                            userSelect: 'none',
                          }}
                        >
                          {renderSlicedTokens(tokens, revealedChars, false, false)}
                        </div>
                      )}

                      {/* Inline VS Code Error Lens hint */}
                      {showErrorLens && meta.errorHint && (
                        <div
                          style={{
                            marginTop: 8,
                            fontSize: 24,
                            color: '#f87171',
                            opacity: isActive ? 0.88 : 0.45,
                            fontStyle: 'italic',
                            textShadow: isActive ? '0 0 14px rgba(239,68,68,0.45)' : 'none',
                          }}
                        >
                          {`! ${meta.errorHint}`}
                        </div>
                      )}

                      {/* VS Code IntelliSense Autocomplete Popup */}
                      {showAutocomplete && meta.autocomplete && (
                        <div
                          style={{
                            position: 'absolute',
                            left: indentPx + 120,
                            top: '108%',
                            width: 390,
                            backgroundColor: '#0e1320',
                            border: '2px solid #26334d',
                            borderRadius: 8,
                            boxShadow: '0 18px 48px rgba(0,0,0,0.75)',
                            overflow: 'hidden',
                            zIndex: 40,
                          }}
                        >
                          {meta.autocomplete.map((opt, optIdx) => {
                            const selected = optIdx === 0;
                            return (
                              <div
                                key={optIdx}
                                style={{
                                  padding: '10px 18px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  backgroundColor: selected ? '#1d4ed8' : 'transparent',
                                  color: selected ? '#ffffff' : '#94a3b8',
                                  fontSize: 26,
                                  fontWeight: selected ? 600 : 400,
                                }}
                              >
                                <span>{`"${opt}"`}</span>
                                <span
                                  style={{
                                    fontSize: 20,
                                    opacity: selected ? 0.85 : 0.5,
                                  }}
                                >
                                  string
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Final Closing Brace */}
            {showClosing && (
              <div
                style={{
                  height: ROW_STEP,
                  display: 'flex',
                  alignItems: 'center',
                  paddingLeft: 18,
                  opacity: closingOpacity,
                }}
              >
                <span style={{ width: 66, fontSize: 32, color: '#334155' }}>
                  {String(codeEntries.length + 2).padStart(2, '0')}
                </span>
                <span style={{ fontSize: 42, color: '#c77dff' }}>{chrome.closingCode}</span>
              </div>
            )}
          </div>
        </div>
      </AbsoluteFill>

      {/* Top & Bottom Soft Dark Vignette (keeps focus effortlessly on the active line) */}
      <div
        style={{
          position: 'absolute',
          top: 230,
          left: 0,
          right: 0,
          height: 220,
          background:
            'linear-gradient(180deg, rgba(4,5,10,0.92) 0%, rgba(4,5,10,0) 100%)',
          pointerEvents: 'none',
          zIndex: 20,
        }}
      />
      <div
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: 440,
          background:
            'linear-gradient(0deg, rgba(4,5,10,0.98) 28%, rgba(4,5,10,0.75) 68%, rgba(4,5,10,0) 100%)',
          pointerEvents: 'none',
          zIndex: 20,
        }}
      />

      {/* Minimal Bottom Now-Playing Status Bar (clean & flat inside safe zone) */}
      <div
        style={{
          position: 'absolute',
          left: 56,
          right: 56,
          bottom: 165,
          zIndex: 35,
          backgroundColor: 'rgba(12, 15, 26, 0.9)',
          border: '2px solid rgba(148, 163, 184, 0.16)',
          borderRadius: 14,
          padding: '20px 24px',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
          fontFamily: FONT_INTER,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <div
            style={{
              width: 82,
              height: 82,
              borderRadius: 10,
              overflow: 'hidden',
              border: '1px solid rgba(255,255,255,0.16)',
              flexShrink: 0,
              backgroundColor: '#111827',
            }}
          >
            <Img
              src={song.cover}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                fontSize: 34,
                fontWeight: 700,
                color: '#f8fafc',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {song.title}
            </div>
            <div
              style={{
                marginTop: 4,
                fontSize: 28,
                fontWeight: 500,
                color: '#94a3b8',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {song.artist}
            </div>
          </div>
          <div
            style={{
              fontFamily: FONT_MONO,
              fontSize: 26,
              color: '#94a3b8',
              flexShrink: 0,
            }}
          >
            {`${formatTime(timeSec)} / ${formatTime(song.durationSec)}`}
          </div>
        </div>

        {/* Progress Bar */}
        <div
          style={{
            width: '100%',
            height: 6,
            borderRadius: 3,
            backgroundColor: 'rgba(148, 163, 184, 0.2)',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: `${(progressRatio * 100).toFixed(2)}%`,
              height: '100%',
              backgroundColor: chrome.badgeColor,
            }}
          />
        </div>
      </div>

      <FilmGrain energy={energy} dark grainOpacity={0.035} />

      {outroFade > 0 && (
        <AbsoluteFill
          style={{
            backgroundColor: '#000000',
            opacity: outroFade,
            zIndex: 80,
          }}
        />
      )}
    </AbsoluteFill>
  );
};
