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
  'default',
  'Error',
  'Exception',
]);

// Unscaled virtual editor geometry (scaled 1.30x -> 1.65x -> 1.96x by cinema camera)
const ACTIVE_ANCHOR_Y = 768; // Exactly 40% from top of 1920px frame
const ROW_STEP = 104;
const GUTTER_W = 46;
const INDENT_STEP = 18;
const STAGE_WIDTH = 780;
const STAGE_LEFT = (1080 - STAGE_WIDTH) / 2; // 150px -> centered at x = 540px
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

function tokenizeCode(code: string, climaxBoost: number): SyntaxToken[] {
  const trimmed = code.trimStart();
  const bloomMul = 1 + climaxBoost * 0.45;
  if (trimmed.startsWith('//') || trimmed.startsWith('#')) {
    return [
      {
        text: code,
        color: '#f472b6',
        glow: `0 0 ${Math.round(18 * bloomMul)}px rgba(244,114,182,${(0.45 + climaxBoost * 0.25).toFixed(2)})`,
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
        color: '#ffe49e',
        glow: `0 0 ${Math.round(22 * bloomMul)}px rgba(255, 196, 92, ${(0.52 + climaxBoost * 0.28).toFixed(
          2
        )}), 0 0 ${Math.round(7 * bloomMul)}px rgba(255, 228, 158, 0.4)`,
        isString: true,
      });
    } else if (piece.startsWith('<')) {
      tokens.push({
        text: piece,
        color: '#38bdf8',
        glow: `0 0 ${Math.round(14 * bloomMul)}px rgba(56,189,248,0.42)`,
      });
    } else if (piece.startsWith('$')) {
      tokens.push({
        text: piece,
        color: '#ff5c7c',
        glow: `0 0 ${Math.round(14 * bloomMul)}px rgba(255,92,124,0.4)`,
      });
    } else if (KEYWORDS.has(piece)) {
      tokens.push({
        text: piece,
        color: '#c77dff',
        glow: `0 0 ${Math.round(16 * bloomMul)}px rgba(199,125,255,0.46)`,
        isKeyword: true,
      });
    } else if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(piece)) {
      const nextChar = code.slice(lastIndex).trimStart()[0];
      if (nextChar === '(') {
        tokens.push({
          text: piece,
          color: '#60a5fa',
          glow: `0 0 ${Math.round(16 * bloomMul)}px rgba(96,165,250,0.44)`,
        });
      } else {
        tokens.push({
          text: piece,
          color: '#ff5c7c',
          glow: `0 0 ${Math.round(14 * bloomMul)}px rgba(255,92,124,0.38)`,
        });
      }
    } else if (piece === '{' || piece === '}') {
      tokens.push({
        text: piece,
        color: '#c77dff',
        glow: '0 0 10px rgba(199,125,255,0.32)',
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
          textUnderlineOffset: showSquiggle ? '6px' : undefined,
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

    const words = line.words;
    const wFirstStart = words[0].start;
    const wLastEnd = Math.max(wFirstStart + 0.15, words[words.length - 1].end);
    const wSpan = wLastEnd - wFirstStart;
    const innerSpan = innerEndSec - innerStartSec;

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

    let innerChars = 0;
    for (let i = 0; i < spans.length; i++) {
      const sp = spans[i];
      if (timeSec >= sp.tEnd) {
        innerChars = sp.cEnd;
        if (i < spans.length - 1 && innerChars < innerText.length) {
          innerChars = Math.min(innerText.length, sp.cEnd + 1);
        }
      } else if (timeSec >= sp.tStart) {
        const wProg = (timeSec - sp.tStart) / Math.max(0.06, sp.tEnd - sp.tStart);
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

/**
 * Compute ideal unscaled fontSize for a code line so that at its expected camera zoom
 * (including +5.5% dolly peak) it fills ~86-90% of the 1080px screen with ZERO edge clipping!
 */
function computeAutoFitFontSize(
  charCount: number,
  indent: number,
  expectedScale: number
): number {
  // Visual target width = 920px (~85.2% of 1080px), keeping even the left line-number gutter 100% unclipped!
  const safeUnscaledWidth = Math.min(STAGE_WIDTH - 48, 920 / (expectedScale * 1.055));
  const overhead = GUTTER_W + 32 + Math.min(2, indent) * INDENT_STEP;
  const availCharsW = Math.max(200, safeUnscaledWidth - overhead);
  const rawSize = availCharsW / (Math.max(14, charCount) * 0.61);
  return Math.max(16.5, Math.min(30, Number(rawSize.toFixed(1))));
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

  // Smooth climax glow envelope (rises softly toward climax, eases down gently — zero flicker)
  const climaxGlow = interpolate(
    songProgress,
    [0, 0.35, 0.62, 0.86, 1.0],
    [0.0, 0.22, 0.88, 1.0, 0.28],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );

  // Header types smoothly during intro
  const headerStartSec = 0.2;
  const headerEndSec = Math.max(1.2, Math.min(2.6, firstLyricStart - 0.5));
  const headerProgress = interpolate(timeSec, [headerStartSec, headerEndSec], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.cubic),
  });
  const headerRevealed = Math.floor(headerProgress * chrome.headerCode.length);

  // Currently active lyric index
  let activeIdx = -1;
  for (let i = 0; i < lyrics.length; i++) {
    if (timeSec >= lyrics[i].start) {
      activeIdx = i;
    }
  }

  // Smooth ease-in-out vertical row scroll (starts gliding softly 0.3s before vocal start)
  let smoothRow = 1; // Row 0 = comment, Row 1 = header, Row 2.. = lyrics
  for (let i = 0; i < lyrics.length; i++) {
    const scrollStart = Math.max(0, lyrics[i].start - 0.3);
    const scrollEnd = scrollStart + 0.56;
    const step = interpolate(timeSec, [scrollStart, scrollEnd], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.inOut(Easing.cubic),
    });
    smoothRow += step;
  }

  const scrollOffsetY = ACTIVE_ANCHOR_Y - smoothRow * ROW_STEP - ROW_STEP / 2;

  // =========================================================================
  // CLOSE-UP CAMERA CHOREOGRAPHY:
  // 1. Continuous push-in: 130% (1.30) -> 165% (1.65) smoothly across the song
  // 2. Per-line dolly pulse: +5.2% zoom-in then smooth settle on each new line
  // 3. Final climax line: aggressive yet smooth zoom to ~196% (190-200%) focused on keyword + caret, then hold
  // =========================================================================
  const continuousPushIn = interpolate(songProgress, [0, 1], [1.3, 1.65], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.sin),
  });

  // Per-line smooth dolly pulse (+5.2% zoom-in -> settle) for non-final lines
  let lineDollyBoost = 0;
  for (let i = 0; i < codeEntries.length - 1; i++) {
    const dt = timeSec - codeEntries[i].line.start;
    if (dt >= -0.05 && dt <= 1.25) {
      const up = interpolate(dt, [-0.05, 0.32], [0, 1], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
        easing: Easing.out(Easing.cubic),
      });
      const settle = interpolate(dt, [0.32, 1.25], [1, 0], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
        easing: Easing.inOut(Easing.cubic),
      });
      lineDollyBoost = Math.max(lineDollyBoost, up * settle * 0.052);
    }
  }

  // Final Climax Line (190-200% zoom, focused on keyword & glowing caret, then hold)
  const climaxRamp =
    lastIdx >= 0
      ? interpolate(timeSec, [lastLyricStart - 0.15, lastLyricEnd], [0, 1], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
          easing: Easing.inOut(Easing.cubic),
        })
      : 0;
  const targetClimaxZoom = 1.96;
  const preClimaxScale = continuousPushIn + lineDollyBoost;
  const camScale = preClimaxScale + (targetClimaxZoom - preClimaxScale) * climaxRamp;

  // Keep left edge of STAGE safely inside 1080px viewport across 130% -> 165% zoom so gutter numbers never clip!
  const safeLeftMarginShiftX = Math.max(0, 50 - (540 - (540 - STAGE_LEFT) * preClimaxScale)) / preClimaxScale;

  // Compute climax horizontal focal shift so at 196% zoom the keyword + glowing caret sit dead-center!
  let climaxShiftX = safeLeftMarginShiftX * (1 - climaxRamp);
  if (lastLyric && climaxRamp > 0.001) {
    const lastLineScaleAtStart = interpolate(lastLyricStart / totalSec, [0, 1], [1.3, 1.65]);
    const lastFontSize = computeAutoFitFontSize(
      lastLyric.meta.code.length,
      lastLyric.meta.indent,
      lastLineScaleAtStart
    );
    const { revealedChars } = computeVocalSyncedReveal(
      lastLyric.line,
      lastLyric.meta.code,
      timeSec,
      true
    );
    const indentPx = Math.min(2, lastLyric.meta.indent) * INDENT_STEP;
    const lineStartX = STAGE_LEFT + 16 + GUTTER_W + indentPx;
    const caretWorldX = lineStartX + revealedChars * (lastFontSize * 0.605);
    // Focus gently on the final keyword + caret with breathing room on the left
    const desiredFocusX = Math.max(STAGE_LEFT + 135, caretWorldX - 115);
    climaxShiftX += (540 - desiredFocusX) * climaxRamp;
  }

  // Subtle handheld drift + tilt strictly within 1-2 degrees (never steeply tilted!)
  const handheldX = Math.sin(timeSec * 0.42) * 5 + Math.cos(timeSec * 0.23) * 2.5;
  const handheldY = Math.cos(timeSec * 0.35) * 4.5 + Math.sin(timeSec * 0.19) * 2;
  const camRotateX = 1.45 + Math.sin(timeSec * 0.24) * 0.38; // ~1.07°..1.83°
  const camRotateY = -1.55 + Math.cos(timeSec * 0.18) * 0.42; // ~-1.97°..-1.13°
  const camRotateZ = -1.15 + Math.sin(timeSec * 0.21) * 0.35; // ~-1.50°..-0.80°

  // Zoom-adaptive Depth of Field multiplier: closer zoom = narrower focus plane & deeper background blur!
  const dofZoomMul = interpolate(camScale, [1.3, 1.65, 1.98], [1.0, 1.48, 2.15], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Parallax offsets (background moves & scales slower than foreground text!)
  const scrollDeltaY = (smoothRow - 1) * ROW_STEP;
  const farParallaxY = -scrollDeltaY * 0.22 + handheldY * 0.25;
  const farParallaxX = (climaxShiftX + handheldX) * 0.22;
  const farScale = 1 + (camScale - 1) * 0.2;

  const midParallaxY = -scrollDeltaY * 0.5 + handheldY * 0.52;
  const midParallaxX = (climaxShiftX + handheldX) * 0.48;
  const midScale = 1 + (camScale - 1) * 0.48;

  // Soft sinusoidal breathing caret
  const caretBreathOpacity = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(timeSec * 3.6));

  // Blue-teal rim light slowly gliding across top corner
  const rimLightX = interpolate(songProgress, [0, 1], [14, 84], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const rimLightY = interpolate(songProgress, [0, 0.5, 1], [-5, 4, 10], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Intro soft fade-in & Outro hold -> slow fade to black
  const introOpacity = interpolate(timeSec, [0, 0.5], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.quad),
  });
  const fadeOutStart = Math.max(lastLyricEnd + 0.5, totalSec - 1.45);
  const outroBlackOpacity = interpolate(timeSec, [fadeOutStart, totalSec], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.quad),
  });

  const amberWashAlpha = 0.105 + climaxGlow * 0.095;
  const rimTealAlpha = 0.135 + climaxGlow * 0.06;

  const headerFontSize = computeAutoFitFontSize(chrome.headerCode.length, 0, 1.32);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#030409',
        fontFamily: FONT_MONO,
        overflow: 'hidden',
        opacity: introOpacity,
      }}
    >
      {/* FAR PARALLAX LAYER (0.22x): Rim light + deep atmospheric glow + distant bokeh */}
      <AbsoluteFill
        style={{
          pointerEvents: 'none',
          transformOrigin: `50% ${ACTIVE_ANCHOR_Y}px`,
          transform: `translate3d(${farParallaxX.toFixed(1)}px, ${farParallaxY.toFixed(
            1
          )}px, 0px) scale(${farScale.toFixed(4)})`,
        }}
      >
        {/* Top-corner Blue-Teal Rim Light */}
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
            )}) 44%, transparent 74%)`,
            filter: 'blur(90px)',
          }}
        />

        {/* Deep Cool Lower Atmospheric Glow (fills lower half with subtle depth) */}
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: '76%',
            width: 1120,
            height: 660,
            transform: 'translate(-50%, -50%)',
            background: `radial-gradient(ellipse at center, rgba(30, 92, 134, ${(
              0.08 +
              climaxGlow * 0.045
            ).toFixed(3)}) 0%, rgba(16, 26, 50, 0.045) 48%, transparent 78%)`,
            filter: 'blur(96px)',
          }}
        />

        {/* Far Bokeh Dust Orbs */}
        {Array.from({ length: BOKEH_FAR_COUNT }, (_, i) => {
          const seedX = random(`bkf-x-${i}`) * 1160 - 40;
          const seedY = random(`bkf-y-${i}`) * 2100 - 80;
          const speedY = 8 + random(`bkf-sy-${i}`) * 14;
          const driftAmp = 12 + random(`bkf-da-${i}`) * 20;
          const driftFreq = 0.22 + random(`bkf-df-${i}`) * 0.25;
          const size = 14 + random(`bkf-sz-${i}`) * 28;
          const blurPx = 5 + random(`bkf-bl-${i}`) * 8;
          const isWarm = i % 3 !== 0;
          const alpha = 0.04 + random(`bkf-op-${i}`) * 0.075 + climaxGlow * 0.025;

          const y = ((seedY - timeSec * speedY) % 2100 + 2100) % 2100 - 80;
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
                  ? `rgba(255, 206, 126, ${alpha.toFixed(3)})`
                  : `rgba(98, 214, 236, ${alpha.toFixed(3)})`,
                filter: `blur(${blurPx.toFixed(1)}px)`,
              }}
            />
          );
        })}
      </AbsoluteFill>

      {/* MID PARALLAX LAYER (0.50x): Warm Amber Active Glow + Mid-depth Bokeh */}
      <AbsoluteFill
        style={{
          pointerEvents: 'none',
          transformOrigin: `50% ${ACTIVE_ANCHOR_Y}px`,
          transform: `translate3d(${midParallaxX.toFixed(1)}px, ${(midParallaxY * 0.35).toFixed(
            1
          )}px, 0px) scale(${midScale.toFixed(4)})`,
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: `${ACTIVE_ANCHOR_Y}px`,
            width: 980,
            height: 500,
            transform: 'translate(-50%, -50%)',
            background: `radial-gradient(ellipse at center, rgba(255, 192, 88, ${amberWashAlpha.toFixed(
              3
            )}) 0%, rgba(255, 142, 72, ${(amberWashAlpha * 0.42).toFixed(
              3
            )}) 44%, transparent 76%)`,
            filter: 'blur(82px)',
          }}
        />

        {Array.from({ length: BOKEH_MID_COUNT }, (_, i) => {
          const seedX = random(`bkm-x-${i}`) * 1160 - 40;
          const seedY = random(`bkm-y-${i}`) * 2060 - 60;
          const speedY = 16 + random(`bkm-sy-${i}`) * 22;
          const driftAmp = 16 + random(`bkm-da-${i}`) * 26;
          const driftFreq = 0.28 + random(`bkm-df-${i}`) * 0.32;
          const size = 7 + random(`bkm-sz-${i}`) * 16;
          const blurPx = 2.5 + random(`bkm-bl-${i}`) * 5;
          const isWarm = i % 2 === 0;
          const alpha = 0.055 + random(`bkm-op-${i}`) * 0.09 + climaxGlow * 0.03;

          const y = ((seedY - timeSec * speedY) % 2060 + 2060) % 2060 - 60;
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
                  ? `rgba(255, 220, 152, ${alpha.toFixed(3)})`
                  : `rgba(140, 226, 244, ${alpha.toFixed(3)})`,
                filter: `blur(${blurPx.toFixed(1)}px)`,
              }}
            />
          );
        })}
      </AbsoluteFill>

      {/* FOREGROUND CODE STAGE (1.0x Parallax — Zoom 130% -> 165% -> 196%, Tilt 1-2°) */}
      <AbsoluteFill
        style={{
          perspective: 1600,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            transformOrigin: `540px ${ACTIVE_ANCHOR_Y}px`,
            transform: `translate3d(${(climaxShiftX + handheldX).toFixed(
              1
            )}px, ${handheldY.toFixed(1)}px, 0px) scale(${camScale.toFixed(
              4
            )}) rotateX(${camRotateX.toFixed(2)}deg) rotateY(${camRotateY.toFixed(
              2
            )}deg) rotateZ(${camRotateZ.toFixed(2)}deg)`,
          }}
        >
          {/* Dimmed & Softly Blurred Top VS Code Tab + Breadcrumb */}
          <div
            style={{
              position: 'absolute',
              top: 250,
              left: STAGE_LEFT,
              width: STAGE_WIDTH,
              zIndex: 20,
              borderBottom: '1px solid rgba(148, 163, 184, 0.12)',
              backgroundColor: 'rgba(6, 9, 17, 0.72)',
              borderRadius: '8px 8px 0 0',
              opacity: 0.4,
              filter: `blur(${(1.4 * dofZoomMul).toFixed(2)}px)`,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                paddingLeft: 12,
                height: 44,
              }}
            >
              <div
                style={{
                  height: '100%',
                  backgroundColor: '#0c101d',
                  borderTop: `2px solid ${chrome.badgeColor}`,
                  borderLeft: '1px solid rgba(148,163,184,0.14)',
                  borderRight: '1px solid rgba(148,163,184,0.14)',
                  paddingLeft: 14,
                  paddingRight: 16,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  borderRadius: '6px 6px 0 0',
                }}
              >
                <span style={{ fontSize: 14, fontWeight: 800, color: chrome.badgeColor }}>
                  {chrome.badgeText}
                </span>
                <span style={{ fontSize: 17, fontWeight: 600, color: '#e2e8f0' }}>
                  {chrome.fileName}
                </span>
              </div>
              <div
                style={{
                  height: '100%',
                  paddingLeft: 12,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  opacity: 0.45,
                }}
              >
                <span style={{ fontSize: 13, fontWeight: 700, color: '#94a3b8' }}>
                  {chrome.badgeText}
                </span>
                <span style={{ fontSize: 15, color: '#94a3b8' }}>{chrome.neighborTab}</span>
              </div>
            </div>

            <div
              style={{
                height: 28,
                backgroundColor: 'rgba(8, 11, 20, 0.8)',
                borderTop: '1px solid rgba(148,163,184,0.06)',
                paddingLeft: 16,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 14,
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

          {/* Code Lines Scroll Canvas (centered cleanly at x = 540, width = 780 unscaled) */}
          <div
            style={{
              position: 'absolute',
              left: STAGE_LEFT,
              width: STAGE_WIDTH,
              top: scrollOffsetY,
            }}
          >
            {/* Row 0: Song Comment Header */}
            {(() => {
              const dist = Math.abs(0 - smoothRow);
              const dofBlur =
                interpolate(dist, [0.15, 1.0, 2.3, 4.0], [0, 1.25, 2.8, 4.6], {
                  extrapolateLeft: 'clamp',
                  extrapolateRight: 'clamp',
                }) * dofZoomMul;
              const rowOpacity = interpolate(dist, [0.15, 1.0, 2.3, 4.0], [0.62, 0.4, 0.2, 0.08], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              });
              return (
                <div
                  style={{
                    height: ROW_STEP,
                    display: 'flex',
                    alignItems: 'center',
                    paddingLeft: 12,
                    opacity: rowOpacity,
                    filter: dofBlur > 0.12 ? `blur(${dofBlur.toFixed(2)}px)` : 'none',
                  }}
                >
                  <span style={{ width: GUTTER_W, fontSize: 18, color: '#475569' }}>01</span>
                  <span
                    style={{
                      fontSize: 21,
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

            {/* Row 1: Function Declaration */}
            {(() => {
              const dist = Math.abs(1 - smoothRow);
              const activeStrength = interpolate(dist, [0, 0.42], [1, 0], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              });
              const dofBlur =
                interpolate(dist, [0.12, 1.0, 2.2, 3.8], [0, 1.3, 2.9, 4.6], {
                  extrapolateLeft: 'clamp',
                  extrapolateRight: 'clamp',
                }) * dofZoomMul;
              const rowOpacity = interpolate(dist, [0.12, 1.0, 2.2, 3.8], [1, 0.5, 0.24, 0.1], {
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
                    paddingLeft: 12,
                    paddingRight: 12,
                    borderRadius: 8,
                    backgroundColor: `rgba(255, 198, 102, ${(activeStrength * 0.06).toFixed(3)})`,
                    borderLeft: `3px solid rgba(255, 210, 125, ${(activeStrength * 0.85).toFixed(
                      3
                    )})`,
                    opacity: rowOpacity,
                    filter: dofBlur > 0.12 ? `blur(${dofBlur.toFixed(2)}px)` : 'none',
                  }}
                >
                  <span
                    style={{
                      width: GUTTER_W,
                      flexShrink: 0,
                      fontSize: 18,
                      color: activeStrength > 0.5 ? '#e2e8f0' : '#475569',
                    }}
                  >
                    02
                  </span>
                  <div
                    style={{
                      flex: 1,
                      fontSize: headerFontSize,
                      lineHeight: 1.24,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {renderSlicedTokens(headerTokens, headerRevealed, activeStrength, false)}
                    {isHeaderCursor && (
                      <span
                        style={{
                          display: 'inline-block',
                          width: 3.5,
                          height: '1.12em',
                          backgroundColor: '#fff7e0',
                          marginLeft: 2,
                          verticalAlign: '-0.15em',
                          boxShadow:
                            '0 0 14px 3px rgba(255,204,112,0.9), 0 0 32px 7px rgba(255,168,76,0.42)',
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
              const isFinalLine = idx === lastIdx;

              if (isFuture) {
                return <div key={line.id} style={{ height: ROW_STEP }} />;
              }

              const isClimaxLine =
                isFinalLine ||
                Boolean(meta.errorHint) ||
                idx >= Math.floor(codeEntries.length * 0.5);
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

              // Fit each line precisely to ~86-90% of 1080px at its active camera zoom (ZERO edge clipping!)
              const expectedLineScale = interpolate(
                Math.min(1, line.start / totalSec),
                [0, 1],
                [1.3, 1.65]
              );
              const fontSize = computeAutoFitFontSize(
                fullCode.length,
                meta.indent,
                expectedLineScale
              );
              const indentPx = Math.min(2, meta.indent) * INDENT_STEP;

              // Zoom-adaptive continuous Depth of Field blur (100% sharp on active line, progressively deeper on older rows)
              const dist = Math.abs(rowIndex - smoothRow);
              const activeStrength = isActive
                ? 1
                : interpolate(dist, [0.08, 0.8], [0.85, 0], {
                    extrapolateLeft: 'clamp',
                    extrapolateRight: 'clamp',
                  });
              const baseDof = interpolate(dist, [0.12, 0.9, 2.0, 3.6], [0, 1.25, 2.7, 4.4], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              });
              const dofBlur = isActive ? 0 : baseDof * dofZoomMul;
              const rowOpacity = isActive
                ? 1
                : interpolate(dist, [0.12, 0.9, 2.0, 3.6], [0.95, 0.48, 0.24, 0.09], {
                    extrapolateLeft: 'clamp',
                    extrapolateRight: 'clamp',
                  });

              const showErrorLens =
                Boolean(meta.errorHint) && (!isActive || progress >= 0.78);
              const showAutocomplete =
                isActive &&
                !isFinalLine &&
                Array.isArray(meta.autocomplete) &&
                meta.autocomplete.length >= 2 &&
                progress > 0.25 &&
                progress < 0.92;

              const warmBgAlpha = activeStrength * (0.068 + climaxGlow * 0.045);
              const warmBorderAlpha = activeStrength * (0.78 + climaxGlow * 0.2);

              return (
                <div
                  key={line.id}
                  style={{
                    height: ROW_STEP,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    position: 'relative',
                    paddingLeft: 12,
                    paddingRight: 12,
                    borderRadius: 8,
                    backgroundColor: `rgba(255, 194, 96, ${warmBgAlpha.toFixed(3)})`,
                    borderLeft: `3px solid rgba(255, 212, 128, ${warmBorderAlpha.toFixed(3)})`,
                    boxShadow:
                      activeStrength > 0.5
                        ? `0 0 ${Math.round(36 + climaxGlow * 26)}px rgba(255, 186, 86, ${(
                            0.09 +
                            climaxGlow * 0.08
                          ).toFixed(3)})`
                        : 'none',
                    opacity: rowOpacity,
                    filter: dofBlur > 0.12 ? `blur(${dofBlur.toFixed(2)}px)` : 'none',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center' }}>
                    <span
                      style={{
                        width: GUTTER_W,
                        flexShrink: 0,
                        fontSize: 18,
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
                          lineHeight: 1.24,
                          whiteSpace: 'nowrap',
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
                              width: 3.5,
                              height: '1.14em',
                              backgroundColor: '#fff9e6',
                              marginLeft: 2,
                              verticalAlign: '-0.15em',
                              boxShadow: `0 0 ${Math.round(
                                14 + climaxGlow * 10
                              )}px 3px rgba(255, 210, 118, ${(0.88 + climaxGlow * 0.12).toFixed(
                                2
                              )}), 0 0 ${Math.round(
                                34 + climaxGlow * 22
                              )}px 7px rgba(255, 162, 74, ${(0.4 + climaxGlow * 0.22).toFixed(2)})`,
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
                            top: '98%',
                            fontSize,
                            lineHeight: 1.16,
                            whiteSpace: 'nowrap',
                            transform: 'scaleY(-0.72)',
                            transformOrigin: 'top left',
                            opacity: 0.2 + climaxGlow * 0.06,
                            filter: 'blur(1.5px)',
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
                            position: 'absolute',
                            left: indentPx,
                            top: '108%',
                            fontSize: 15,
                            color: '#f87171',
                            opacity: activeStrength > 0.5 ? 0.86 : 0.32,
                            fontStyle: 'italic',
                            textShadow:
                              activeStrength > 0.5
                                ? '0 0 12px rgba(239,68,68,0.42)'
                                : 'none',
                            whiteSpace: 'nowrap',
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
                            left: indentPx + 64,
                            top: showErrorLens ? '168%' : '132%',
                            width: 240,
                            backgroundColor: 'rgba(11, 15, 26, 0.94)',
                            border: '1px solid rgba(148, 163, 184, 0.22)',
                            borderRadius: 6,
                            boxShadow: '0 16px 40px rgba(0,0,0,0.8)',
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
                                  padding: '6px 12px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  backgroundColor: selected
                                    ? 'rgba(37, 99, 235, 0.85)'
                                    : 'transparent',
                                  color: selected ? '#ffffff' : '#94a3b8',
                                  fontSize: 16,
                                  fontWeight: selected ? 600 : 400,
                                }}
                              >
                                <span>{`"${opt}"`}</span>
                                <span style={{ fontSize: 12, opacity: selected ? 0.85 : 0.45 }}>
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

            {/* Structural Dimmed Closing & Export Lines below active code (keeps lower half visually balanced!) */}
            {(() => {
              const closeRow = Math.max(activeIdx + 4, 4);
              const closeDist = Math.abs(closeRow - smoothRow);
              const closeBlur = Math.min(4.2, Math.max(0.8, closeDist * 0.95)) * dofZoomMul;
              return (
                <>
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      top: closeRow * ROW_STEP,
                      height: ROW_STEP,
                      display: 'flex',
                      alignItems: 'center',
                      paddingLeft: 12,
                      opacity: timeSec >= lastLyricEnd ? 0.48 : 0.24,
                      filter: `blur(${closeBlur.toFixed(2)}px)`,
                    }}
                  >
                    <span style={{ width: GUTTER_W, fontSize: 18, color: '#334155' }}>
                      {String(codeEntries.length + 3).padStart(2, '0')}
                    </span>
                    <span style={{ fontSize: 26, color: '#c77dff' }}>{chrome.closingCode}</span>
                  </div>
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      top: (closeRow + 1) * ROW_STEP,
                      height: ROW_STEP,
                      display: 'flex',
                      alignItems: 'center',
                      paddingLeft: 12,
                      opacity: timeSec >= lastLyricEnd ? 0.32 : 0.16,
                      filter: `blur(${(closeBlur + 0.9).toFixed(2)}px)`,
                    }}
                  >
                    <span style={{ width: GUTTER_W, fontSize: 18, color: '#334155' }}>
                      {String(codeEntries.length + 4).padStart(2, '0')}
                    </span>
                    <span style={{ fontSize: 21, color: '#64748b' }}>{chrome.exportFooter}</span>
                  </div>
                </>
              );
            })()}
          </div>

          {/* Dimmed & Softly Blurred Bottom VS Code Status Bar */}
          <div
            style={{
              position: 'absolute',
              left: STAGE_LEFT,
              width: STAGE_WIDTH,
              bottom: 310,
              height: 32,
              borderTop: '1px solid rgba(148, 163, 184, 0.1)',
              backgroundColor: 'rgba(6, 9, 17, 0.6)',
              paddingLeft: 14,
              paddingRight: 14,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: 14,
              color: '#64748b',
              opacity: 0.3,
              filter: `blur(${(1.5 * dofZoomMul).toFixed(2)}px)`,
            }}
          >
            <span>{`main*  ${chrome.fileName}`}</span>
            <span>{`Ln ${Math.max(2, activeIdx + 3)}  UTF-8  ${chrome.langDisplay}`}</span>
          </div>
        </div>
      </AbsoluteFill>

      {/* Soft Optical Vignette */}
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(ellipse 84% 72% at 50% 42%, rgba(3,4,9,0) 40%, rgba(3,4,9,0.58) 76%, rgba(2,3,7,0.95) 100%)',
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
            'inset 14px 0 42px rgba(34, 211, 238, 0.055), inset -14px 0 42px rgba(244, 63, 94, 0.055), inset 0 12px 36px rgba(56, 189, 248, 0.04), inset 0 -12px 36px rgba(251, 146, 60, 0.04)',
        }}
      />

      {/* Fine Film Grain */}
      <FilmGrain energy={0.14} dark grainOpacity={0.032} />

      {/* Slow Outro Hold -> Fade to Black */}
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
