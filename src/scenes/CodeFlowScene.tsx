import React from 'react';
import {
  AbsoluteFill,
  Easing,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { FilmGrain } from '../components/FilmGrain';
import { FONT_MONO } from '../fonts';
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
  'Error',
  'Exception',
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

function getLangChrome(codeLang: CodeLanguage, title: string, artist: string): {
  fileName: string;
  neighborTab: string;
  badgeText: string;
  badgeColor: string;
  commentLine: string;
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
      commentLine: `// ${artist} — ${title}`,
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
      commentLine: `# ${artist} — ${title}`,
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
      commentLine: `// ${artist} — ${title}`,
      headerCode: `export function ${pascal}() {`,
      closingCode: '}',
      fnLabel: `<${pascal} />`,
    };
  }
  if (codeLang === 'ts') {
    return {
      fileName: `${camel}.ts`,
      neighborTab: 'memories.ts',
      badgeText: 'TS',
      badgeColor: '#3b82f6',
      commentLine: `// ${artist} — ${title}`,
      headerCode: `async function ${camel}(kamu) {`,
      closingCode: '}',
      fnLabel: `fn ${camel}`,
    };
  }
  // Default: JavaScript (.js)
  return {
    fileName: `${camel}.js`,
    neighborTab: 'memories.js',
    badgeText: 'JS',
    badgeColor: '#f7df1e',
    commentLine: `// ${artist} — ${title}`,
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
        glow: '0 0 22px rgba(244,114,182,0.55)',
        italic: true,
      },
    ];
  }

  const tokens: SyntaxToken[] = [];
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
        glow: '0 0 26px rgba(255, 214, 102, 0.55), 0 0 6px rgba(255, 232, 160, 0.4)',
        isString: true,
      });
    } else if (piece.startsWith('<')) {
      tokens.push({
        text: piece,
        color: '#38bdf8',
        glow: '0 0 18px rgba(56,189,248,0.48)',
      });
    } else if (piece.startsWith('$')) {
      tokens.push({
        text: piece,
        color: '#ff5c7c',
        glow: '0 0 18px rgba(255,92,124,0.45)',
      });
    } else if (KEYWORDS.has(piece)) {
      tokens.push({
        text: piece,
        color: '#c77dff',
        glow: '0 0 22px rgba(199,125,255,0.52)',
        isKeyword: true,
      });
    } else if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(piece)) {
      const nextChar = code.slice(lastIndex).trimStart()[0];
      if (nextChar === '(') {
        tokens.push({
          text: piece,
          color: '#60a5fa',
          glow: '0 0 20px rgba(96,165,250,0.5)',
        });
      } else {
        tokens.push({
          text: piece,
          color: '#ff5c7c',
          glow: '0 0 18px rgba(255,92,124,0.42)',
        });
      }
    } else if (piece === '{' || piece === '}') {
      tokens.push({
        text: piece,
        color: '#c77dff',
        glow: '0 0 14px rgba(199,125,255,0.35)',
      });
    } else {
      tokens.push({ text: piece, color: '#7e90b8' });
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
          textUnderlineOffset: showSquiggle ? '9px' : undefined,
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
    return { code: `$rasa = "${safe}";`, indent: 1 };
  }
  if (codeLang === 'py') {
    return { code: `rasa = "${safe}"`, indent: 1 };
  }
  if (codeLang === 'tsx') {
    return { code: `<Lirik text="${safe}" />`, indent: 1 };
  }
  return { code: `const rasa = "${safe}";`, indent: 1 };
}

/**
 * Compute organic typing progress (0..1) that follows vocal word pacing smoothly
 * instead of robotic constant-speed typing.
 */
function computeOrganicTypeProgress(line: LyricLine, timeSec: number): number {
  const lineDur = Math.max(0.45, line.end - line.start);
  const typingDur = Math.max(0.35, lineDur * 0.86);
  const elapsed = timeSec - line.start;
  if (elapsed <= 0) return 0;
  if (elapsed >= typingDur) return 1;

  // Smooth ease-out-in-out curve + subtle keystroke cadence feel
  const raw = elapsed / typingDur;
  const eased = Easing.bezier(0.22, 0.72, 0.36, 1.0)(raw);
  return Math.max(0, Math.min(1, eased));
}

/**
 * Extract trailing auto-close suffix (e.g. `");` or `";`) while cursor is typing inside quotes.
 */
