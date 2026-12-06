import React from 'react';
import {
  AbsoluteFill,
  Easing,
  interpolate,
  random,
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

const ROW_STEP = 148;
const GUTTER_W = 64;
const INDENT_STEP = 30;
const BOKEH_COUNT = 26;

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
  langDisplay: string;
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
      langDisplay: 'PHP',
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
      langDisplay: 'Python',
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
      langDisplay: 'TypeScript React',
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
      langDisplay: 'TypeScript',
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
    langDisplay: 'JavaScript',
    commentLine: `// ${artist} — ${title}`,
    headerCode: `async function ${camel}(kamu) {`,
    closingCode: '}',
    fnLabel: `fn ${camel}`,
  };
}

function tokenizeCode(code: string, climaxBoost: number): SyntaxToken[] {
  const trimmed = code.trimStart();
  const bloomMul = 1 + climaxBoost * 0.45;
  if (trimmed.startsWith('//') || trimmed.startsWith('#')) {
    return [
      {
        text: code,
        color: '#f472b6',
        glow: `0 0 ${Math.round(20 * bloomMul)}px rgba(244,114,182,${(0.42 + climaxBoost * 0.2).toFixed(2)})`,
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
      // Warm amber-gold lyric string with subtle cinematic bloom
      tokens.push({
        text: piece,
        color: '#ffe49e',
        glow: `0 0 ${Math.round(24 * bloomMul)}px rgba(255, 198, 96, ${(0.5 + climaxBoost * 0.28).toFixed(
          2
        )}), 0 0 ${Math.round(8 * bloomMul)}px rgba(255, 228, 158, 0.38)`,
        isString: true,
      });
    } else if (piece.startsWith('<')) {
      tokens.push({
        text: piece,
        color: '#38bdf8',
        glow: `0 0 ${Math.round(16 * bloomMul)}px rgba(56,189,248,0.42)`,
      });
    } else if (piece.startsWith('$')) {
      tokens.push({
        text: piece,
        color: '#ff5c7c',
        glow: `0 0 ${Math.round(16 * bloomMul)}px rgba(255,92,124,0.4)`,
      });
    } else if (KEYWORDS.has(piece)) {
      tokens.push({
        text: piece,
        color: '#c77dff',
        glow: `0 0 ${Math.round(18 * bloomMul)}px rgba(199,125,255,0.46)`,
        isKeyword: true,
      });
    } else if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(piece)) {
      const nextChar = code.slice(lastIndex).trimStart()[0];
      if (nextChar === '(') {
        tokens.push({
          text: piece,
          color: '#60a5fa',
          glow: `0 0 ${Math.round(18 * bloomMul)}px rgba(96,165,250,0.44)`,
        });
      } else {
        tokens.push({
          text: piece,
          color: '#ff5c7c',
          glow: `0 0 ${Math.round(16 * bloomMul)}px rgba(255,92,124,0.38)`,
        });
      }
    } else if (piece === '{' || piece === '}') {
      tokens.push({
        text: piece,
        color: '#c77dff',
        glow: '0 0 12px rgba(199,125,255,0.32)',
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
  activeStrength: number,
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
          textShadow: activeStrength > 0.35 && tok.glow ? tok.glow : 'none',
          textDecorationLine: showSquiggle ? 'underline' : 'none',
          textDecorationStyle: showSquiggle ? 'wavy' : 'solid',
          textDecorationColor: showSquiggle ? 'rgba(239, 68, 68, 0.85)' : 'transparent',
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
 * Word-level vocal-synced typing:
 * - Starts right at line.start, finishes right at line.end (preserving natural breath pauses between lines).
 * - Code prefix types swiftly as vocal begins; lyric text inside "..." follows each word's exact [start..end].
 * - Emotional/long final words & climax lines decelerate gently for dramatic weight.
 */
function computeVocalSyncedReveal(
  line: LyricLine,
  fullCode: string,
  timeSec: number,
  isClimaxLine: boolean
): { revealedChars: number; progress: number; isTypingNow: boolean } {
  const start = line.start;
  const end = Math.max(start + 0.35, line.end);

  if (timeSec < start) {
    return { revealedChars: 0, progress: 0, isTypingNow: false };
  }
  if (timeSec >= end) {
    return { revealedChars: fullCode.length, progress: 1, isTypingNow: false };
  }

  const lineDur = end - start;
  const elapsed = timeSec - start;
  const rawProgress = Math.max(0, Math.min(1, elapsed / lineDur));

  // Try exact mapping onto quoted lyric string + line.words timestamps
  const openQuote = fullCode.indexOf('"');
  const closeQuote = fullCode.lastIndexOf('"');
  const hasQuotedLyric =
    openQuote >= 0 && closeQuote > openQuote + 1 && line.words && line.words.length > 0;

  if (hasQuotedLyric) {
    const prefixEndChar = openQuote + 1; // includes opening `"`
    const suffixStartChar = closeQuote; // starts at closing `"`
    const innerText = fullCode.slice(prefixEndChar, suffixStartChar);

    const prefixDur = Math.min(0.24, lineDur * 0.14);
    const suffixDur = Math.min(0.14, lineDur * 0.08);
    const innerStartSec = start + prefixDur;
    const innerEndSec = Math.max(innerStartSec + 0.15, end - suffixDur);

    if (timeSec < innerStartSec) {
      const p = Easing.out(Easing.quad)(elapsed / Math.max(0.05, prefixDur));
      const chars = Math.max(1, Math.round(p * prefixEndChar));
      return { revealedChars: chars, progress: chars / fullCode.length, isTypingNow: true };
    }

    if (timeSec >= innerEndSec) {
      const p = (timeSec - innerEndSec) / Math.max(0.05, end - innerEndSec);
      const suffixLen = fullCode.length - suffixStartChar;
      const chars = Math.min(fullCode.length, suffixStartChar + Math.ceil(p * suffixLen));
      return { revealedChars: chars, progress: chars / fullCode.length, isTypingNow: true };
    }

    // Map words inside innerText with their vocal timestamps (scaled cleanly to [innerStartSec..innerEndSec])
    const words = line.words;
    const wFirstStart = words[0].start;
    const wLastEnd = Math.max(wFirstStart + 0.15, words[words.length - 1].end);
    const wSpan = wLastEnd - wFirstStart;
    const innerSpan = innerEndSec - innerStartSec;

    // Locate each word's character range inside innerText
    let searchPos = 0;
    const spans = words.map((w, idx) => {
      const found = innerText.toLowerCase().indexOf(w.text.toLowerCase(), searchPos);
      const cStart = found >= 0 ? found : searchPos;
      const cEnd = Math.min(innerText.length, cStart + w.text.length);
      searchPos = Math.min(innerText.length, cEnd + 1);

      const tStart = innerStartSec + ((w.start - wFirstStart) / wSpan) * innerSpan;
      const tEnd = innerStartSec + ((w.end - wFirstStart) / wSpan) * innerSpan;
      const isEmotionalWord = idx === words.length - 1 || w.text.length >= 6;
      return { cStart, cEnd, tStart, tEnd, isEmotionalWord };
    });

    // Find active word at current timeSec
    let innerChars = 0;
    for (let i = 0; i < spans.length; i++) {
      const sp = spans[i];
      if (timeSec >= sp.tEnd) {
        innerChars = sp.cEnd;
        // Include space after completed word
        if (i < spans.length - 1 && innerChars < innerText.length) {
          innerChars = Math.min(innerText.length, sp.cEnd + 1);
        }
      } else if (timeSec >= sp.tStart) {
        const wProg = (timeSec - sp.tStart) / Math.max(0.06, sp.tEnd - sp.tStart);
        // Emotional / climax words slow down gracefully toward the end of the word
        const eased =
          isClimaxLine || sp.isEmotionalWord
            ? Easing.bezier(0.18, 0.62, 0.25, 1.0)(wProg)
            : Easing.out(Easing.quad)(wProg);
        innerChars = sp.cStart + Math.ceil(eased * Math.max(1, sp.cEnd - sp.cStart));
        break;
      } else {
        break;
      }
    }

    const totalChars = Math.min(suffixStartChar, prefixEndChar + innerChars);
    return {
      revealedChars: Math.max(1, totalChars),
      progress: totalChars / fullCode.length,
      isTypingNow: true,
    };
  }

  // Fallback for comments / non-quoted lines (climax lines ease more dramatically)
  const eased = isClimaxLine
    ? Easing.bezier(0.16, 0.58, 0.24, 1.0)(rawProgress)
    : Easing.inOut(Easing.quad)(rawProgress);
  const chars = Math.max(1, Math.ceil(eased * fullCode.length));
  return { revealedChars: chars, progress: chars / fullCode.length, isTypingNow: true };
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

export const CodeFlowScene: React.FC = () => {
  const song = useSong();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const timeSec = frame / fps;
  const totalSec = Math.max(4, song.durationSec);
  const songProgress = Math.min(1, Math.max(0, timeSec / totalSec));

  const chrome = getLangChrome(song.codeLang, song.title, song.artist);
  const lyrics = song.lyrics;
  const codeEntries = lyrics.map((line) => ({
    line,
    meta: getLineCodeText(line, song.codeLang),
  }));

  const firstLyricStart = lyrics.length > 0 ? lyrics[0].start : 2.0;
  const lastLyricEnd =
    lyrics.length > 0 ? lyrics[lyrics.length - 1].end : Math.max(2, totalSec - 1.5);

  // Smooth climax glow envelope (rises softly toward the song's emotional peak, eases down gently — zero harsh flicker!)
  const climaxGlow = interpolate(
    songProgress,
    [0, 0.35, 0.62, 0.82, 1.0],
    [0.0, 0.2, 0.92, 1.0, 0.22],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );

  // Header types calmly during intro before lyric 0 starts
  const headerStartSec = 0.25;
  const headerEndSec = Math.max(1.2, Math.min(2.8, firstLyricStart - 0.55));
  const headerProgress = interpolate(timeSec, [headerStartSec, headerEndSec], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.cubic),
  });
  const headerRevealed = Math.floor(headerProgress * chrome.headerCode.length);

  // Identify currently active lyric index (switches cleanly right at line.start)
  let activeIdx = -1;
  for (let i = 0; i < lyrics.length; i++) {
    if (timeSec >= lyrics[i].start) {
      activeIdx = i;
    }
  }

  // Smooth ease-in-out vertical row scroll (starts gliding softly 0.32s before each line's vocal start)
  let smoothRow = 1; // Row 0 = song comment, Row 1 = function header, Row 2.. = lyrics
  for (let i = 0; i < lyrics.length; i++) {
    const scrollStart = Math.max(0, lyrics[i].start - 0.32);
    const scrollEnd = scrollStart + 0.58;
    const step = interpolate(timeSec, [scrollStart, scrollEnd], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.inOut(Easing.cubic),
    });
    smoothRow += step;
  }

  // Place active line in UPPER-MIDDLE of vertical 1920px frame (y ~ 800px) so bottom half feels balanced & never empty
  const ACTIVE_ANCHOR_Y = 800;
  const scrollOffsetY = ACTIVE_ANCHOR_Y - smoothRow * ROW_STEP;

  // Compute gentle horizontal tracking of the active line (small range +-26px so full line always stays readable!)
  let activeTypingProg = headerProgress;
  if (activeIdx >= 0 && codeEntries[activeIdx]) {
    const isClimax =
      Boolean(codeEntries[activeIdx].meta.errorHint) ||
      activeIdx >= Math.floor(codeEntries.length * 0.5);
    const r = computeVocalSyncedReveal(
      codeEntries[activeIdx].line,
      codeEntries[activeIdx].meta.code,
      timeSec,
      isClimax
    );
    activeTypingProg = r.progress;
  }

  // CINEMATIC CAMERA: Slow continuous push-in + stable handheld drift & subtle tilt
  const slowPushIn = interpolate(songProgress, [0, 1], [1.14, 1.29], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.sin),
  });
  const subtleFollowX = interpolate(activeTypingProg, [0, 1], [22, -24], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const handheldX = Math.sin(timeSec * 0.42) * 8 + Math.cos(timeSec * 0.23) * 4;
  const handheldY = Math.cos(timeSec * 0.35) * 6 + Math.sin(timeSec * 0.19) * 3;
  const camRotateX = 5.4 + Math.sin(timeSec * 0.24) * 1.0;
  const camRotateY = -4.6 + Math.cos(timeSec * 0.18) * 1.6;
  const camRotateZ = -1.15 + Math.sin(timeSec * 0.21) * 0.55;

  // Soft sinusoidal breathing caret (never harsh on/off flicker)
  const caretBreathOpacity = 0.38 + 0.62 * (0.5 + 0.5 * Math.sin(timeSec * 3.6));

  // Blue-teal rim light slowly gliding from top-left toward top-right corner
  const rimLightX = interpolate(songProgress, [0, 1], [14, 82], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const rimLightY = interpolate(songProgress, [0, 0.5, 1], [-6, 4, 11], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Intro soft fade-in (0.5s) and Outro hold -> slow fade to black (last 1.4s)
  const introOpacity = interpolate(timeSec, [0, 0.55], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.quad),
  });
  const fadeOutStart = Math.max(lastLyricEnd + 0.45, totalSec - 1.45);
  const outroBlackOpacity = interpolate(timeSec, [fadeOutStart, totalSec], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.quad),
  });

  // Active warm amber ambient intensity (rises smoothly at climax, falls softly at end)
  const amberWashAlpha = 0.1 + climaxGlow * 0.09;
  const rimTealAlpha = 0.13 + climaxGlow * 0.06;

  // Subtle closing brace always visible 2 rows below active line to anchor bottom half visually
  const closingRowIndex = Math.max(activeIdx + 4, 4);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#030409',
        fontFamily: FONT_MONO,
        overflow: 'hidden',
        opacity: introOpacity,
      }}
    >
      {/* Top-corner Blue-Teal Rim Light gliding slowly across the frame */}
      <div
        style={{
          position: 'absolute',
          left: `${rimLightX.toFixed(1)}%`,
          top: `${rimLightY.toFixed(1)}%`,
          width: 980,
          height: 620,
          transform: 'translate(-50%, -30%)',
          background: `radial-gradient(ellipse at center, rgba(34, 198, 224, ${rimTealAlpha.toFixed(
            3
          )}) 0%, rgba(16, 118, 178, ${(rimTealAlpha * 0.48).toFixed(
            3
          )}) 42%, transparent 74%)`,
          filter: 'blur(90px)',
          pointerEvents: 'none',
        }}
      />

      {/* Soft Warm Amber Glow centered around the active upper-middle typing band */}
      <div
        style={{
          position: 'absolute',
          left: `${(50 + (activeTypingProg - 0.5) * 14).toFixed(1)}%`,
          top: `${ACTIVE_ANCHOR_Y}px`,
          width: 1020,
          height: 540,
          transform: 'translate(-50%, -50%)',
          background: `radial-gradient(ellipse at center, rgba(255, 192, 88, ${amberWashAlpha.toFixed(
            3
          )}) 0%, rgba(255, 140, 72, ${(amberWashAlpha * 0.42).toFixed(
            3
          )}) 44%, transparent 76%)`,
          filter: 'blur(85px)',
          pointerEvents: 'none',
        }}
      />

      {/* Subtle Cool Deep Glow in Lower Depth Plane so bottom half feels atmospheric, never dead black */}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '78%',
          width: 1100,
          height: 620,
          transform: 'translate(-50%, -50%)',
          background: `radial-gradient(ellipse at center, rgba(30, 88, 128, ${(
            0.075 +
            climaxGlow * 0.04
          ).toFixed(3)}) 0%, rgba(18, 28, 52, 0.04) 48%, transparent 78%)`,
          filter: 'blur(95px)',
          pointerEvents: 'none',
        }}
      />

      {/* Background Bokeh Dust Particles drifting slowly through depth */}
      <AbsoluteFill style={{ pointerEvents: 'none', overflow: 'hidden' }}>
        {Array.from({ length: BOKEH_COUNT }, (_, i) => {
          const seedX = random(`bk-x-${i}`) * 1160 - 40;
          const seedY = random(`bk-y-${i}`) * 2040 - 60;
          const speedY = 12 + random(`bk-sy-${i}`) * 22;
          const driftAmp = 14 + random(`bk-da-${i}`) * 28;
          const driftFreq = 0.25 + random(`bk-df-${i}`) * 0.35;
          const size = 9 + random(`bk-sz-${i}`) * 28;
          const blurPx = 3 + random(`bk-bl-${i}`) * 8;
          const isWarm = i % 3 !== 0;
          const baseAlpha = 0.045 + random(`bk-op-${i}`) * 0.095 + climaxGlow * 0.03;

          const y = ((seedY - timeSec * speedY) % 2040 + 2040) % 2040 - 60;
          const x = seedX + Math.sin(timeSec * driftFreq + i * 1.7) * driftAmp;

          return (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: x,
                top: y,
                width: size,
                height: size,
                borderRadius: '50%',
                backgroundColor: isWarm
                  ? `rgba(255, 212, 138, ${baseAlpha.toFixed(3)})`
                  : `rgba(110, 218, 238, ${baseAlpha.toFixed(3)})`,
                filter: `blur(${blurPx.toFixed(1)}px)`,
              }}
            />
          );
        })}
      </AbsoluteFill>

      {/* Main 3D Stable Handheld Camera Stage */}
      <AbsoluteFill
        style={{
          perspective: 1450,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: -40,
            right: -40,
            top: -60,
            bottom: -60,
            transformOrigin: `50% ${ACTIVE_ANCHOR_Y}px`,
            transform: `translate3d(${(subtleFollowX + handheldX).toFixed(
              1
            )}px, ${handheldY.toFixed(1)}px, 0px) scale(${slowPushIn.toFixed(
              4
            )}) rotateX(${camRotateX.toFixed(2)}deg) rotateY(${camRotateY.toFixed(
              2
            )}deg) rotateZ(${camRotateZ.toFixed(2)}deg)`,
          }}
        >
          {/* Dimmed & Softly Blurred Top VS Code Tab + Breadcrumb (keeps 100% focus on lyric lines) */}
          <div
            style={{
              position: 'absolute',
              top: 168,
              left: 68,
              right: 68,
              zIndex: 20,
              borderBottom: '2px solid rgba(148, 163, 184, 0.12)',
              backgroundColor: 'rgba(6, 9, 17, 0.72)',
              borderRadius: '10px 10px 0 0',
              opacity: 0.44,
              filter: 'blur(1.4px)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                paddingLeft: 16,
                height: 62,
              }}
            >
              <div
                style={{
                  height: '100%',
                  backgroundColor: '#0c101d',
                  borderTop: `3px solid ${chrome.badgeColor}`,
                  borderLeft: '1px solid rgba(148,163,184,0.14)',
                  borderRight: '1px solid rgba(148,163,184,0.14)',
                  paddingLeft: 20,
                  paddingRight: 22,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  borderRadius: '8px 8px 0 0',
                }}
              >
                <span style={{ fontSize: 20, fontWeight: 800, color: chrome.badgeColor }}>
                  {chrome.badgeText}
                </span>
                <span style={{ fontSize: 24, fontWeight: 600, color: '#e2e8f0' }}>
                  {chrome.fileName}
                </span>
              </div>
              <div
                style={{
                  height: '100%',
                  paddingLeft: 18,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  opacity: 0.5,
                }}
              >
                <span style={{ fontSize: 18, fontWeight: 700, color: '#94a3b8' }}>
                  {chrome.badgeText}
                </span>
                <span style={{ fontSize: 22, color: '#94a3b8' }}>{chrome.neighborTab}</span>
              </div>
            </div>

            <div
              style={{
                height: 40,
                backgroundColor: 'rgba(8, 11, 20, 0.8)',
                borderTop: '1px solid rgba(148,163,184,0.06)',
                paddingLeft: 22,
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                fontSize: 20,
                color: '#64748b',
              }}
            >
              <span>src</span>
              <span>›</span>
              <span style={{ color: '#94a3b8' }}>{chrome.fileName}</span>
              <span>›</span>
              <span style={{ color: '#c77dff' }}>{chrome.fnLabel}</span>
            </div>
          </div>

          {/* Code Lines Scroll Canvas */}
          <div
            style={{
              position: 'absolute',
              left: 68,
              right: 68,
              top: scrollOffsetY,
            }}
          >
            {/* Row 0: Song Comment Header */}
            {(() => {
              const dist = Math.abs(0 - smoothRow);
              const dofBlur = interpolate(dist, [0.2, 1.0, 2.4, 4.2], [0, 1.3, 3.0, 4.8], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              });
              const rowOpacity = interpolate(dist, [0.2, 1.0, 2.4, 4.2], [0.65, 0.42, 0.22, 0.1], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              });
              return (
                <div
                  style={{
                    height: ROW_STEP,
                    display: 'flex',
                    alignItems: 'center',
                    paddingLeft: 16,
                    opacity: rowOpacity,
                    filter: dofBlur > 0.15 ? `blur(${dofBlur.toFixed(2)}px)` : 'none',
                  }}
                >
                  <span style={{ width: GUTTER_W, fontSize: 26, color: '#475569' }}>01</span>
                  <span style={{ fontSize: 30, color: '#64748b', fontStyle: 'italic' }}>
                    {chrome.commentLine}
                  </span>
                </div>
              );
            })()}

            {/* Row 1: Function Declaration */}
            {(() => {
              const dist = Math.abs(1 - smoothRow);
              const activeStrength = interpolate(dist, [0, 0.45], [1, 0], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              });
              const dofBlur = interpolate(dist, [0.15, 1.0, 2.3, 4.0], [0, 1.35, 3.0, 4.8], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              });
              const rowOpacity = interpolate(dist, [0.15, 1.0, 2.3, 4.0], [1, 0.52, 0.26, 0.12], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              });
              const headerTokens = tokenizeCode(chrome.headerCode, climaxGlow);
              const isHeaderCursor = activeIdx === -1;

              return (
                <div
                  style={{
                    height: ROW_STEP,
                    display: 'flex',
                    alignItems: 'center',
                    position: 'relative',
                    paddingLeft: 16,
                    paddingRight: 16,
                    borderRadius: 10,
                    backgroundColor: `rgba(255, 198, 102, ${(activeStrength * 0.06).toFixed(3)})`,
                    borderLeft: `4px solid rgba(255, 210, 125, ${(activeStrength * 0.85).toFixed(
                      3
                    )})`,
                    opacity: rowOpacity,
                    filter: dofBlur > 0.15 ? `blur(${dofBlur.toFixed(2)}px)` : 'none',
                  }}
                >
                  <span
                    style={{
                      width: GUTTER_W,
                      flexShrink: 0,
                      fontSize: 26,
                      color: activeStrength > 0.5 ? '#e2e8f0' : '#475569',
                    }}
                  >
                    02
                  </span>
                  <div style={{ flex: 1, fontSize: 38, lineHeight: 1.28 }}>
                    {renderSlicedTokens(headerTokens, headerRevealed, activeStrength, false)}
                    {isHeaderCursor && (
                      <span
                        style={{
                          display: 'inline-block',
                          width: 4,
                          height: '1.12em',
                          backgroundColor: '#fff7e0',
                          marginLeft: 3,
                          verticalAlign: '-0.15em',
                          boxShadow:
                            '0 0 16px 3px rgba(255,204,112,0.9), 0 0 38px 8px rgba(255,168,76,0.42)',
                          opacity: headerProgress < 1 ? 1 : caretBreathOpacity,
                        }}
                      />
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Rows 2..N+1: Vocal-Synced Lyric Code Lines */}
            {codeEntries.map((entry, idx) => {
              const { line, meta } = entry;
              const rowIndex = idx + 2;
              const rowNum = String(rowIndex + 1).padStart(2, '0');
              const isFuture = timeSec < line.start;
              const isActive = idx === activeIdx;

              if (isFuture) {
                return <div key={line.id} style={{ height: ROW_STEP }} />;
              }

              const isClimaxLine =
                Boolean(meta.errorHint) || idx >= Math.floor(codeEntries.length * 0.5);
              const { revealedChars, progress, isTypingNow } = computeVocalSyncedReveal(
                line,
                meta.code,
                timeSec,
                isClimaxLine
              );

              const fullCode = meta.code;
              const tokens = tokenizeCode(fullCode, climaxGlow);
              const autoCloseGhost = isActive
                ? getAutoCloseGhost(fullCode, revealedChars)
                : '';

              // Clean responsive font size so every lyric line stays 100% readable inside frame
              const codeLen = fullCode.length + meta.indent * 2;
              const fontSize =
                codeLen <= 28 ? 40 : codeLen <= 36 ? 36 : codeLen <= 44 ? 32 : 28;
              const indentPx = Math.min(2, meta.indent) * INDENT_STEP;

              // Continuous gradual DOF blur & dim based on smooth scroll distance (ZERO jump!)
              const dist = Math.abs(rowIndex - smoothRow);
              const activeStrength = isActive
                ? 1
                : interpolate(dist, [0.1, 0.85], [0.85, 0], {
                    extrapolateLeft: 'clamp',
                    extrapolateRight: 'clamp',
                  });
              const dofBlur = isActive
                ? 0
                : interpolate(dist, [0.15, 0.95, 2.1, 3.8], [0, 1.3, 2.85, 4.7], {
                    extrapolateLeft: 'clamp',
                    extrapolateRight: 'clamp',
                  });
              const rowOpacity = isActive
                ? 1
                : interpolate(dist, [0.15, 0.95, 2.1, 3.8], [0.95, 0.52, 0.27, 0.12], {
                    extrapolateLeft: 'clamp',
                    extrapolateRight: 'clamp',
                  });

              const showErrorLens =
                Boolean(meta.errorHint) && (!isActive || progress >= 0.78);
              const showAutocomplete =
                isActive &&
                Array.isArray(meta.autocomplete) &&
                meta.autocomplete.length >= 2 &&
                progress > 0.25 &&
                progress < 0.92;

              // Warm amber active highlight + soft glow scaled smoothly with climaxGlow
              const warmBgAlpha = activeStrength * (0.065 + climaxGlow * 0.045);
              const warmBorderAlpha = activeStrength * (0.78 + climaxGlow * 0.2);

              return (
                <div
                  key={line.id}
                  style={{
                    minHeight: ROW_STEP,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    position: 'relative',
                    paddingLeft: 16,
                    paddingRight: 16,
                    paddingTop: 12,
                    paddingBottom: 12,
                    borderRadius: 10,
                    backgroundColor: `rgba(255, 194, 96, ${warmBgAlpha.toFixed(3)})`,
                    borderLeft: `4px solid rgba(255, 212, 128, ${warmBorderAlpha.toFixed(3)})`,
                    boxShadow:
                      activeStrength > 0.5
                        ? `0 0 ${Math.round(42 + climaxGlow * 28)}px rgba(255, 186, 86, ${(
                            0.09 +
                            climaxGlow * 0.08
                          ).toFixed(3)})`
                        : 'none',
                    opacity: rowOpacity,
                    filter: dofBlur > 0.15 ? `blur(${dofBlur.toFixed(2)}px)` : 'none',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start' }}>
                    <span
                      style={{
                        width: GUTTER_W,
                        flexShrink: 0,
                        fontSize: 26,
                        paddingTop: 6,
                        color: activeStrength > 0.5 ? '#fde68a' : '#475569',
                        fontWeight: activeStrength > 0.5 ? 600 : 400,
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
                          activeStrength,
                          Boolean(meta.errorHint) && progress >= 0.65
                        )}

                        {isActive && (
                          <span
                            style={{
                              display: 'inline-block',
                              width: 4,
                              height: '1.12em',
                              backgroundColor: '#fff9e6',
                              marginLeft: 2,
                              verticalAlign: '-0.15em',
                              boxShadow: `0 0 ${Math.round(16 + climaxGlow * 10)}px 3px rgba(255, 210, 118, ${(
                                0.85 +
                                climaxGlow * 0.15
                              ).toFixed(2)}), 0 0 ${Math.round(
                                38 + climaxGlow * 22
                              )}px 8px rgba(255, 162, 74, ${(0.38 + climaxGlow * 0.2).toFixed(2)})`,
                              opacity: isTypingNow ? 1 : caretBreathOpacity,
                            }}
                          />
                        )}

                        {autoCloseGhost && (
                          <span style={{ color: 'rgba(255, 224, 150, 0.32)' }}>
                            {autoCloseGhost}
                          </span>
                        )}
                      </div>

                      {/* Subtle Warm Glass Reflection below active line */}
                      {isActive && (
                        <div
                          style={{
                            position: 'absolute',
                            left: indentPx,
                            right: 0,
                            top: '96%',
                            fontSize,
                            lineHeight: 1.18,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            transform: 'scaleY(-0.72)',
                            transformOrigin: 'top left',
                            opacity: 0.18 + climaxGlow * 0.06,
                            filter: 'blur(2px)',
                            WebkitMaskImage:
                              'linear-gradient(180deg, rgba(0,0,0,0.8) 0%, rgba(0,0,0,0) 85%)',
                            maskImage:
                              'linear-gradient(180deg, rgba(0,0,0,0.8) 0%, rgba(0,0,0,0) 85%)',
                            pointerEvents: 'none',
                            userSelect: 'none',
                          }}
                        >
                          {renderSlicedTokens(tokens, revealedChars, 0, false)}
                        </div>
                      )}

                      {/* Subtle Inline Error Lens */}
                      {showErrorLens && meta.errorHint && (
                        <div
                          style={{
                            marginTop: 10,
                            fontSize: 22,
                            color: '#f87171',
                            opacity: activeStrength > 0.5 ? 0.85 : 0.35,
                            fontStyle: 'italic',
                            textShadow:
                              activeStrength > 0.5
                                ? '0 0 14px rgba(239,68,68,0.42)'
                                : 'none',
                          }}
                        >
                          {`! ${meta.errorHint}`}
                        </div>
                      )}

                      {/* Subtle VS Code IntelliSense Autocomplete Popup */}
                      {showAutocomplete && meta.autocomplete && (
                        <div
                          style={{
                            position: 'absolute',
                            left: indentPx + 90,
                            top: '116%',
                            width: 340,
                            backgroundColor: 'rgba(11, 15, 26, 0.94)',
                            border: '1px solid rgba(148, 163, 184, 0.22)',
                            borderRadius: 8,
                            boxShadow: '0 20px 48px rgba(0,0,0,0.78)',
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
                                  padding: '8px 16px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  backgroundColor: selected
                                    ? 'rgba(37, 99, 235, 0.85)'
                                    : 'transparent',
                                  color: selected ? '#ffffff' : '#94a3b8',
                                  fontSize: 23,
                                  fontWeight: selected ? 600 : 400,
                                }}
                              >
                                <span>{`"${opt}"`}</span>
                                <span style={{ fontSize: 18, opacity: selected ? 0.85 : 0.45 }}>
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

            {/* Structural Dimmed Closing Brace below active code (keeps lower half visually anchored) */}
            <div
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: closingRowIndex * ROW_STEP,
                height: ROW_STEP,
                display: 'flex',
                alignItems: 'center',
                paddingLeft: 16,
                opacity: timeSec >= lastLyricEnd ? 0.52 : 0.22,
                filter: timeSec >= lastLyricEnd ? 'blur(0.6px)' : 'blur(2.0px)',
              }}
            >
              <span style={{ width: GUTTER_W, fontSize: 26, color: '#334155' }}>
                {String(codeEntries.length + 3).padStart(2, '0')}
              </span>
              <span style={{ fontSize: 38, color: '#c77dff' }}>{chrome.closingCode}</span>
            </div>
          </div>

          {/* Dimmed & Softly Blurred Bottom VS Code Status Bar (subtle anchor at bottom of monitor) */}
          <div
            style={{
              position: 'absolute',
              left: 68,
              right: 68,
              bottom: 185,
              height: 44,
              borderTop: '1px solid rgba(148, 163, 184, 0.1)',
              backgroundColor: 'rgba(6, 9, 17, 0.6)',
              paddingLeft: 20,
              paddingRight: 20,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: 20,
              color: '#64748b',
              opacity: 0.34,
              filter: 'blur(1.5px)',
            }}
          >
            <span>{`main*   ${chrome.fileName}`}</span>
            <span>{`Ln ${Math.max(2, activeIdx + 3)}   UTF-8   ${chrome.langDisplay}`}</span>
          </div>
        </div>
      </AbsoluteFill>

      {/* Soft Optical Vignette */}
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(ellipse 84% 72% at 50% 46%, rgba(3,4,9,0) 40%, rgba(3,4,9,0.58) 76%, rgba(2,3,7,0.94) 100%)',
          pointerEvents: 'none',
          zIndex: 30,
        }}
      />

      {/* Subtle Chromatic Aberration Fringe at Frame Edges Only */}
      <AbsoluteFill
        style={{
          pointerEvents: 'none',
          zIndex: 32,
          boxShadow:
            'inset 14px 0 42px rgba(34, 211, 238, 0.055), inset -14px 0 42px rgba(244, 63, 94, 0.055), inset 0 12px 36px rgba(56, 189, 248, 0.04), inset 0 -12px 36px rgba(251, 146, 60, 0.04)',
        }}
      />

      {/* Fine Cinematic Film Grain */}
      <FilmGrain energy={0.14} dark grainOpacity={0.032} />

      {/* Slow Melancholic Outro Fade to Black */}
      {outroBlackOpacity > 0 && (
        <AbsoluteFill
          style={{
            backgroundColor: '#000000',
            opacity: outroBlackOpacity,
            zIndex: 80,
          }}
        />
      )}
    </AbsoluteFill>
  );
};
