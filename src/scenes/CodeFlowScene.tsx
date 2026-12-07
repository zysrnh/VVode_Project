import React from 'react';
import {
  AbsoluteFill,
  Easing,
  interpolate,
  random,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { getBrandIntroDurationSec } from '../components/BrandLogoIntro';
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
  'default',
  'Error',
  'Exception',
]);

const EMOTIONAL_WORD_RE =
  /^(hidup|mati|tanpamu|untukmu|segila|sebodoh|mengerti|kusadari|cinta|pergi|hilang|sendiri|sakiti)$/i;

// Extreme Close-Up Virtual Editor Metrics (JetBrains Mono 50px)
const FONT_SIZE = 50;
const CHAR_W = 30.2;
const EDITOR_PAD_LEFT = 84;
const GUTTER_W = 78;
const INDENT_STEP = 38;
const ROW_STEP = 152;
const EDITOR_TOP_OFFSET = 260;

// Caret screen anchor: 64.8% width (within 60-70%) & 54.2% height (within 50-60%)
const ANCHOR_X = 700;
const ANCHOR_Y = 1040;

const BOKEH_FAR_COUNT = 16;
const BOKEH_MID_COUNT = 14;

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
  exportFooter: string;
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
      exportFooter: `// end of ${camel}.php`,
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
      exportFooter: `await ${snake}(kamu)`,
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
      exportFooter: `export default ${pascal};`,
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
      exportFooter: `export default ${camel};`,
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
    exportFooter: `export default ${camel};`,
    fnLabel: `fn ${camel}`,
  };
}

