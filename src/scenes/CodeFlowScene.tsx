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

interface CameraShotPreset {
  rotY: number;
  rotX: number;
  rotZ: number;
}

const SHOT_PRESETS: CameraShotPreset[] = [
  { rotY: -11.5, rotX: 9.2, rotZ: -2.8 },
  { rotY: 8.5, rotX: 6.8, rotZ: 2.1 },
  { rotY: -7.5, rotX: 10.4, rotZ: -1.9 },
  { rotY: 11.2, rotX: 7.8, rotZ: 2.6 },
];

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

// Deterministic virtual editor metrics (JetBrains Mono 46px)
const FONT_SIZE = 46;
const CHAR_W = 27.6;
const EDITOR_PAD_LEFT = 80;
const GUTTER_W = 86;
const INDENT_STEP = 40;
const ROW_STEP = 148;
const EDITOR_TOP_OFFSET = 260;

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
        glow: '0 0 26px rgba(244,114,182,0.65), 0 0 8px rgba(244,114,182,0.45)',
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
        glow: '0 0 30px rgba(255, 214, 102, 0.65), 0 0 10px rgba(255, 236, 170, 0.45)',
        isString: true,
      });
    } else if (piece.startsWith('<')) {
      tokens.push({
        text: piece,
        color: '#38bdf8',
        glow: '0 0 22px rgba(56,189,248,0.55)',
      });
    } else if (piece.startsWith('$')) {
      tokens.push({
        text: piece,
        color: '#ff5c7c',
        glow: '0 0 22px rgba(255,92,124,0.52)',
      });
    } else if (KEYWORDS.has(piece)) {
      tokens.push({
        text: piece,
        color: '#c77dff',
        glow: '0 0 26px rgba(199,125,255,0.6)',
        isKeyword: true,
      });
    } else if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(piece)) {
      const nextChar = code.slice(lastIndex).trimStart()[0];
      if (nextChar === '(') {
        tokens.push({
          text: piece,
          color: '#60a5fa',
          glow: '0 0 24px rgba(96,165,250,0.58)',
        });
      } else {
        tokens.push({
          text: piece,
          color: '#ff5c7c',
          glow: '0 0 22px rgba(255,92,124,0.5)',
        });
      }
    } else if (piece === '{' || piece === '}') {
      tokens.push({
        text: piece,
        color: '#c77dff',
        glow: '0 0 18px rgba(199,125,255,0.45)',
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
          textUnderlineOffset: showSquiggle ? '10px' : undefined,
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

function computeOrganicTypeProgress(line: LyricLine, timeSec: number): number {
  const lineDur = Math.max(0.45, line.end - line.start);
  const typingDur = Math.max(0.35, lineDur * 0.86);
  const elapsed = timeSec - line.start;
  if (elapsed <= 0) return 0;
  if (elapsed >= typingDur) return 1;
  const raw = elapsed / typingDur;
  const eased = Easing.bezier(0.2, 0.72, 0.34, 1.0)(raw);
  return Math.max(0, Math.min(1, eased));
}

function getAutoCloseGhost(fullCode: string, revealedChars: number): string {
  if (revealedChars >= fullCode.length) return '';
  const visible = fullCode.slice(0, revealedChars);
  const rest = fullCode.slice(revealedChars);
  const quoteCount = (visible.match(/"/g) || []).length;
  if (quoteCount % 2 === 1) {
    const closeMatch = rest.match(/"[)\s;{]*$/);
    if (closeMatch) return closeMatch[0];
  }
  return '';
}

function getTargetZoomForEntry(meta: {
  code: string;
  errorHint?: string;
  autocomplete?: string[];
}, isVocalise: boolean): number {
  const trimmed = meta.code.trimStart();
  if (isVocalise || trimmed.startsWith('//') || trimmed.startsWith('#')) {
    return 1.44; // Breathing pull-back on comments
  }
  if (meta.errorHint || (meta.autocomplete && meta.autocomplete.length >= 2)) {
    return 1.78; // Intimate macro close-up on emotional/highlight lines
  }
  return 1.64; // Standard macro close-up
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
  const headerTypeEndSec = Math.max(0.85, Math.min(1.8, firstLyricStart * 0.75 + 0.5));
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

  // Compute live caret X & target focal point for every row so the macro camera glides smoothly!
  const headerCaretX =
    EDITOR_PAD_LEFT + GUTTER_W + headerRevealed * CHAR_W;
  const headerFocusX = Math.max(360, headerCaretX - 110);
  const headerFocusY = EDITOR_TOP_OFFSET + 1 * ROW_STEP + ROW_STEP / 2;

  // Build progressive spring-interpolated camera state (focusX, focusY, zoom, rotX, rotY, rotZ)
  let focusX = headerFocusX;
  let focusY = headerFocusY;
  let camZoom = interpolate(timeSec, [0, headerTypeEndSec], [1.34, 1.56], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  });
  let camRotX = SHOT_PRESETS[0].rotX;
  let camRotY = SHOT_PRESETS[0].rotY;
  let camRotZ = SHOT_PRESETS[0].rotZ;

  // Track subtle diagonal cinema whip-blur right as camera glides to a new line
  let whipBlurPx = 0;

  for (let i = 0; i < codeEntries.length; i++) {
    const { line, meta } = codeEntries[i];
    const startFrame = Math.max(0, Math.round((line.start - 0.16) * fps));
    if (frame < startFrame) break;

    const dt = frame - startFrame;
    const glide = spring({
      frame: dt,
      fps,
      config: { damping: 18, stiffness: 86, mass: 1.05 },
    });

    // Subtle 8-frame cinema shutter motion blur during fast diagonal jump to new line
    if (dt >= 0 && dt <= 8) {
      const peak = Math.sin((dt / 8) * Math.PI);
      whipBlurPx = Math.max(whipBlurPx, peak * 2.1);
    }

    const rowIndex = i + 2;
    const typeProg = computeOrganicTypeProgress(line, timeSec);
    const revealed = Math.max(1, Math.ceil(typeProg * meta.code.length));
    const indentPx = Math.min(2, meta.indent) * INDENT_STEP;
    const liveCaretX = EDITOR_PAD_LEFT + GUTTER_W + indentPx + revealed * CHAR_W;

    // Keep the currently typed word centered nicely slightly to the left of the glowing caret
    const lineTargetX = Math.max(360, liveCaretX - 130);
    const lineTargetY = EDITOR_TOP_OFFSET + rowIndex * ROW_STEP + ROW_STEP / 2;

    const baseLineZoom = getTargetZoomForEntry(meta, line.isVocalise);
    // Gentle slow push-in while typing across the line (+0.07 zoom)
    const lineTargetZoom = baseLineZoom + typeProg * 0.07;

    const preset = SHOT_PRESETS[(i + 1) % SHOT_PRESETS.length];

    focusX = focusX + (lineTargetX - focusX) * glide;
    focusY = focusY + (lineTargetY - focusY) * glide;
    camZoom = camZoom + (lineTargetZoom - camZoom) * glide;
    camRotX = camRotX + (preset.rotX - camRotX) * glide;
    camRotY = camRotY + (preset.rotY - camRotY) * glide;
    camRotZ = camRotZ + (preset.rotZ - camRotZ) * glide;
  }

  // Smooth virtual row index for optical Depth-of-Field blur calculation
  const smoothRow = (focusY - EDITOR_TOP_OFFSET - ROW_STEP / 2) / ROW_STEP;

  // Silky slow handheld Steadicam breathing (NO beat thump/shake!)
  const floatX = Math.sin(timeSec * 0.62) * 10 + Math.cos(timeSec * 0.34) * 5;
  const floatY = Math.cos(timeSec * 0.48) * 8 + Math.sin(timeSec * 0.29) * 4;
  const driftRotY = Math.sin(timeSec * 0.38) * 1.4;
  const driftRotZ = Math.cos(timeSec * 0.31) * 0.7;

  const caretBlink = Math.floor(frame / 15) % 2 === 0;

  const totalFrames = Math.max(1, Math.ceil(song.durationSec * fps));
  const introFade = interpolate(frame, [0, 12], [0, 1], {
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

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#020307',
        fontFamily: FONT_MONO,
        overflow: 'hidden',
        opacity: introFade,
      }}
    >
      {/* Warm Cinema OLED Ambient Glow centered behind the active caret */}
      <div
        style={{
          position: 'absolute',
          left: '54%',
          top: '50%',
          width: 1100,
          height: 820,
          transform: 'translate(-50%, -50%)',
          background:
            'radial-gradient(ellipse at center, rgba(255, 224, 130, 0.09) 0%, rgba(96, 165, 250, 0.08) 38%, rgba(199, 125, 255, 0.05) 62%, transparent 80%)',
          filter: 'blur(80px)',
          pointerEvents: 'none',
        }}
      />

      {/* Macro 3D Cinema Camera Rig */}
      <AbsoluteFill
        style={{
          perspective: 1050,
          overflow: 'hidden',
          filter: whipBlurPx > 0.25 ? `blur(${whipBlurPx.toFixed(1)}px)` : 'none',
        }}
      >
        {/*
          Exact Cinema Camera Matrix:
          1. translate3d(540 - focusX, 960 - focusY, 0) puts live caret right on screen center (540, 960)
          2. rotateX/Y/Z pivots around (540, 960) so 3D angle swings NEVER push active word off-screen
          3. scale(camZoom) zooms macro-close (1.44x - 1.85x) straight into the glowing active word!
        */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: 2400,
            height: 3600,
            transformOrigin: '540px 960px',
            transform: `translate3d(${floatX.toFixed(1)}px, ${floatY.toFixed(1)}px, 0px) scale(${camZoom.toFixed(
              4
            )}) rotateX(${camRotX.toFixed(2)}deg) rotateY(${(camRotY + driftRotY).toFixed(
              2
            )}deg) rotateZ(${(camRotZ + driftRotZ).toFixed(2)}deg) translate3d(${(
              540 - focusX
            ).toFixed(1)}px, ${(960 - focusY).toFixed(1)}px, 0px)`,
          }}
        >
          {/* Virtual Desktop VS Code Tab Bar & Breadcrumb */}
          <div
            style={{
              position: 'absolute',
              top: 90,
              left: EDITOR_PAD_LEFT,
              width: 1680,
              borderBottom: '2px solid rgba(148, 163, 184, 0.14)',
              backgroundColor: 'rgba(6, 8, 15, 0.92)',
              borderRadius: '10px 10px 0 0',
              opacity: 0.88,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                paddingLeft: 18,
                height: 66,
              }}
            >
              <div
                style={{
                  height: '100%',
                  backgroundColor: '#0c101d',
                  borderTop: `3px solid ${chrome.badgeColor}`,
                  borderLeft: '1px solid rgba(148,163,184,0.16)',
                  borderRight: '1px solid rgba(148,163,184,0.16)',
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
                  }}
                >
                  {chrome.badgeText}
                </span>
                <span style={{ fontSize: 26, fontWeight: 600, color: '#f1f5f9' }}>
                  {chrome.fileName}
                </span>
                <span
                  style={{
                    width: 11,
                    height: 11,
                    borderRadius: '50%',
                    backgroundColor: '#ffe082',
                    boxShadow: '0 0 12px rgba(255,224,130,0.9)',
                  }}
                />
              </div>

              <div
                style={{
                  height: '100%',
                  paddingLeft: 20,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  opacity: 0.35,
                }}
              >
                <span style={{ fontSize: 20, fontWeight: 700, color: '#94a3b8' }}>
                  {chrome.badgeText}
                </span>
                <span style={{ fontSize: 24, color: '#94a3b8' }}>{chrome.neighborTab}</span>
              </div>
            </div>

            <div
              style={{
                height: 44,
                backgroundColor: 'rgba(8, 11, 20, 0.94)',
                borderTop: '1px solid rgba(148,163,184,0.08)',
                paddingLeft: 24,
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                fontSize: 21,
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

          {/* Code Rows inside Virtual Monitor */}
          <div
            style={{
              position: 'absolute',
              left: EDITOR_PAD_LEFT,
              top: EDITOR_TOP_OFFSET,
              width: 2100,
            }}
          >
            {/* Row 0: Subtle Song Comment */}
            {(() => {
              const dist = Math.abs(0 - smoothRow);
              const dofBlur = dist > 0.8 ? Math.min(5, (dist - 0.6) * 1.6) : 0;
              return (
                <div
                  style={{
                    height: ROW_STEP,
                    display: 'flex',
                    alignItems: 'center',
                    opacity: Math.max(0.12, 0.52 - dist * 0.14),
                    filter: dofBlur > 0.2 ? `blur(${dofBlur.toFixed(1)}px)` : 'none',
                  }}
                >
                  <span style={{ width: GUTTER_W, fontSize: 30, color: '#334155' }}>01</span>
                  <span
                    style={{
                      fontSize: 36,
                      color: '#64748b',
                      fontStyle: 'italic',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {chrome.commentLine}
                  </span>
                </div>
              );
            })()}

            {/* Row 1: Function Header */}
            {(() => {
              const isHeaderActive = activeIdx === -1;
              const headerTokens = tokenizeCode(chrome.headerCode);
              const dist = Math.abs(1 - smoothRow);
              const dofBlur = isHeaderActive
                ? 0
                : Math.min(5, Math.max(0, (dist - 0.35) * 1.55));
              const rowOpacity = isHeaderActive
                ? 1
                : Math.max(0.14, 0.54 - dist * 0.13);

              return (
                <div
                  style={{
                    height: ROW_STEP,
                    display: 'flex',
                    alignItems: 'center',
                    position: 'relative',
                    paddingRight: 36,
                    borderRadius: 10,
                    backgroundColor: isHeaderActive
                      ? 'rgba(56, 189, 248, 0.08)'
                      : 'transparent',
                    borderLeft: isHeaderActive
                      ? `5px solid ${chrome.badgeColor}`
                      : '5px solid transparent',
                    paddingLeft: 14,
                    marginLeft: -19,
                    opacity: rowOpacity,
                    filter: dofBlur > 0.2 ? `blur(${dofBlur.toFixed(1)}px)` : 'none',
                  }}
                >
                  <span
                    style={{
                      width: GUTTER_W,
                      flexShrink: 0,
                      fontSize: 30,
                      color: isHeaderActive ? '#cbd5e1' : '#334155',
                    }}
                  >
                    02
                  </span>
                  <div
                    style={{
                      fontSize: FONT_SIZE,
                      lineHeight: 1.2,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {renderSlicedTokens(headerTokens, headerRevealed, isHeaderActive, false)}
                    {isHeaderActive && (
                      <span
                        style={{
                          display: 'inline-block',
                          width: 5,
                          height: '1.12em',
                          backgroundColor: '#fffef8',
                          marginLeft: 2,
                          verticalAlign: '-0.16em',
                          boxShadow:
                            '0 0 20px 5px rgba(255,224,130,0.95), 0 0 48px 12px rgba(199,125,255,0.6)',
                          opacity: headerProgress < 1 || caretBlink ? 1 : 0.14,
                        }}
                      />
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Rows 2..N+1: Macro-Tracked Idiomatic JS Lyric Lines */}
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

              const indentPx = Math.min(2, meta.indent) * INDENT_STEP;
              const showErrorLens =
                Boolean(meta.errorHint) && (isPast || typeProgress >= 0.78);
              const showAutocomplete =
                isActive &&
                Array.isArray(meta.autocomplete) &&
                meta.autocomplete.length >= 2 &&
                typeProgress > 0.25 &&
                typeProgress < 0.92;

              // Real f/1.4 Optical Depth-of-Field blur on non-active rows
              const dist = Math.abs(rowIndex - smoothRow);
              const dofBlur = isActive
                ? 0
                : Math.min(5.2, Math.max(0, (dist - 0.3) * 1.55));
              const rowOpacity = isActive
                ? 1
                : Math.max(0.14, 0.56 - dist * 0.14);

              return (
                <div
                  key={line.id}
                  style={{
                    height: ROW_STEP,
                    display: 'flex',
                    alignItems: 'center',
                    position: 'relative',
                    paddingLeft: 14,
                    marginLeft: -19,
                    borderRadius: 10,
                    backgroundColor: isActive
                      ? 'rgba(56, 189, 248, 0.085)'
                      : 'transparent',
                    borderLeft: isActive
                      ? '5px solid #ffe082'
                      : '5px solid transparent',
                    opacity: rowOpacity,
                    filter: dofBlur > 0.2 ? `blur(${dofBlur.toFixed(1)}px)` : 'none',
                  }}
                >
                  <span
                    style={{
                      width: GUTTER_W,
                      flexShrink: 0,
                      fontSize: 30,
                      color: isActive ? '#e2e8f0' : '#334155',
                      fontWeight: isActive ? 600 : 400,
                    }}
                  >
                    {rowNum}
                  </span>

                  <div
                    style={{
                      paddingLeft: indentPx,
                      position: 'relative',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <div
                      style={{
                        fontSize: FONT_SIZE,
                        lineHeight: 1.2,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {renderSlicedTokens(
                        tokens,
                        revealedChars,
                        isActive,
                        Boolean(meta.errorHint) && typeProgress >= 0.62
                      )}

                      {isActive && (
                        <span
                          style={{
                            display: 'inline-block',
                            width: 5,
                            height: '1.14em',
                            backgroundColor: '#fffef8',
                            marginLeft: 2,
                            verticalAlign: '-0.16em',
                            boxShadow:
                              '0 0 22px 5px rgba(255,224,130,0.95), 0 0 54px 12px rgba(255,92,124,0.58)',
                            opacity: typeProgress < 1 || caretBlink ? 1 : 0.14,
                          }}
                        />
                      )}

                      {autoCloseGhost && (
                        <span style={{ color: 'rgba(255, 224, 130, 0.36)' }}>
                          {autoCloseGhost}
                        </span>
                      )}

                      {/* Inline VS Code Error Lens right next to the line (just like ref video!) */}
                      {showErrorLens && meta.errorHint && (
                        <span
                          style={{
                            marginLeft: 28,
                            fontSize: 26,
                            color: '#f87171',
                            opacity: isActive ? 0.92 : 0.45,
                            fontStyle: 'italic',
                            textShadow: isActive ? '0 0 18px rgba(239,68,68,0.55)' : 'none',
                          }}
                        >
                          {`! ${meta.errorHint}`}
                        </span>
                      )}
                    </div>

                    {/* Signature OLED Mirror Reflection right below active line */}
                    {isActive && (
                      <div
                        style={{
                          position: 'absolute',
                          left: indentPx,
                          top: '100%',
                          fontSize: FONT_SIZE,
                          lineHeight: 1.15,
                          whiteSpace: 'nowrap',
                          transform: 'scaleY(-0.78)',
                          transformOrigin: 'top left',
                          opacity: 0.25,
                          filter: 'blur(1.8px)',
                          WebkitMaskImage:
                            'linear-gradient(180deg, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0) 88%)',
                          maskImage:
                            'linear-gradient(180deg, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0) 88%)',
                          pointerEvents: 'none',
                          userSelect: 'none',
                        }}
                      >
                        {renderSlicedTokens(tokens, revealedChars, false, false)}
                      </div>
                    )}

                    {/* VS Code IntelliSense Autocomplete Popup right below caret */}
                    {showAutocomplete && meta.autocomplete && (
                      <div
                        style={{
                          position: 'absolute',
                          left: Math.max(indentPx, revealedChars * CHAR_W - 140),
                          top: '118%',
                          width: 340,
                          backgroundColor: '#0c111e',
                          border: '2px solid #26334d',
                          borderRadius: 8,
                          boxShadow: '0 24px 56px rgba(0,0,0,0.86)',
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
                                padding: '9px 16px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                backgroundColor: selected ? '#1d4ed8' : 'transparent',
                                color: selected ? '#ffffff' : '#94a3b8',
                                fontSize: 24,
                                fontWeight: selected ? 600 : 400,
                              }}
                            >
                              <span>{`"${opt}"`}</span>
                              <span
                                style={{
                                  fontSize: 18,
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
              );
            })}

            {/* Final Closing Brace */}
            {showClosing && (
              <div
                style={{
                  height: ROW_STEP,
                  display: 'flex',
                  alignItems: 'center',
                  opacity: closingOpacity,
                }}
              >
                <span style={{ width: GUTTER_W, fontSize: 30, color: '#334155' }}>
                  {String(codeEntries.length + 3).padStart(2, '0')}
                </span>
                <span style={{ fontSize: FONT_SIZE, color: '#c77dff' }}>
                  {chrome.closingCode}
                </span>
              </div>
            )}
          </div>
        </div>
      </AbsoluteFill>

      {/* Deep Cinematic Optical Lens Vignette */}
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(ellipse 84% 68% at 50% 50%, rgba(2,3,7,0) 38%, rgba(2,3,7,0.65) 76%, rgba(1,2,5,0.96) 100%)',
          pointerEvents: 'none',
          zIndex: 30,
        }}
      />

      <FilmGrain energy={0.16} dark grainOpacity={0.04} />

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