function getAutoCloseGhost(fullCode: string, revealedChars: number): string {
  if (revealedChars >= fullCode.length) return '';
  const visible = fullCode.slice(0, revealedChars);
  const rest = fullCode.slice(revealedChars);
  // Count unescaped double quotes typed so far; if odd, user is inside string literal
  const quoteCount = (visible.match(/"/g) || []).length;
  if (quoteCount % 2 === 1) {
    const closeMatch = rest.match(/"[)\s;{]*$/);
    if (closeMatch) return closeMatch[0];
  }
  return '';
}

export const CodeFlowScene: React.FC = () => {
  const song = useSong();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const timeSec = frame / fps;

  const chrome = getLangChrome(song.codeLang, song.title, song.artist);
  const lyrics = song.lyrics;
  const codeEntries = lyrics.map((line) => ({
    line,
    meta: getLineCodeText(line, song.codeLang),
  }));

  const firstLyricStart = lyrics.length > 0 ? lyrics[0].start : 2.0;
  const lastLyricEnd =
    lyrics.length > 0 ? lyrics[lyrics.length - 1].end : Math.max(2, song.durationSec - 1);

  // Header types smoothly right at the beginning
  const headerTypeEndSec = Math.max(0.8, Math.min(1.6, firstLyricStart * 0.75 + 0.6));
  const headerProgress = interpolate(timeSec, [0.1, headerTypeEndSec], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });
  const headerRevealed = Math.floor(headerProgress * chrome.headerCode.length);

  // Determine currently active lyric index
  let activeIdx = -1;
  for (let i = 0; i < lyrics.length; i++) {
    if (timeSec >= lyrics[i].start - 0.14) {
      activeIdx = i;
    }
  }

  // Compute active line's typing progress (0..1) to drive smooth follow-cursor camera pan!
  let activeTypeProgress = headerProgress;
  if (activeIdx >= 0 && lyrics[activeIdx]) {
    activeTypeProgress = computeOrganicTypeProgress(lyrics[activeIdx], timeSec);
  }

  // Smooth spring vertical scroll tracking across rows (row 0 = comment, row 1 = header, row 2.. = lyrics)
  const ROW_STEP = 166;
  let smoothRow = 1; // starts focused on header row 1
  for (let i = 0; i < lyrics.length; i++) {
    const startFrame = Math.max(0, Math.round((lyrics[i].start - 0.16) * fps));
    const stepSpring = spring({
      frame: Math.max(0, frame - startFrame),
      fps,
      config: { damping: 22, stiffness: 78, mass: 1.15 },
    });
    smoothRow += stepSpring;
  }

  // Center the active line right in the cinematic sweet-spot (y ~ 960 on 1920 height)
  const scrollOffsetY = 960 - smoothRow * ROW_STEP;

  // PURE CINEMATIC CAMERA RIG (NO beat thumping/shake — velvety smooth Steadicam glide!)
  // 1. Gentle follow-cursor horizontal glide (+42px -> -46px as cursor moves right)
  const cursorPanX = interpolate(activeTypeProgress, [0, 1], [42, -46], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // 2. Slow cinematic zoom progression across song + soft breath on each new line
  const songProgress = Math.min(1, Math.max(0, timeSec / Math.max(1, song.durationSec)));
  const baseCinemaZoom = interpolate(songProgress, [0, 0.5, 1], [1.06, 1.13, 1.09], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  let lineBreath = 0;
  if (activeIdx >= 0 && lyrics[activeIdx]) {
    const lineStartFrame = Math.max(0, Math.round((lyrics[activeIdx].start - 0.14) * fps));
    const dt = Math.max(0, frame - lineStartFrame);
    const punchIn = spring({
      frame: dt,
      fps,
      config: { damping: 20, stiffness: 85, mass: 1.1 },
    });
    const settleOut = interpolate(dt, [0, 18, 70], [0, 1, 0], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });
    lineBreath = punchIn * settleOut * 0.032;
  }
  const camScale = baseCinemaZoom + lineBreath;

  // 3. Real angled OLED monitor 3D perspective + ultra-slow organic handheld float
  const floatX = Math.sin(timeSec * 0.52) * 11 + Math.cos(timeSec * 0.31) * 6;
  const floatY = Math.cos(timeSec * 0.44) * 9 + Math.sin(timeSec * 0.27) * 5;
  const camRotateX = 7.2 + Math.sin(timeSec * 0.29) * 1.4;
  const camRotateY =
    -7.5 +
    interpolate(activeTypeProgress, [0, 1], [-2.5, 3.8], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    }) +
    Math.sin(timeSec * 0.23) * 1.6;
  const camRotateZ = -1.9 + Math.cos(timeSec * 0.21) * 0.9;

  const caretBlink = Math.floor(frame / 15) % 2 === 0;

  // Soft fade in (first 14 frames) and fade out (last 22 frames)
  const totalFrames = Math.max(1, Math.ceil(song.durationSec * fps));
  const introFade = interpolate(frame, [0, 14], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const outroFade = interpolate(frame, [Math.max(0, totalFrames - 22), totalFrames], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const showClosing = timeSec >= lastLyricEnd - 0.15;
  const closingOpacity = showClosing
    ? interpolate(timeSec, [lastLyricEnd - 0.15, lastLyricEnd + 0.5], [0, 0.78], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      })
    : 0;

  // Ambient monitor glow follows cursor gently
  const glowShiftX = 50 + (activeTypeProgress - 0.5) * 26;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#030408',
        fontFamily: FONT_MONO,
        overflow: 'hidden',
        opacity: introFade,
      }}
    >
      {/* Subtle OLED Screen Light Spill behind active line */}
      <div
        style={{
          position: 'absolute',
          left: `${glowShiftX.toFixed(1)}%`,
          top: '50%',
          width: 1150,
          height: 780,
          transform: 'translate(-50%, -50%)',
          background:
            'radial-gradient(ellipse at center, rgba(96, 165, 250, 0.11) 0%, rgba(199, 125, 255, 0.06) 42%, rgba(255, 92, 124, 0.03) 65%, transparent 80%)',
          filter: 'blur(75px)',
          pointerEvents: 'none',
        }}
      />

      {/* Unified 3D Cinema Monitor Camera Stage */}
      <AbsoluteFill
        style={{
          perspective: 1200,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: -60,
            right: -60,
            top: -80,
            bottom: -80,
            transform: `translate3d(${(cursorPanX + floatX).toFixed(1)}px, ${floatY.toFixed(
              1
            )}px, 0px) scale(${camScale.toFixed(4)}) rotateX(${camRotateX.toFixed(
              2
            )}deg) rotateY(${camRotateY.toFixed(2)}deg) rotateZ(${camRotateZ.toFixed(2)}deg)`,
            transformOrigin: '50% 50%',
          }}
        >
          {/* Floating Top VS Code Tab Chrome (inside 3D monitor plane so it glides with the screen!) */}
          <div
            style={{
              position: 'absolute',
              top: 170,
              left: 72,
              right: 72,
              zIndex: 25,
              borderBottom: '2px solid rgba(148, 163, 184, 0.14)',
              backgroundColor: 'rgba(6, 8, 15, 0.88)',
              borderRadius: '10px 10px 0 0',
              opacity: 0.86,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                paddingLeft: 18,
                paddingRight: 18,
                height: 68,
              }}
            >
              <div
                style={{
                  height: '100%',
                  backgroundColor: '#0c101d',
                  borderTop: `3px solid ${chrome.badgeColor}`,
                  borderLeft: '1px solid rgba(148,163,184,0.14)',
                  borderRight: '1px solid rgba(148,163,184,0.14)',
                  paddingLeft: 22,
                  paddingRight: 24,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  borderRadius: '8px 8px 0 0',
                }}
              >
                <span
                  style={{
                    fontSize: 22,
                    fontWeight: 800,
                    color: chrome.badgeColor,
                    letterSpacing: '0.03em',
                  }}
                >
                  {chrome.badgeText}
                </span>
                <span style={{ fontSize: 28, fontWeight: 600, color: '#f1f5f9' }}>
                  {chrome.fileName}
                </span>
                <span
                  style={{
                    width: 11,
                    height: 11,
                    borderRadius: '50%',
                    backgroundColor: '#ffe082',
                    boxShadow: '0 0 12px rgba(255,224,130,0.85)',
                  }}
                />
              </div>

              <div
                style={{
                  height: '100%',
                  paddingLeft: 20,
                  paddingRight: 20,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  opacity: 0.36,
                }}
              >
                <span style={{ fontSize: 20, fontWeight: 700, color: '#94a3b8' }}>
                  {chrome.badgeText}
                </span>
                <span style={{ fontSize: 26, color: '#94a3b8' }}>{chrome.neighborTab}</span>
              </div>
            </div>

            <div
              style={{
                height: 46,
                backgroundColor: 'rgba(8, 11, 20, 0.92)',
                borderTop: '1px solid rgba(148,163,184,0.08)',
                paddingLeft: 26,
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                fontSize: 22,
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

          {/* Scrolling Code Lines Container */}
          <div
            style={{
              position: 'absolute',
              left: 72,
              right: 72,
              top: scrollOffsetY,
            }}
          >
            {/* Row 0: Subtle Song Comment Header */}
            {(() => {
              const dist = Math.abs(0 - smoothRow);
              const dofBlur = dist > 1.3 ? Math.min(4.5, (dist - 1.1) * 1.35) : 0;
              return (
                <div
                  style={{
                    height: ROW_STEP,
                    display: 'flex',
                    alignItems: 'center',
                    paddingLeft: 18,
                    opacity: Math.max(0.14, 0.55 - dist * 0.12),
                    filter: dofBlur > 0.2 ? `blur(${dofBlur.toFixed(1)}px)` : 'none',
                  }}
                >
                  <span style={{ width: 64, fontSize: 30, color: '#334155' }}>01</span>
                  <span
                    style={{
                      fontSize: 34,
                      color: '#64748b',
                      fontStyle: 'italic',
                    }}
                  >
                    {chrome.commentLine}
                  </span>
                </div>
              );
            })()}

            {/* Row 1: Function Declaration */}
            {(() => {
              const isHeaderActive = activeIdx === -1;
              const headerTokens = tokenizeCode(chrome.headerCode);
              const dist = Math.abs(1 - smoothRow);
              const dofBlur = isHeaderActive
                ? 0
                : Math.min(4.5, Math.max(0, (dist - 0.5) * 1.25));
              const rowOpacity = isHeaderActive
                ? 1
                : Math.max(0.15, 0.52 - dist * 0.11);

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
                      ? 'rgba(56, 189, 248, 0.08)'
                      : 'transparent',
                    borderLeft: isHeaderActive
                      ? `5px solid ${chrome.badgeColor}`
                      : '5px solid transparent',
                    opacity: rowOpacity,
                    filter: dofBlur > 0.2 ? `blur(${dofBlur.toFixed(1)}px)` : 'none',
                  }}
                >
                  <span
                    style={{
                      width: 64,
                      flexShrink: 0,
                      fontSize: 30,
                      color: isHeaderActive ? '#cbd5e1' : '#334155',
                    }}
                  >
                    02
                  </span>
                  <div style={{ flex: 1, fontSize: 40, lineHeight: 1.28 }}>
                    {renderSlicedTokens(headerTokens, headerRevealed, isHeaderActive, false)}
                    {isHeaderActive && (
                      <span
                        style={{
                          display: 'inline-block',
                          width: 5,
                          height: '1.1em',
                          backgroundColor: '#fffdf5',
                          marginLeft: 3,
                          verticalAlign: '-0.15em',
                          boxShadow:
                            '0 0 18px 4px rgba(255,224,130,0.95), 0 0 42px 10px rgba(199,125,255,0.55)',
                          opacity: headerProgress < 1 || caretBlink ? 1 : 0.12,
                        }}
                      />
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Rows 2..N+1: Synced Real JS Lyric Lines */}
            {codeEntries.map((entry, idx) => {
              const { line, meta } = entry;
              const rowIndex = idx + 2;
              const rowNum = String(rowIndex + 1).padStart(2, '0');
              const isFuture = idx > activeIdx;
              const isActive = idx === activeIdx;
              const isPast = idx < activeIdx;

              if (isFuture) {
                return <div key={line.id} style={{ height: ROW_STEP }} />;
              }

              const typeProgress = isPast ? 1 : computeOrganicTypeProgress(line, timeSec);
              const fullCode = meta.code;
              const revealedChars = Math.max(1, Math.ceil(typeProgress * fullCode.length));
              const tokens = tokenizeCode(fullCode);
              const autoCloseGhost = isActive
                ? getAutoCloseGhost(fullCode, revealedChars)
                : '';

              // Fit comfortably inside camera frame without cutting off edges
              const codeLen = fullCode.length + meta.indent * 2;
              const fontSize =
                codeLen <= 28 ? 44 : codeLen <= 36 ? 39 : codeLen <= 45 ? 34 : 30;

              const lineStartFrame = Math.max(0, Math.round((line.start - 0.1) * fps));
              const entrySpring = spring({
                frame: Math.max(0, frame - lineStartFrame),
                fps,
                config: { damping: 20, stiffness: 120 },
              });

              const indentPx = Math.min(2, meta.indent) * 28;
              const showErrorLens =
                Boolean(meta.errorHint) && (isPast || typeProgress >= 0.8);
              const showAutocomplete =
                isActive &&
                Array.isArray(meta.autocomplete) &&
                meta.autocomplete.length >= 2 &&
                typeProgress > 0.25 &&
                typeProgress < 0.92;

              // Optical Depth-of-Field (f/1.4 cinema lens blur on older lines!)
              const dist = Math.abs(rowIndex - smoothRow);
              const dofBlur = isActive
                ? 0
                : Math.min(4.6, Math.max(0, (dist - 0.35) * 1.3));
              const rowOpacity = isActive
                ? 1
                : Math.max(0.14, 0.56 - dist * 0.13);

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
                      ? 'rgba(56, 189, 248, 0.085)'
                      : 'transparent',
                    borderLeft: isActive
                      ? '5px solid #ffe082'
                      : '5px solid transparent',
                    opacity: rowOpacity,
                    filter: dofBlur > 0.2 ? `blur(${dofBlur.toFixed(1)}px)` : 'none',
                    transform: isActive
                      ? `translateY(${((1 - entrySpring) * 18).toFixed(1)}px)`
                      : 'none',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start' }}>
                    <span
                      style={{
                        width: 64,
                        flexShrink: 0,
                        fontSize: 30,
                        paddingTop: 6,
                        color: isActive ? '#e2e8f0' : '#334155',
                        fontWeight: isActive ? 600 : 400,
                      }}
                    >
                      {rowNum}
                    </span>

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
                              height: '1.12em',
                              backgroundColor: '#fffdf5',
                              marginLeft: 2,
                              verticalAlign: '-0.15em',
                              boxShadow:
                                '0 0 18px 4px rgba(255,224,130,0.95), 0 0 44px 10px rgba(255,92,124,0.52)',
                              opacity: typeProgress < 1 || caretBlink ? 1 : 0.14,
                            }}
                          />
                        )}

                        {/* VS Code Auto-Close trailing `");` ghost */}
                        {autoCloseGhost && (
                          <span style={{ color: 'rgba(255, 224, 130, 0.35)' }}>
                            {autoCloseGhost}
                          </span>
                        )}
                      </div>

                      {/* Signature OLED Glass-Monitor Reflection below active line */}
                      {isActive && (
                        <div
                          style={{
                            position: 'absolute',
                            left: indentPx,
                            right: 0,
                            top: '96%',
                            fontSize,
                            lineHeight: 1.2,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            transform: 'scaleY(-0.74)',
                            transformOrigin: 'top left',
                            opacity: 0.22,
                            filter: 'blur(1.8px)',
                            WebkitMaskImage:
                              'linear-gradient(180deg, rgba(0,0,0,0.75) 0%, rgba(0,0,0,0) 90%)',
                            maskImage:
                              'linear-gradient(180deg, rgba(0,0,0,0.75) 0%, rgba(0,0,0,0) 90%)',
                            pointerEvents: 'none',
                            userSelect: 'none',
                          }}
                        >
                          {renderSlicedTokens(tokens, revealedChars, false, false)}
                        </div>
                      )}

                      {/* Inline VS Code Error Lens */}
                      {showErrorLens && meta.errorHint && (
                        <div
                          style={{
                            marginTop: 10,
                            fontSize: 24,
                            color: '#f87171',
                            opacity: isActive ? 0.9 : 0.4,
                            fontStyle: 'italic',
                            textShadow: isActive ? '0 0 16px rgba(239,68,68,0.5)' : 'none',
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
                            left: indentPx + 110,
                            top: '112%',
                            width: 390,
                            backgroundColor: '#0c111e',
                            border: '2px solid #26334d',
                            borderRadius: 8,
                            boxShadow: '0 22px 54px rgba(0,0,0,0.82)',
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
                                    opacity: selected ? 0.88 : 0.5,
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

            {/* Closing Brace */}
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
                <span style={{ width: 64, fontSize: 30, color: '#334155' }}>
                  {String(codeEntries.length + 3).padStart(2, '0')}
                </span>
                <span style={{ fontSize: 42, color: '#c77dff' }}>{chrome.closingCode}</span>
              </div>
            )}
          </div>
        </div>
      </AbsoluteFill>

      {/* Deep Cinematic Optical Lens Vignette (all 4 edges) */}
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(ellipse 88% 72% at 50% 50%, rgba(3,4,8,0) 42%, rgba(3,4,8,0.62) 78%, rgba(2,3,6,0.95) 100%)',
          pointerEvents: 'none',
          zIndex: 30,
        }}
      />

      <FilmGrain energy={0.18} dark grainOpacity={0.04} />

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