function tokenizeCode(code: string, glowLevel: number): SyntaxToken[] {
  const trimmed = code.trimStart();
  const bloomMul = 1 + glowLevel * 0.45;
  if (trimmed.startsWith('//') || trimmed.startsWith('#')) {
    return [
      {
        text: code,
        color: '#f472b6',
        glow: `0 0 ${Math.round(24 * bloomMul)}px rgba(244, 114, 182, ${(
          0.5 +
          glowLevel * 0.3
        ).toFixed(2)}), 0 0 ${Math.round(9 * bloomMul)}px rgba(255, 200, 130, ${(
          0.22 * glowLevel
        ).toFixed(2)})`,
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
      // Warm yellow-amber glow + soft bloom on active lyric string
      tokens.push({
        text: piece,
        color: '#ffe49e',
        glow: `0 0 ${Math.round(26 * bloomMul)}px rgba(255, 198, 92, ${(
          0.54 +
          glowLevel * 0.3
        ).toFixed(2)}), 0 0 ${Math.round(9 * bloomMul)}px rgba(255, 232, 168, ${(
          0.38 +
          glowLevel * 0.16
        ).toFixed(2)})`,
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
        glow: `0 0 ${Math.round(16 * bloomMul)}px rgba(255,92,124,0.42)`,
      });
    } else if (KEYWORDS.has(piece)) {
      tokens.push({
        text: piece,
        color: '#c77dff',
        glow: `0 0 ${Math.round(20 * bloomMul)}px rgba(199,125,255,0.48)`,
        isKeyword: true,
      });
    } else if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(piece)) {
      const nextChar = code.slice(lastIndex).trimStart()[0];
      if (nextChar === '(') {
        tokens.push({
          text: piece,
          color: '#60a5fa',
          glow: `0 0 ${Math.round(18 * bloomMul)}px rgba(96,165,250,0.46)`,
        });
      } else {
        tokens.push({
          text: piece,
          color: '#ff5c7c',
          glow: `0 0 ${Math.round(16 * bloomMul)}px rgba(255,92,124,0.4)`,
        });
      }
    } else if (piece === '{' || piece === '}') {
      tokens.push({
        text: piece,
        color: '#c77dff',
        glow: '0 0 12px rgba(199,125,255,0.34)',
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
          textDecorationColor: showSquiggle ? 'rgba(239, 68, 68, 0.88)' : 'transparent',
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
 * Natural per-character typing cadence synced to vocal timestamps:
 * - Starts at line.start, ends cleanly at line.end (preserving breath pauses between lines).
 * - Non-linear human cadence per character (slight micro-variation, never robotic linear).
 * - Emotional words ("hidup", "mati", "tanpamu", etc.) hold slightly longer for dramatic weight.
 */
function mapNaturalCharProgress(u: number, seed: number, emotional: boolean): number {
  const clamped = Math.max(0, Math.min(1, u));
  // Subtle organic human typing wave (monotonically increasing!)
  const baseCurve = emotional
    ? Easing.bezier(0.16, 0.6, 0.24, 1.0)(clamped)
    : Easing.bezier(0.24, 0.68, 0.34, 1.0)(clamped);
  const ripple = Math.sin(clamped * Math.PI * 3 + seed) * 0.032 * Math.sin(clamped * Math.PI);
  return Math.max(0, Math.min(1, baseCurve + ripple));
}

function computeVocalSyncedReveal(
  line: LyricLine,
  fullCode: string,
  timeSec: number,
  isClimaxLine: boolean
): { revealedChars: number; smoothCharPos: number; progress: number; isTypingNow: boolean } {
  const start = line.start;
  const end = Math.max(start + 0.35, line.end);

  if (timeSec < start) {
    return { revealedChars: 0, smoothCharPos: 0, progress: 0, isTypingNow: false };
  }
  if (timeSec >= end) {
    return {
      revealedChars: fullCode.length,
      smoothCharPos: fullCode.length,
      progress: 1,
      isTypingNow: false,
    };
  }

  const lineDur = end - start;
  const elapsed = timeSec - start;
  const seed = (line.start * 7.3) % 6.28;

  const openQuote = fullCode.indexOf('"');
  const closeQuote = fullCode.lastIndexOf('"');
  const hasQuotedLyric =
    openQuote >= 0 && closeQuote > openQuote + 1 && line.words && line.words.length > 0;

  if (hasQuotedLyric) {
    const prefixEndChar = openQuote + 1;
    const suffixStartChar = closeQuote;
    const innerText = fullCode.slice(prefixEndChar, suffixStartChar);

    const prefixDur = Math.min(0.24, lineDur * 0.14);
    const suffixDur = Math.min(0.14, lineDur * 0.08);
    const innerStartSec = start + prefixDur;
    const innerEndSec = Math.max(innerStartSec + 0.15, end - suffixDur);

    if (timeSec < innerStartSec) {
      const p = mapNaturalCharProgress(elapsed / Math.max(0.05, prefixDur), seed, false);
      const pos = Math.max(1, p * prefixEndChar);
      return {
        revealedChars: Math.max(1, Math.round(pos)),
        smoothCharPos: pos,
        progress: pos / fullCode.length,
        isTypingNow: true,
      };
    }

    if (timeSec >= innerEndSec) {
      const p = (timeSec - innerEndSec) / Math.max(0.05, end - innerEndSec);
      const suffixLen = fullCode.length - suffixStartChar;
      const pos = Math.min(fullCode.length, suffixStartChar + p * suffixLen);
      return {
        revealedChars: Math.min(fullCode.length, Math.ceil(pos)),
        smoothCharPos: pos,
        progress: pos / fullCode.length,
        isTypingNow: true,
      };
    }

    const words = line.words;
    const wFirstStart = words[0].start;
    const wLastEnd = Math.max(wFirstStart + 0.15, words[words.length - 1].end);
    const wSpan = wLastEnd - wFirstStart;
    const innerSpan = innerEndSec - innerStartSec;

    let searchPos = 0;
    const spans = words.map((w, idx) => {
      const cleanW = w.text.replace(/[^a-zA-Z0-9]/g, '');
      const found = innerText.toLowerCase().indexOf(w.text.toLowerCase(), searchPos);
      const cStart = found >= 0 ? found : searchPos;
      const cEnd = Math.min(innerText.length, cStart + w.text.length);
      searchPos = Math.min(innerText.length, cEnd + 1);

      const tStart = innerStartSec + ((w.start - wFirstStart) / wSpan) * innerSpan;
      const tEnd = innerStartSec + ((w.end - wFirstStart) / wSpan) * innerSpan;
      const isEmotional =
        isClimaxLine || idx === words.length - 1 || EMOTIONAL_WORD_RE.test(cleanW);
      return { cStart, cEnd, tStart, tEnd, isEmotional };
    });

    let innerPos = 0;
    for (let i = 0; i < spans.length; i++) {
      const sp = spans[i];
      if (timeSec >= sp.tEnd) {
        innerPos = sp.cEnd;
        if (i < spans.length - 1 && innerPos < innerText.length) {
          innerPos = Math.min(innerText.length, sp.cEnd + 1);
        }
      } else if (timeSec >= sp.tStart) {
        const wProg = (timeSec - sp.tStart) / Math.max(0.06, sp.tEnd - sp.tStart);
        const natural = mapNaturalCharProgress(wProg, seed + i * 1.4, sp.isEmotional);
        innerPos = sp.cStart + natural * Math.max(1, sp.cEnd - sp.cStart);
        break;
      } else {
        break;
      }
    }

    const smoothPos = Math.min(suffixStartChar, prefixEndChar + innerPos);
    return {
      revealedChars: Math.max(1, Math.ceil(smoothPos)),
      smoothCharPos: Math.max(1, smoothPos),
      progress: smoothPos / fullCode.length,
      isTypingNow: true,
    };
  }

  // Non-quoted comment lines (e.g. "// Aku mati tanpamu")
  const rawProg = Math.max(0, Math.min(1, elapsed / lineDur));
  const natural = mapNaturalCharProgress(rawProg, seed, isClimaxLine);
  const smoothPos = Math.max(1, natural * fullCode.length);
  return {
    revealedChars: Math.max(1, Math.ceil(smoothPos)),
    smoothCharPos: smoothPos,
    progress: smoothPos / fullCode.length,
    isTypingNow: true,
  };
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

function isEmotionalLine(text: string, errorHint?: string): boolean {
  if (errorHint) return true;
  return /\b(mati|tanpamu|hidup|segila|sebodoh)\b/i.test(text);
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
  const lastIdx = codeEntries.length - 1;
  const lastLyric = lastIdx >= 0 ? codeEntries[lastIdx] : null;
  const lastLyricStart = lastLyric ? lastLyric.line.start : Math.max(2, totalSec - 4);
  const lastLyricEnd = lastLyric ? lastLyric.line.end : Math.max(2, totalSec - 1.5);

  // Intro soft fade-in & Outro hold -> slow fade to black (glow dims smoothly together!)
  const brandIntroDur = getBrandIntroDurationSec(firstLyricStart);
  const introOpacity = interpolate(timeSec, [0, 0.5], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.quad),
  });
  const fadeOutStart = Math.max(lastLyricEnd + 0.55, totalSec - 1.15);
  const fadeOutEnd = Math.min(totalSec + 0.15, fadeOutStart + 0.72);
  const outroBlackOpacity = interpolate(timeSec, [fadeOutStart, fadeOutEnd], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.quad),
  });
  const outroGlowFade = 1 - outroBlackOpacity;

  // Smooth emotional glow envelope (rises at emotional climax moments, dims down softly in outro)
  const baseClimaxGlow = interpolate(
    songProgress,
    [0, 0.32, 0.55, 0.85, 1.0],
    [0.05, 0.28, 0.85, 1.0, 0.45],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );
  const glowLevel = baseClimaxGlow * outroGlowFade;

  // Header types calmly right as the brand intro dissolves into the editor
  const headerStartSec = Math.max(0.2, brandIntroDur - 0.55);
  const headerEndSec = Math.max(
    headerStartSec + 0.8,
    Math.min(headerStartSec + 2.1, firstLyricStart - 0.4)
  );
  const headerProgress = interpolate(timeSec, [headerStartSec, headerEndSec], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.cubic),
  });
  const headerSmoothPos = headerProgress * chrome.headerCode.length;
  const headerRevealed = Math.floor(headerSmoothPos);

  // Currently active lyric index
  let activeIdx = -1;
  for (let i = 0; i < lyrics.length; i++) {
    if (timeSec >= lyrics[i].start) {
      activeIdx = i;
    }
  }

  // =========================================================================
  // EXTREME CLOSE-UP CARET-TRACKING CAMERA:
  // - Smooth vertical scroll (~0.52s ease-in-out) AND smooth horizontal reset to start of new line
  // - As each character is typed, camera glides smoothly LEFT so active caret stays at ~65% width (ANCHOR_X=700)
  // - Continuous slow push-in (1.38x -> 1.62x) + gentle per-line dolly (+4.5% -> settle)
  // - Climax ("Aku mati tanpamu"): zooms closer (~1.82x) and holds calmly!
  // =========================================================================
  const headerMinFocusX = EDITOR_PAD_LEFT + GUTTER_W + 250;
  const headerCaretX = EDITOR_PAD_LEFT + GUTTER_W + headerSmoothPos * CHAR_W;
  let focusX = Math.max(headerMinFocusX, headerCaretX);
  let focusY = EDITOR_TOP_OFFSET + 1 * ROW_STEP + ROW_STEP / 2;

  for (let i = 0; i < codeEntries.length; i++) {
    const { line, meta } = codeEntries[i];
    const transitionStart = Math.max(0, line.start - 0.34);
    const transitionEnd = transitionStart + 0.52;
    if (timeSec < transitionStart) break;

    const glide = interpolate(timeSec, [transitionStart, transitionEnd], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.inOut(Easing.cubic),
    });

    const rowIndex = i + 2;
    const isFinal = i === lastIdx;
    const isClimax = isFinal || isEmotionalLine(line.text, meta.errorHint);
    const { smoothCharPos } = computeVocalSyncedReveal(line, meta.code, timeSec, isClimax);

    const indentPx = Math.min(2, meta.indent) * INDENT_STEP;
    const lineStartX = EDITOR_PAD_LEFT + GUTTER_W + indentPx;
    const liveCaretX = lineStartX + smoothCharPos * CHAR_W;

    // Start comfortably readable near left-center, then track cursor smoothly at ~65% screen width!
    const lineMinFocusX = lineStartX + 235;
    const lineTargetX = Math.max(lineMinFocusX, liveCaretX);
    const lineTargetY = EDITOR_TOP_OFFSET + rowIndex * ROW_STEP + ROW_STEP / 2;

    focusX = focusX + (lineTargetX - focusX) * glide;
    focusY = focusY + (lineTargetY - focusY) * glide;
  }

  const smoothRow = (focusY - EDITOR_TOP_OFFSET - ROW_STEP / 2) / ROW_STEP;

  // Continuous slow push-in (1.38x -> 1.62x)
  const continuousPushIn = interpolate(songProgress, [0, 1], [1.38, 1.62], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.sin),
  });

  // Small dolly push per new line (+4.5% -> smooth settle)
  let lineDollyBoost = 0;
  for (let i = 0; i < codeEntries.length - 1; i++) {
    const dt = timeSec - codeEntries[i].line.start;
    if (dt >= -0.05 && dt <= 1.2) {
      const up = interpolate(dt, [-0.05, 0.32], [0, 1], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
        easing: Easing.out(Easing.cubic),
      });
      const settle = interpolate(dt, [0.32, 1.2], [1, 0], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
        easing: Easing.inOut(Easing.cubic),
      });
      lineDollyBoost = Math.max(lineDollyBoost, up * settle * 0.045);
    }
  }

  // Climax extra zoom on "Aku mati tanpamu" lines (mid emotional peak + final outro hold!)
  let midClimaxBoost = 0;
  for (let i = 0; i < codeEntries.length - 1; i++) {
    if (/mati tanpamu/i.test(codeEntries[i].line.text)) {
      const l = codeEntries[i].line;
      const inPeak = interpolate(
        timeSec,
        [l.start - 0.15, l.start + 0.65, l.end + 0.2, l.end + 0.9],
        [0, 1, 1, 0],
        { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
      );
      midClimaxBoost = Math.max(midClimaxBoost, inPeak * 0.14);
    }
  }

  const finalClimaxRamp =
    lastIdx >= 0
      ? interpolate(timeSec, [lastLyricStart - 0.15, lastLyricEnd], [0, 1], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
          easing: Easing.inOut(Easing.cubic),
        })
      : 0;
  const preFinalScale = continuousPushIn + lineDollyBoost + midClimaxBoost;
  const camScale = preFinalScale + (1.82 - preFinalScale) * finalClimaxRamp;

  // Subtle handheld drift + slow 1-3 degree dutch tilt (never jerky)
  const handheldX = Math.sin(timeSec * 0.44) * 7 + Math.cos(timeSec * 0.24) * 3.5;
  const handheldY = Math.cos(timeSec * 0.36) * 5.5 + Math.sin(timeSec * 0.2) * 2.5;
  const camRotateX = 2.2 + Math.sin(timeSec * 0.22) * 0.65; // ~1.55°..2.85°
  const camRotateY = -2.1 + Math.cos(timeSec * 0.17) * 0.75; // ~-2.85°..-1.35°
  const camRotateZ = -1.7 + Math.sin(timeSec * 0.19) * 0.65; // ~-2.35°..-1.05°

  // Parallax layers (background moves noticeably slower than foreground caret-tracked code!)
  const deltaX = focusX - headerMinFocusX;
  const deltaY = (smoothRow - 1) * ROW_STEP;

  const farParX = -deltaX * 0.18 + handheldX * 0.22;
  const farParY = -deltaY * 0.18 + handheldY * 0.22;
  const farScale = 1 + (camScale - 1) * 0.18;

  const midParX = -deltaX * 0.42 + handheldX * 0.45;
  const midParY = -deltaY * 0.42 + handheldY * 0.45;
  const midScale = 1 + (camScale - 1) * 0.42;

  // Soft slow-breathing caret (sinusoidal, never harsh blink)
  const caretBreathOpacity = (0.38 + 0.62 * (0.5 + 0.5 * Math.sin(timeSec * 3.4))) * outroGlowFade;

  const rimLightX = interpolate(songProgress, [0, 1], [16, 82], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const amberGlowAlpha = (0.1 + glowLevel * 0.095) * outroGlowFade;
  const tealRimAlpha = (0.12 + glowLevel * 0.055) * outroGlowFade;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#05060a',
        fontFamily: FONT_MONO,
        overflow: 'hidden',
        opacity: introOpacity,
      }}
    >
      {/* FAR PARALLAX LAYER (0.18x): Teal Rim Light + Lower Depth Glow + Far Bokeh Dust */}
      <AbsoluteFill
        style={{
          pointerEvents: 'none',
          transformOrigin: `${ANCHOR_X}px ${ANCHOR_Y}px`,
          transform: `translate3d(${farParX.toFixed(1)}px, ${farParY.toFixed(
            1
          )}px, 0px) scale(${farScale.toFixed(4)})`,
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: `${rimLightX.toFixed(1)}%`,
            top: '2%',
            width: 960,
            height: 600,
            transform: 'translate(-50%, -30%)',
            background: `radial-gradient(ellipse at center, rgba(32, 186, 218, ${tealRimAlpha.toFixed(
              3
            )}) 0%, rgba(18, 102, 168, ${(tealRimAlpha * 0.45).toFixed(
              3
            )}) 44%, transparent 74%)`,
            filter: 'blur(90px)',
          }}
        />

        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: '80%',
            width: 1120,
            height: 640,
            transform: 'translate(-50%, -50%)',
            background: `radial-gradient(ellipse at center, rgba(24, 68, 112, ${(
              0.095 * outroGlowFade
            ).toFixed(3)}) 0%, rgba(12, 22, 44, 0.04) 48%, transparent 78%)`,
            filter: 'blur(92px)',
          }}
        />

        {Array.from({ length: BOKEH_FAR_COUNT }, (_, i) => {
          const seedX = random(`ef-x-${i}`) * 1300 - 110;
          const seedY = random(`ef-y-${i}`) * 2120 - 80;
          const speedY = 9 + random(`ef-sy-${i}`) * 14;
          const driftAmp = 12 + random(`ef-da-${i}`) * 20;
          const driftFreq = 0.22 + random(`ef-df-${i}`) * 0.24;
          const size = 14 + random(`ef-sz-${i}`) * 26;
          const blurPx = 5 + random(`ef-bl-${i}`) * 8;
          const isWarm = i % 3 !== 0;
          const alpha = (0.04 + random(`ef-op-${i}`) * 0.075 + glowLevel * 0.025) * outroGlowFade;

          const y = ((seedY - timeSec * speedY) % 2120 + 2120) % 2120 - 80;
          const x = seedX + Math.sin(timeSec * driftFreq + i * 1.9) * driftAmp;

          return (
            <div
              key={`far-${i}`}
              style={{
                position: 'absolute',
                left: x,
                top: y,
                width: size,
                height: size,
                borderRadius: '50%',
                backgroundColor: isWarm
                  ? `rgba(255, 208, 128, ${alpha.toFixed(3)})`
                  : `rgba(96, 208, 236, ${alpha.toFixed(3)})`,
                filter: `blur(${blurPx.toFixed(1)}px)`,
              }}
            />
          );
        })}
      </AbsoluteFill>

      {/* MID PARALLAX LAYER (0.42x): Warm Amber Active Glow + Mid Bokeh Dust */}
      <AbsoluteFill
        style={{
          pointerEvents: 'none',
          transformOrigin: `${ANCHOR_X}px ${ANCHOR_Y}px`,
          transform: `translate3d(${midParX.toFixed(1)}px, ${(midParY * 0.35).toFixed(
            1
          )}px, 0px) scale(${midScale.toFixed(4)})`,
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: `${ANCHOR_X - 80}px`,
            top: `${ANCHOR_Y}px`,
            width: 960,
            height: 480,
            transform: 'translate(-50%, -50%)',
            background: `radial-gradient(ellipse at center, rgba(255, 194, 88, ${amberGlowAlpha.toFixed(
              3
            )}) 0%, rgba(255, 138, 72, ${(amberGlowAlpha * 0.4).toFixed(
              3
            )}) 44%, transparent 76%)`,
            filter: 'blur(82px)',
          }}
        />

        {Array.from({ length: BOKEH_MID_COUNT }, (_, i) => {
          const seedX = random(`em-x-${i}`) * 1300 - 110;
          const seedY = random(`em-y-${i}`) * 2080 - 60;
          const speedY = 15 + random(`em-sy-${i}`) * 20;
          const driftAmp = 16 + random(`em-da-${i}`) * 24;
          const driftFreq = 0.28 + random(`em-df-${i}`) * 0.3;
          const size = 7 + random(`em-sz-${i}`) * 15;
          const blurPx = 2.5 + random(`em-bl-${i}`) * 5;
          const isWarm = i % 2 === 0;
          const alpha = (0.055 + random(`em-op-${i}`) * 0.085 + glowLevel * 0.03) * outroGlowFade;

          const y = ((seedY - timeSec * speedY) % 2080 + 2080) % 2080 - 60;
          const x = seedX + Math.sin(timeSec * driftFreq + i * 2.3) * driftAmp;

          return (
            <div
              key={`mid-${i}`}
              style={{
                position: 'absolute',
                left: x,
                top: y,
                width: size,
                height: size,
                borderRadius: '50%',
                backgroundColor: isWarm
                  ? `rgba(255, 222, 154, ${alpha.toFixed(3)})`
                  : `rgba(138, 224, 244, ${alpha.toFixed(3)})`,
                filter: `blur(${blurPx.toFixed(1)}px)`,
              }}
            />
          );
        })}
      </AbsoluteFill>

      {/* FOREGROUND EXTREME CLOSE-UP CARET-TRACKING CAMERA STAGE (1.0x) */}
      <AbsoluteFill
        style={{
          perspective: 1400,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: 2600,
            height: 3600,
            transformOrigin: `${ANCHOR_X}px ${ANCHOR_Y}px`,
            transform: `translate3d(${handheldX.toFixed(1)}px, ${handheldY.toFixed(
              1
            )}px, 0px) scale(${camScale.toFixed(4)}) rotateX(${camRotateX.toFixed(
              2
            )}deg) rotateY(${camRotateY.toFixed(2)}deg) rotateZ(${camRotateZ.toFixed(
              2
            )}deg) translate3d(${(ANCHOR_X - focusX).toFixed(1)}px, ${(
              ANCHOR_Y - focusY
            ).toFixed(1)}px, 0px)`,
          }}
        >
          {/* Dimmed & Softly Blurred VS Code Tab Bar + Breadcrumb */}
          <div
            style={{
              position: 'absolute',
              top: 96,
              left: EDITOR_PAD_LEFT,
              width: 1850,
              borderBottom: '2px solid rgba(148, 163, 184, 0.12)',
              backgroundColor: 'rgba(6, 9, 17, 0.72)',
              borderRadius: '10px 10px 0 0',
              opacity: 0.38,
              filter: 'blur(1.8px)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                paddingLeft: 18,
                height: 64,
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
                <span style={{ fontSize: 26, fontWeight: 600, color: '#e2e8f0' }}>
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
                  opacity: 0.45,
                }}
              >
                <span style={{ fontSize: 18, fontWeight: 700, color: '#94a3b8' }}>
                  {chrome.badgeText}
                </span>
                <span style={{ fontSize: 24, color: '#94a3b8' }}>{chrome.neighborTab}</span>
              </div>
            </div>

            <div
              style={{
                height: 42,
                backgroundColor: 'rgba(8, 11, 20, 0.82)',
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

          {/* Code Rows inside Virtual Monitor */}
          <div
            style={{
              position: 'absolute',
              left: EDITOR_PAD_LEFT,
              top: EDITOR_TOP_OFFSET,
              width: 2300,
            }}
          >
            {/* Row 0: Song Comment */}
            {(() => {
              const dist = Math.abs(0 - smoothRow);
              const dofBlur = interpolate(dist, [0.15, 1.0, 2.0, 3.2], [0, 1.4, 3.0, 5.2], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              });
              const rowOpacity = interpolate(dist, [0.15, 1.0, 2.0, 3.2], [0.58, 0.36, 0.16, 0.05], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              });
              return (
                <div
                  style={{
                    height: ROW_STEP,
                    display: 'flex',
                    alignItems: 'center',
                    opacity: rowOpacity,
                    filter: dofBlur > 0.12 ? `blur(${dofBlur.toFixed(2)}px)` : 'none',
                  }}
                >
                  <span style={{ width: GUTTER_W, fontSize: 28, color: '#475569' }}>01</span>
                  <span style={{ fontSize: 36, color: '#64748b', fontStyle: 'italic', whiteSpace: 'nowrap' }}>
                    {chrome.commentLine}
                  </span>
                </div>
              );
            })()}

            {/* Row 1: Function Declaration */}
            {(() => {
              const dist = Math.abs(1 - smoothRow);
              const activeStrength = interpolate(dist, [0, 0.42], [1, 0], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              });
              const dofBlur = interpolate(dist, [0.12, 1.0, 2.0, 3.2], [0, 1.4, 3.0, 5.2], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              });
              const rowOpacity = interpolate(dist, [0.12, 1.0, 2.0, 3.2], [1, 0.48, 0.22, 0.06], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              });
              const headerTokens = tokenizeCode(chrome.headerCode, glowLevel);
              const isHeaderCursor = activeIdx === -1;

              return (
                <div
                  style={{
                    height: ROW_STEP,
                    display: 'flex',
                    alignItems: 'center',
                    position: 'relative',
                    paddingLeft: 18,
                    marginLeft: -18,
                    backgroundColor: `rgba(18, 38, 72, ${(activeStrength * 0.42).toFixed(3)})`,
                    borderTop: `1px solid rgba(96, 165, 250, ${(activeStrength * 0.22).toFixed(3)})`,
                    borderBottom: `1px solid rgba(255, 200, 110, ${(activeStrength * 0.16).toFixed(3)})`,
                    borderLeft: `4px solid rgba(255, 212, 128, ${(activeStrength * 0.85).toFixed(3)})`,
                    opacity: rowOpacity,
                    filter: dofBlur > 0.12 ? `blur(${dofBlur.toFixed(2)}px)` : 'none',
                  }}
                >
                  <span
                    style={{
                      width: GUTTER_W,
                      flexShrink: 0,
                      fontSize: 28,
                      color: activeStrength > 0.5 ? '#e2e8f0' : '#475569',
                    }}
                  >
                    02
                  </span>
                  <div style={{ fontSize: FONT_SIZE, lineHeight: 1.2, whiteSpace: 'nowrap' }}>
                    {renderSlicedTokens(headerTokens, headerRevealed, activeStrength, false)}
                    {isHeaderCursor && (
                      <span
                        style={{
                          display: 'inline-block',
                          width: 4.5,
                          height: '1.14em',
                          backgroundColor: '#fff9e6',
                          marginLeft: 2,
                          verticalAlign: '-0.16em',
                          boxShadow:
                            '0 0 18px 4px rgba(255,212,118,0.92), 0 0 42px 9px rgba(255,164,76,0.48)',
                          opacity: headerProgress < 1 ? 1 : caretBreathOpacity,
                        }}
                      />
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Rows 2..N+1: Extreme Close-Up Tracked Lyric Code Lines */}
            {codeEntries.map((entry, idx) => {
              const { line, meta } = entry;
              const rowIndex = idx + 2;
              const rowNum = String(rowIndex + 1).padStart(2, '0');
              const isFuture = timeSec < line.start;
              const isActive = idx === activeIdx;
              const isFinalLine = idx === lastIdx;

              if (isFuture) {
                return <div key={line.id} style={{ height: ROW_STEP }} />;
              }

              const emotional = isFinalLine || isEmotionalLine(line.text, meta.errorHint);
              const { revealedChars, progress, isTypingNow } = computeVocalSyncedReveal(
                line,
                meta.code,
                timeSec,
                emotional
              );

              const fullCode = meta.code;
              const tokens = tokenizeCode(fullCode, glowLevel);
              const autoCloseGhost = isActive
                ? getAutoCloseGhost(fullCode, revealedChars)
                : '';

              const indentPx = Math.min(2, meta.indent) * INDENT_STEP;

              // Continuous gradual Depth-of-Field blur:
              // Active (dist=0): 0px sharp; 1 row above: ~1.4px light; 2 rows: ~3.0px med; 3+: ~5.2px very blurred & nearly gone!
              const dist = Math.abs(rowIndex - smoothRow);
              const activeStrength = isActive
                ? 1
                : interpolate(dist, [0.08, 0.85], [0.85, 0], {
                    extrapolateLeft: 'clamp',
                    extrapolateRight: 'clamp',
                  });
              const dofBlur = isActive
                ? 0
                : interpolate(dist, [0.1, 1.0, 2.0, 3.1], [0, 1.4, 3.0, 5.2], {
                    extrapolateLeft: 'clamp',
                    extrapolateRight: 'clamp',
                  });
              const rowOpacity = isActive
                ? 1
                : interpolate(dist, [0.1, 1.0, 2.0, 3.1], [0.95, 0.48, 0.22, 0.06], {
                    extrapolateLeft: 'clamp',
                    extrapolateRight: 'clamp',
                  });

              // Subtle Editor Details:
              // 1. Autocomplete dropdown ONLY on "Tak pernah ku mengerti" (or first non-error autocomplete line)
              const isMengertiLine = /tak pernah ku mengerti/i.test(line.text);
              const showAutocomplete =
                isActive &&
                !meta.errorHint &&
                (isMengertiLine || idx === 0) &&
                Array.isArray(meta.autocomplete) &&
                meta.autocomplete.length >= 2 &&
                progress > 0.24 &&
                progress < 0.92;

              // 2. Red wavy underline + small subtle hint at the RIGHT END of emotional lines ("! cinta buta", "! tak terbalas")
              const showErrorLens =
                Boolean(meta.errorHint) && (!isActive || progress >= 0.72);

              // Transparent Dark-Blue Active Highlight Band + Subtle Edge Light
              const bandAlpha = activeStrength * (0.4 + glowLevel * 0.14) * outroGlowFade;
              const topEdgeAlpha = activeStrength * (0.24 + glowLevel * 0.16) * outroGlowFade;
              const botEdgeAlpha = activeStrength * (0.18 + glowLevel * 0.14) * outroGlowFade;
              const leftAccentAlpha = activeStrength * (0.82 + glowLevel * 0.18) * outroGlowFade;

              return (
                <div
                  key={line.id}
                  style={{
                    height: ROW_STEP,
                    display: 'flex',
                    alignItems: 'center',
                    position: 'relative',
                    paddingLeft: 18,
                    marginLeft: -18,
                    backgroundColor: `rgba(16, 36, 68, ${bandAlpha.toFixed(3)})`,
                    borderTop: `1px solid rgba(96, 178, 255, ${topEdgeAlpha.toFixed(3)})`,
                    borderBottom: `1px solid rgba(255, 202, 112, ${botEdgeAlpha.toFixed(3)})`,
                    borderLeft: `4px solid rgba(255, 212, 128, ${leftAccentAlpha.toFixed(3)})`,
                    boxShadow:
                      activeStrength > 0.4
                        ? `0 0 ${Math.round(44 + glowLevel * 28)}px rgba(255, 190, 90, ${(
                            0.08 * outroGlowFade +
                            glowLevel * 0.08
                          ).toFixed(3)})`
                        : 'none',
                    opacity: rowOpacity,
                    filter: dofBlur > 0.12 ? `blur(${dofBlur.toFixed(2)}px)` : 'none',
                  }}
                >
                  <span
                    style={{
                      width: GUTTER_W,
                      flexShrink: 0,
                      fontSize: 28,
                      color: activeStrength > 0.5 ? '#cbd5e1' : '#475569',
                      fontWeight: activeStrength > 0.5 ? 600 : 400,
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
                        activeStrength * outroGlowFade,
                        Boolean(meta.errorHint) && progress >= 0.58
                      )}

                      {isActive && (
                        <span
                          style={{
                            display: 'inline-block',
                            width: 4.5,
                            height: '1.14em',
                            backgroundColor: isFinalLine ? '#ffe4f2' : '#fff9e6',
                            marginLeft: 2,
                            verticalAlign: '-0.16em',
                            boxShadow: isFinalLine
                              ? `0 0 ${Math.round(20 * outroGlowFade)}px 4px rgba(244, 114, 182, ${(
                                  0.92 * outroGlowFade
                                ).toFixed(2)}), 0 0 ${Math.round(
                                  48 * outroGlowFade
                                )}px 10px rgba(255, 180, 110, ${(0.45 * outroGlowFade).toFixed(2)})`
                              : `0 0 ${Math.round(
                                  18 + glowLevel * 12
                                )}px 4px rgba(255, 212, 118, ${(0.9 * outroGlowFade).toFixed(
                                  2
                                )}), 0 0 ${Math.round(
                                  44 + glowLevel * 22
                                )}px 10px rgba(255, 162, 74, ${(
                                  (0.42 + glowLevel * 0.2) *
                                  outroGlowFade
                                ).toFixed(2)})`,
                            opacity: isTypingNow ? outroGlowFade : caretBreathOpacity,
                          }}
                        />
                      )}

                      {autoCloseGhost && (
                        <span style={{ color: 'rgba(255, 224, 150, 0.3)' }}>
                          {autoCloseGhost}
                        </span>
                      )}

                      {/* Subtle Error Hint at Right End of Emotional Line */}
                      {showErrorLens && meta.errorHint && (
                        <span
                          style={{
                            marginLeft: 28,
                            fontSize: 23,
                            color: 'rgba(248, 113, 113, 0.78)',
                            opacity: activeStrength > 0.5 ? 0.82 : 0.35,
                            fontStyle: 'italic',
                            textShadow:
                              activeStrength > 0.5
                                ? '0 0 12px rgba(239,68,68,0.38)'
                                : 'none',
                          }}
                        >
                          {`! ${meta.errorHint}`}
                        </span>
                      )}
                    </div>

                    {/* Subtle Glass Monitor Reflection directly under active line */}
                    {isActive && (
                      <div
                        style={{
                          position: 'absolute',
                          left: indentPx,
                          top: '100%',
                          fontSize: FONT_SIZE,
                          lineHeight: 1.15,
                          whiteSpace: 'nowrap',
                          transform: 'scaleY(-0.74)',
                          transformOrigin: 'top left',
                          opacity: (0.19 + glowLevel * 0.06) * outroGlowFade,
                          filter: 'blur(1.8px)',
                          WebkitMaskImage:
                            'linear-gradient(180deg, rgba(0,0,0,0.82) 0%, rgba(0,0,0,0) 86%)',
                          maskImage:
                            'linear-gradient(180deg, rgba(0,0,0,0.82) 0%, rgba(0,0,0,0) 86%)',
                          pointerEvents: 'none',
                          userSelect: 'none',
                        }}
                      >
                        {renderSlicedTokens(tokens, revealedChars, 0, false)}
                      </div>
                    )}

                    {/* Subtle Small Autocomplete Dropdown on "Tak pernah ku mengerti" */}
                    {showAutocomplete && meta.autocomplete && (
                      <div
                        style={{
                          position: 'absolute',
                          left: Math.max(indentPx, revealedChars * CHAR_W - 140),
                          top: '122%',
                          width: 280,
                          backgroundColor: 'rgba(10, 14, 24, 0.88)',
                          border: '1px solid rgba(148, 163, 184, 0.2)',
                          borderRadius: 6,
                          boxShadow: '0 16px 38px rgba(0,0,0,0.75)',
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
                                padding: '6px 14px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                backgroundColor: selected
                                  ? 'rgba(37, 99, 235, 0.72)'
                                  : 'transparent',
                                color: selected ? '#f8fafc' : '#94a3b8',
                                fontSize: 20,
                                fontWeight: selected ? 600 : 400,
                              }}
                            >
                              <span>{`"${opt}"`}</span>
                              <span style={{ fontSize: 15, opacity: selected ? 0.82 : 0.45 }}>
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

            {/* Structural Closing Brace & Export Dimmed Below (ensures lower half is never an empty void) */}
            {(() => {
              const closeRow = Math.max(activeIdx + 3, 4);
              const closeDist = Math.abs(closeRow - smoothRow);
              const closeBlur = Math.min(4.6, Math.max(1.2, closeDist * 1.15));
              return (
                <>
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      top: closeRow * ROW_STEP,
                      height: ROW_STEP,
                      display: 'flex',
                      alignItems: 'center',
                      opacity: (timeSec >= lastLyricEnd ? 0.45 : 0.22) * outroGlowFade,
                      filter: `blur(${closeBlur.toFixed(2)}px)`,
                    }}
                  >
                    <span style={{ width: GUTTER_W, fontSize: 28, color: '#334155' }}>
                      {String(codeEntries.length + 3).padStart(2, '0')}
                    </span>
                    <span style={{ fontSize: FONT_SIZE, color: '#c77dff' }}>
                      {chrome.closingCode}
                    </span>
                  </div>
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      top: (closeRow + 1) * ROW_STEP,
                      height: ROW_STEP,
                      display: 'flex',
                      alignItems: 'center',
                      opacity: (timeSec >= lastLyricEnd ? 0.3 : 0.14) * outroGlowFade,
                      filter: `blur(${(closeBlur + 1.1).toFixed(2)}px)`,
                    }}
                  >
                    <span style={{ width: GUTTER_W, fontSize: 28, color: '#334155' }}>
                      {String(codeEntries.length + 4).padStart(2, '0')}
                    </span>
                    <span style={{ fontSize: 34, color: '#64748b', whiteSpace: 'nowrap' }}>
                      {chrome.exportFooter}
                    </span>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      </AbsoluteFill>

      {/* Soft Left & Right Edge Blur/Falloff Mask so viewer focus locks cleanly on center */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: 110,
          background: 'linear-gradient(90deg, rgba(5,6,10,0.86) 0%, rgba(5,6,10,0) 100%)',
          backdropFilter: 'blur(2.5px)',
          WebkitBackdropFilter: 'blur(2.5px)',
          pointerEvents: 'none',
          zIndex: 28,
        }}
      />
      <div
        style={{
          position: 'absolute',
          right: 0,
          top: 0,
          bottom: 0,
          width: 110,
          background: 'linear-gradient(270deg, rgba(5,6,10,0.86) 0%, rgba(5,6,10,0) 100%)',
          backdropFilter: 'blur(2.5px)',
          WebkitBackdropFilter: 'blur(2.5px)',
          pointerEvents: 'none',
          zIndex: 28,
        }}
      />

      {/* Strong Optical Cinema Vignette around Frame Edges */}
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(ellipse 80% 68% at 54% 52%, rgba(5,6,10,0) 34%, rgba(5,6,10,0.62) 72%, rgba(2,3,6,0.96) 100%)',
          pointerEvents: 'none',
          zIndex: 30,
        }}
      />

      {/* Subtle Chromatic Aberration Fringe at Frame Edges */}
      <AbsoluteFill
        style={{
          pointerEvents: 'none',
          zIndex: 32,
          boxShadow:
            'inset 16px 0 44px rgba(34, 211, 238, 0.06), inset -16px 0 44px rgba(244, 63, 94, 0.06), inset 0 14px 36px rgba(56, 189, 248, 0.045), inset 0 -14px 36px rgba(251, 146, 60, 0.045)',
        }}
      />

      {/* Fine Cinematic Film Grain (5%) */}
      <FilmGrain energy={0.16} dark grainOpacity={0.05} />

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
