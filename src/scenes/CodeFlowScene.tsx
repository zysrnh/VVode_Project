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
import {
  computeShortcutOverlayStrength,
  getShortcutSurfaceKind,
  ShortcutSurface3D,
  type ShortcutSurfaceKind,
} from '../components/ShortcutSurface3D';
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
  /^(hidup|mati|tanpamu|untukmu|segila|sebodoh|mengerti|kusadari|cinta|pergi|hilang|sendiri|sakiti|poison|doubt|toxins|bloodstream|medication|love|cure|never|enough|heart|anymore|broken|hurt|pain|alone|cry|bleed)$/i;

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
const BOKEH_FORE_COUNT = 7;

interface CameraShot {
  rotY: number;
  rotX: number;
  rotZ: number;
  scaleDelta: number;
  anchorX: number;
  perspX: number;
  perspY: number;
}

const HEADER_CAMERA_SHOT: CameraShot = {
  rotY: -10,
  rotX: 8,
  rotZ: -1.8,
  scaleDelta: 0,
  anchorX: 540,
  perspX: 50,
  perspY: 50,
};

// Dynamic Multi-Angle 3D Camera Shot List: swings smoothly across Left, Right, Top-Down, Low-Angle Hero & Dutch Macro
const LINE_CAMERA_SHOTS: CameraShot[] = [
  // 0: Reverse Right-3/4 Crossover
  { rotY: 20, rotX: 9, rotZ: 4.0, scaleDelta: 0.03, anchorX: 595, perspX: 44, perspY: 50 },
  // 1: High Top-Down Desk Angle (angled down from upper-left)
  { rotY: -13, rotX: 21, rotZ: -4.2, scaleDelta: -0.02, anchorX: 675, perspX: 55, perspY: 44 },
  // 2: Low-Angle Upward Hero (looking up from lower-right!)
  { rotY: 16, rotX: -12, rotZ: 3.0, scaleDelta: 0.05, anchorX: 615, perspX: 46, perspY: 58 },
  // 3: Tight Left-Side Macro Dutch (intense emotional close-up!)
  { rotY: -24, rotX: 7, rotZ: -5.6, scaleDelta: 0.1, anchorX: 695, perspX: 58, perspY: 52 },
  // 4: Wide Sweeping Right-Side Orbit (brief breath back + bold right angle)
  { rotY: 22, rotX: 14, rotZ: 4.4, scaleDelta: -0.05, anchorX: 585, perspX: 42, perspY: 48 },
  // 5: Low Left-Upward Tension (dramatic upward hero from left!)
  { rotY: -17, rotX: -13, rotZ: -4.0, scaleDelta: 0.06, anchorX: 670, perspX: 56, perspY: 59 },
  // 6: High Right-Down Diagonal (sweeping down from upper-right)
  { rotY: 18, rotX: 18, rotZ: 3.5, scaleDelta: 0.02, anchorX: 605, perspX: 45, perspY: 45 },
  // 7: Deep Left-Side Close Orbit
  { rotY: -21, rotX: 10, rotZ: -4.8, scaleDelta: 0.07, anchorX: 685, perspX: 57, perspY: 51 },
];

function slugCamel(title: string): string {
  const words = title
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'untitledSong';
  return words
    .slice(0, 6)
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
    .slice(0, 6)
    .map((w) => w.toLowerCase())
    .join('_');
}

interface ScenePalette {
  bg: string;
  vignetteRgb: string;
  vignetteOuterRgb: string;
  rimPrimaryRgb: string;
  rimSecondaryRgb: string;
  shaftPrimaryRgb: string;
  shaftMidRgb: string;
  shaftClimaxRgb: string;
  lowerDepthRgb: string;
  activeGlowRgb: string;
  activeGlowSecRgb: string;
  emotionalBloomRgb: string;
  emotionalBloomSecRgb: string;
  bandBgRgb: string;
  bandTopEdgeRgb: string;
  bandBotEdgeRgb: string;
  bandLeftAccentRgb: string;
  bandShadowRgb: string;
  stringColor: string;
  stringGlowRgb: string;
  stringInnerGlowRgb: string;
  emotionalWordColor: string;
  emotionalWordGlowRgb: string;
  emotionalWordInnerRgb: string;
  climaxCommentColor: string;
  climaxWordColor: string;
  climaxGlowRgb: string;
  climaxGlowSecRgb: string;
  caretColor: string;
  caretFinalColor: string;
  caretGlowRgb: string;
  caretOuterGlowRgb: string;
  flareWideNormal: string;
  flareCoreNormal: string;
  flareWideClimax: string;
  flareCoreClimax: string;
  bokehWarmRgb: string;
  bokehCoolRgb: string;
  bokehAccentRgb: string;
  edgeAberrationLeftRgb: string;
  edgeAberrationRightRgb: string;
}

const PALETTE_AMBER_MIDNIGHT: ScenePalette = {
  bg: '#05060a',
  vignetteRgb: '5, 6, 10',
  vignetteOuterRgb: '1, 2, 5',
  rimPrimaryRgb: '32, 186, 218',
  rimSecondaryRgb: '18, 102, 168',
  shaftPrimaryRgb: '86, 198, 232',
  shaftMidRgb: '255, 192, 108',
  shaftClimaxRgb: '244, 114, 182',
  lowerDepthRgb: '24, 68, 112',
  activeGlowRgb: '255, 194, 88',
  activeGlowSecRgb: '255, 138, 72',
  emotionalBloomRgb: '212, 48, 104',
  emotionalBloomSecRgb: '143, 11, 19',
  bandBgRgb: '16, 36, 68',
  bandTopEdgeRgb: '96, 178, 255',
  bandBotEdgeRgb: '255, 202, 112',
  bandLeftAccentRgb: '255, 212, 128',
  bandShadowRgb: '255, 190, 90',
  stringColor: '#ffe49e',
  stringGlowRgb: '255, 198, 92',
  stringInnerGlowRgb: '255, 232, 168',
  emotionalWordColor: '#fff5d1',
  emotionalWordGlowRgb: '255, 196, 86',
  emotionalWordInnerRgb: '255, 244, 200',
  climaxCommentColor: '#f472b6',
  climaxWordColor: '#ffc6e5',
  climaxGlowRgb: '244, 114, 182',
  climaxGlowSecRgb: '255, 200, 130',
  caretColor: '#fff9e6',
  caretFinalColor: '#ffe4f2',
  caretGlowRgb: '255, 212, 118',
  caretOuterGlowRgb: '255, 162, 74',
  flareWideNormal:
    'linear-gradient(90deg, transparent 0%, rgba(255,186,88,0.14) 30%, rgba(255,232,164,0.42) 64%, rgba(96,192,255,0.14) 88%, transparent 100%)',
  flareCoreNormal:
    'linear-gradient(90deg, transparent 0%, rgba(255,196,92,0.3) 38%, rgba(255,248,220,0.8) 64%, rgba(255,196,92,0.22) 84%, transparent 100%)',
  flareWideClimax:
    'linear-gradient(90deg, transparent 0%, rgba(244,114,182,0.16) 30%, rgba(255,214,236,0.44) 64%, rgba(244,114,182,0.14) 88%, transparent 100%)',
  flareCoreClimax:
    'linear-gradient(90deg, transparent 0%, rgba(244,114,182,0.35) 38%, rgba(255,240,248,0.85) 64%, rgba(244,114,182,0.28) 84%, transparent 100%)',
  bokehWarmRgb: '255, 208, 128',
  bokehCoolRgb: '96, 208, 236',
  bokehAccentRgb: '236, 72, 153',
  edgeAberrationLeftRgb: '34, 211, 238',
  edgeAberrationRightRgb: '244, 63, 94',
};

// Olivia Rodrigo / GUTS / Dark Pop-Rock ("The Cure", poison, toxins, bloodstream):
// Obsidian violet darkroom + electric lavender glow + toxic deep crimson heartbreak accents
const PALETTE_VIOLET_TOXIC: ScenePalette = {
  bg: '#07040d',
  vignetteRgb: '7, 4, 13',
  vignetteOuterRgb: '3, 1, 7',
  rimPrimaryRgb: '168, 85, 247',
  rimSecondaryRgb: '126, 34, 206',
  shaftPrimaryRgb: '192, 132, 252',
  shaftMidRgb: '244, 63, 94',
  shaftClimaxRgb: '225, 29, 72',
  lowerDepthRgb: '88, 28, 135',
  activeGlowRgb: '192, 132, 252',
  activeGlowSecRgb: '147, 51, 234',
  emotionalBloomRgb: '225, 29, 72',
  emotionalBloomSecRgb: '136, 19, 55',
  bandBgRgb: '44, 16, 70',
  bandTopEdgeRgb: '192, 132, 252',
  bandBotEdgeRgb: '244, 63, 94',
  bandLeftAccentRgb: '232, 121, 249',
  bandShadowRgb: '192, 132, 252',
  stringColor: '#f3e8ff',
  stringGlowRgb: '192, 132, 252',
  stringInnerGlowRgb: '245, 208, 254',
  emotionalWordColor: '#ffe4ec',
  emotionalWordGlowRgb: '244, 63, 94',
  emotionalWordInnerRgb: '255, 228, 236',
  climaxCommentColor: '#fb7185',
  climaxWordColor: '#ffe4e6',
  climaxGlowRgb: '225, 29, 72',
  climaxGlowSecRgb: '192, 132, 252',
  caretColor: '#fae8ff',
  caretFinalColor: '#ffe4e6',
  caretGlowRgb: '217, 70, 239',
  caretOuterGlowRgb: '225, 29, 72',
  flareWideNormal:
    'linear-gradient(90deg, transparent 0%, rgba(168,85,247,0.16) 30%, rgba(243,232,255,0.44) 64%, rgba(244,63,94,0.18) 88%, transparent 100%)',
  flareCoreNormal:
    'linear-gradient(90deg, transparent 0%, rgba(192,132,252,0.34) 38%, rgba(255,245,255,0.84) 64%, rgba(244,63,94,0.28) 84%, transparent 100%)',
  flareWideClimax:
    'linear-gradient(90deg, transparent 0%, rgba(225,29,72,0.22) 30%, rgba(255,220,232,0.48) 64%, rgba(168,85,247,0.18) 88%, transparent 100%)',
  flareCoreClimax:
    'linear-gradient(90deg, transparent 0%, rgba(244,63,94,0.42) 38%, rgba(255,240,245,0.9) 64%, rgba(192,132,252,0.32) 84%, transparent 100%)',
  bokehWarmRgb: '216, 180, 254',
  bokehCoolRgb: '168, 85, 247',
  bokehAccentRgb: '244, 63, 94',
  edgeAberrationLeftRgb: '168, 85, 247',
  edgeAberrationRightRgb: '244, 63, 94',
};

function detectEnglishSong(title: string, artist: string, lyrics: LyricLine[]): boolean {
  const sample = `${title} ${artist} ${lyrics.map((l) => l.text).join(' ')}`.toLowerCase();
  const enHits = (
    sample.match(
      /\b(the|my|is|of|in|and|you|your|it|that|never|enough|heart|love|not|for|me|because|but|feels|head|cure|poison)\b/g
    ) ?? []
  ).length;
  const idHits = (
    sample.match(
      /\b(aku|kamu|tak|pernah|yang|ini|untukmu|tanpamu|cinta|hidup|mati|dan|di|ku|mengerti|kusadari)\b/g
    ) ?? []
  ).length;
  return enHits > idHits;
}

function resolveScenePalette(title: string, artist: string, lyrics: LyricLine[]): ScenePalette {
  const sample = `${title} ${artist} ${lyrics.map((l) => l.text).join(' ')}`.toLowerCase();
  if (
    /(olivia rodrigo|the cure|poison|toxins|bloodstream|vampire|grudge|sour|guts|antidote|medication)/i.test(
      sample
    )
  ) {
    return PALETTE_VIOLET_TOXIC;
  }
  return PALETTE_AMBER_MIDNIGHT;
}

function getLangChrome(
  codeLang: CodeLanguage,
  title: string,
  artist: string,
  isEnglish: boolean
): {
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
  const param = isEnglish ? 'you' : 'kamu';

  if (codeLang === 'php') {
    return {
      fileName: `${camel}.php`,
      neighborTab: 'SongController.php',
      badgeText: 'PHP',
      badgeColor: '#8892bf',
      langDisplay: 'PHP',
      commentLine: `// ${artist} — ${title}`,
      headerCode: `function ${camel}($${param}) {`,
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
      headerCode: `async def ${snake}(${param}):`,
      closingCode: isEnglish ? '# end' : '# selesai',
      exportFooter: `await ${snake}(${param})`,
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
      headerCode: `async function ${camel}(${param}) {`,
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
    headerCode: `async function ${camel}(${param}) {`,
    closingCode: '}',
    exportFooter: `export default ${camel};`,
    fnLabel: `fn ${camel}`,
  };
}

function tokenizeCode(code: string, glowLevel: number, palette: ScenePalette): SyntaxToken[] {
  const trimmed = code.trimStart();
  const bloomMul = 1 + glowLevel * 0.45;
  if (trimmed.startsWith('//') || trimmed.startsWith('#')) {
    return [
      {
        text: code,
        color: palette.climaxCommentColor,
        glow: `0 0 ${Math.round(24 * bloomMul)}px rgba(${palette.climaxGlowRgb}, ${(
          0.54 +
          glowLevel * 0.3
        ).toFixed(2)}), 0 0 ${Math.round(10 * bloomMul)}px rgba(${palette.climaxGlowSecRgb}, ${(
          0.26 * glowLevel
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
      // Active lyric string styled by song-matched palette
      tokens.push({
        text: piece,
        color: palette.stringColor,
        glow: `0 0 ${Math.round(26 * bloomMul)}px rgba(${palette.stringGlowRgb}, ${(
          0.54 +
          glowLevel * 0.3
        ).toFixed(2)}), 0 0 ${Math.round(9 * bloomMul)}px rgba(${palette.stringInnerGlowRgb}, ${(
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

function renderEmotionalText(
  text: string,
  baseColor: string,
  baseGlow: string | undefined,
  activeStrength: number,
  dramaLevel: number,
  isFinalClimax: boolean,
  palette: ScenePalette,
  selectionStrength = 0
): React.ReactNode {
  if (activeStrength <= 0.35) return text;
  const parts = text.split(/([A-Za-z]+)/g);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (EMOTIONAL_WORD_RE.test(part)) {
      const accentColor = isFinalClimax ? palette.climaxWordColor : palette.emotionalWordColor;
      const accentGlow = isFinalClimax
        ? `0 0 ${Math.round(34 + dramaLevel * 22)}px rgba(${palette.climaxGlowRgb}, 0.94), 0 0 ${Math.round(
            14 + dramaLevel * 8
          )}px rgba(${palette.emotionalWordInnerRgb}, 0.7)`
        : `0 0 ${Math.round(32 + dramaLevel * 22)}px rgba(${palette.emotionalWordGlowRgb}, 0.9), 0 0 ${Math.round(
            12 + dramaLevel * 8
          )}px rgba(${palette.emotionalWordInnerRgb}, 0.64)`;
      const glowRgb = isFinalClimax ? palette.climaxGlowRgb : palette.emotionalWordGlowRgb;
      const underlineAlpha = Math.min(1, selectionStrength * 0.92);
      const underlineScaleX = Math.min(1, selectionStrength * 1.15);
      return (
        <span
          key={idx}
          style={{
            position: 'relative',
            display: 'inline-block',
            color: accentColor,
            fontWeight: 700,
            textShadow: accentGlow,
          }}
        >
          {part}
          {underlineAlpha > 0.02 && (
            <span
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: -3,
                height: 3,
                borderRadius: 99,
                transformOrigin: 'left center',
                transform: `scaleX(${underlineScaleX.toFixed(3)})`,
                opacity: underlineAlpha,
                background: `linear-gradient(90deg, rgba(${glowRgb}, 0.25) 0%, rgba(${glowRgb}, 0.98) 50%, rgba(${palette.emotionalWordInnerRgb}, 0.95) 100%)`,
                boxShadow: `0 0 14px 2px rgba(${glowRgb}, 0.85)`,
                pointerEvents: 'none',
              }}
            />
          )}
        </span>
      );
    }
    return (
      <span
        key={idx}
        style={{
          color: baseColor,
          textShadow: baseGlow ?? 'none',
        }}
      >
        {part}
      </span>
    );
  });
}

function renderSlicedTokens(
  tokens: SyntaxToken[],
  maxChars: number,
  activeStrength: number,
  palette: ScenePalette,
  dramaLevel = 0,
  isFinalClimax = false,
  selectionStrength = 0
): React.ReactNode[] {
  let remaining = maxChars;
  const out: React.ReactNode[] = [];
  // During high drama, slightly dim surrounding non-lyric syntax so the lyric string commands spotlight
  const syntaxDim = activeStrength > 0.35 ? 1 - dramaLevel * 0.3 : 1;

  for (let i = 0; i < tokens.length; i++) {
    if (remaining <= 0) break;
    const tok = tokens[i];
    const slice = tok.text.slice(0, remaining);
    remaining -= slice.length;

    const isLyricHighlight = Boolean(tok.isString || tok.italic);

    out.push(
      <span
        key={i}
        style={{
          color: tok.color,
          fontStyle: tok.italic ? 'italic' : 'normal',
          fontWeight: tok.isString ? 600 : tok.isKeyword ? 600 : 500,
          opacity: isLyricHighlight ? 1 : syntaxDim,
          textShadow: activeStrength > 0.35 && tok.glow ? tok.glow : 'none',
        }}
      >
        {isLyricHighlight
          ? renderEmotionalText(
              slice,
              tok.color,
              tok.glow,
              activeStrength,
              dramaLevel,
              isFinalClimax,
              palette,
              selectionStrength
            )
          : slice}
      </span>
    );
  }
  return out;
}

function getLineCodeText(
  line: LyricLine,
  codeLang: CodeLanguage,
  isEnglish: boolean
): {
  code: string;
  indent: number;
  errorHint?: string;
  autocomplete?: string[];
} {
  if (line.codeLine?.code) {
    return line.codeLine;
  }
  const safe = line.text.replace(/"/g, "'");
  const varName = isEnglish ? 'feeling' : 'rasa';
  if (line.isVocalise) {
    return { code: codeLang === 'py' ? `# ${safe}` : `// ${safe}`, indent: 1 };
  }
  if (codeLang === 'php') {
    return { code: `$${varName} = "${safe}";`, indent: 1 };
  }
  if (codeLang === 'py') {
    return { code: `${varName} = "${safe}"`, indent: 1 };
  }
  if (codeLang === 'tsx') {
    return { code: isEnglish ? `<Lyric text="${safe}" />` : `<Lirik text="${safe}" />`, indent: 1 };
  }
  return { code: `const ${varName} = "${safe}";`, indent: 1 };
}

const PREFIX_LEAD_SEC = 0.18;

function getLineAppearSec(line: LyricLine, fullCode: string): number {
  const openQuote = fullCode.indexOf('"');
  const closeQuote = fullCode.lastIndexOf('"');
  const hasQuotedLyric =
    openQuote >= 0 && closeQuote > openQuote + 1 && line.words && line.words.length > 0;
  return hasQuotedLyric ? Math.max(0, line.start - PREFIX_LEAD_SEC) : line.start;
}

/**
 * Calm, natural per-character typing cadence synced to vocal timestamps:
 * - Balanced near-linear / gentle ease-in-out curve (no frantic burst at the start of words).
 * - Code prefix types calmly during the 0.36s lead-in glide so the opening quote is ready
 *   right when the vocal begins at `line.start`.
 * - Sustained tail uses available breath room (+0.42s..+0.52s) so long final syllables linger naturally.
 */
function mapNaturalCharProgress(u: number, seed: number, emotional: boolean): number {
  const clamped = Math.max(0, Math.min(1, u));
  const baseCurve = emotional
    ? Easing.bezier(0.45, 0.14, 0.55, 0.86)(clamped)
    : Easing.bezier(0.36, 0.26, 0.64, 0.74)(clamped);
  const ripple = Math.sin(clamped * Math.PI * 3 + seed) * 0.014 * Math.sin(clamped * Math.PI);
  return Math.max(0, Math.min(1, baseCurve + ripple));
}

function computeVocalSyncedReveal(
  line: LyricLine,
  fullCode: string,
  timeSec: number,
  isClimaxLine: boolean,
  nextLineStart: number | null
): { revealedChars: number; smoothCharPos: number; progress: number; isTypingNow: boolean } {
  const start = line.start;
  const rawEnd = Math.max(start + 0.5, line.end);
  const extraTail = isClimaxLine ? 0.52 : 0.42;
  const maxSafeEnd =
    nextLineStart !== null ? Math.max(rawEnd, nextLineStart - PREFIX_LEAD_SEC - 0.12) : rawEnd + extraTail;
  const end = Math.min(maxSafeEnd, rawEnd + extraTail);

  const openQuote = fullCode.indexOf('"');
  const closeQuote = fullCode.lastIndexOf('"');
  const hasQuotedLyric =
    openQuote >= 0 && closeQuote > openQuote + 1 && line.words && line.words.length > 0;

  const appearSec = hasQuotedLyric ? Math.max(0, start - PREFIX_LEAD_SEC) : start;

  if (timeSec < appearSec) {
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

  const lineDur = Math.max(0.35, end - start);
  const seed = (line.start * 7.3) % 6.28;

  if (hasQuotedLyric) {
    const prefixEndChar = openQuote + 1;
    const suffixStartChar = closeQuote;
    const innerText = fullCode.slice(prefixEndChar, suffixStartChar);

    // Code prefix (e.g. `const mengerti = "`) glides in calmly BEFORE the vocal starts
    if (timeSec < start) {
      const leadDur = Math.max(0.08, start - appearSec);
      const p = Easing.inOut(Easing.cubic)((timeSec - appearSec) / leadDur);
      const pos = Math.max(1, p * prefixEndChar);
      return {
        revealedChars: Math.max(1, Math.round(pos)),
        smoothCharPos: pos,
        progress: pos / fullCode.length,
        isTypingNow: true,
      };
    }

    const suffixDur = Math.min(0.18, lineDur * 0.08);
    const innerStartSec = start;
    const innerEndSec = Math.max(innerStartSec + 0.25, end - suffixDur);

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
    const wLastEnd = Math.max(wFirstStart + 0.2, words[words.length - 1].end);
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
      revealedChars: Math.max(prefixEndChar, Math.ceil(smoothPos)),
      smoothCharPos: Math.max(prefixEndChar, smoothPos),
      progress: smoothPos / fullCode.length,
      isTypingNow: true,
    };
  }

  // Non-quoted comment lines (e.g. "// Aku mati tanpamu"): slow, heavy, deliberate cadence
  const elapsed = timeSec - start;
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
  return /\b(mati|tanpamu|hidup|segila|sebodoh|poison|doubt|toxins|bloodstream|medication|love|cure|never|enough|heart|anymore)\b/i.test(
    text
  );
}

export const CodeFlowScene: React.FC = () => {
  const song = useSong();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const timeSec = frame / fps;
  const totalSec = Math.max(4, song.durationSec);
  const songProgress = Math.min(1, Math.max(0, timeSec / totalSec));

  const lyrics = song.lyrics;
  const isEnglish = detectEnglishSong(song.title, song.artist, lyrics);
  const palette = resolveScenePalette(song.title, song.artist, lyrics);
  const chrome = getLangChrome(song.codeLang, song.title, song.artist, isEnglish);
  const codeEntries = lyrics.map((line) => ({
    line,
    meta: getLineCodeText(line, song.codeLang, isEnglish),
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

  // Smooth low-pass audio energy (9-tap window ±0.4s -> zero jitter, pure organic music swell)
  let energySum = 0;
  const tapStep = Math.max(1, Math.round(fps * 0.1));
  for (let k = -4; k <= 4; k++) {
    energySum += song.energy(frame + k * tapStep);
  }
  const smoothMusicEnergy = Math.max(0, Math.min(1, energySum / 9));

  // Smooth emotional tension envelope across emotional lines + climax
  let emotionalSurge = 0;
  for (let i = 0; i < codeEntries.length; i++) {
    const { line, meta } = codeEntries[i];
    if (i === lastIdx || isEmotionalLine(line.text, meta.errorHint)) {
      const surge = interpolate(
        timeSec,
        [line.start - 0.3, line.start + 0.45, line.end + 0.25, line.end + 0.95],
        [0, 1, 1, 0],
        { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
      );
      emotionalSurge = Math.max(emotionalSurge, surge);
    }
  }

  // Smooth emotional glow & cinema drama envelope
  const baseClimaxGlow = interpolate(
    songProgress,
    [0, 0.3, 0.55, 0.85, 1.0],
    [0.08, 0.34, 0.88, 1.0, 0.55],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );
  const dramaLevel =
    Math.min(
      1,
      baseClimaxGlow * 0.62 + emotionalSurge * 0.34 + smoothMusicEnergy * 0.24
    ) * outroGlowFade;
  const glowLevel = Math.min(1.15, (baseClimaxGlow * 0.78 + smoothMusicEnergy * 0.32) * outroGlowFade);

  // Header finishes calmly right as the brand+album intro dissolves, leaving a clean breath before line 0
  const headerStartSec = Math.max(0.15, brandIntroDur - 1.1);
  const headerEndSec = Math.max(
    headerStartSec + 0.75,
    Math.min(brandIntroDur + 0.3, firstLyricStart - 0.45)
  );
  const headerProgress = interpolate(timeSec, [headerStartSec, headerEndSec], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.cubic),
  });
  const headerSmoothPos = headerProgress * chrome.headerCode.length;
  const headerRevealed = Math.floor(headerSmoothPos);

  // Currently active lyric index (switches smoothly as the line's prefix lead-in starts)
  let activeIdx = -1;
  for (let i = 0; i < codeEntries.length; i++) {
    const appearSec = getLineAppearSec(codeEntries[i].line, codeEntries[i].meta.code);
    if (timeSec >= appearSec) {
      activeIdx = i;
    }
  }

  // =========================================================================
  // MULTI-ANGLE 3D CINEMA CAMERA CHOREOGRAPHY:
  // - Swings dynamically between Left-3/4, Right-3/4, High Top-Down, Low-Angle Upward,
  //   Tight Dutch Macro, and Climax Hero Orbit on every line transition!
  // - Smooth 0.76s 3D whip-glide + micro rack-focus pull between camera angles
  // - Adaptive anchorX & perspectiveOrigin so left/right flips always stay cleanly framed!
  // =========================================================================
  const headerStartX = EDITOR_PAD_LEFT + GUTTER_W;
  const headerMaxChars = Math.max(chrome.headerCode.length, chrome.commentLine.length);
  const headerWidthPx = headerMaxChars * CHAR_W;
  const headerCenterFocusX = headerStartX + headerWidthPx * 0.515;
  const headerMinFocusX = headerCenterFocusX;
  // Auto-fit header scale so even long full titles (e.g. async function hidupUntukmuMatiTanpamu(kamu) {)
  // are 100% readable edge-to-edge before the camera smoothly dollies in for Line 1!
  const headerTargetScale = Math.min(1.14, Math.max(0.54, 800 / Math.max(520, headerWidthPx)));
  const headerScaleDelta = headerTargetScale - 1.32;

  let focusX = headerCenterFocusX;
  let focusY = EDITOR_TOP_OFFSET + 1 * ROW_STEP + ROW_STEP / 2;
  let rackFocusBlur = 0;

  let shotRotY = HEADER_CAMERA_SHOT.rotY;
  let shotRotX = HEADER_CAMERA_SHOT.rotX;
  let shotRotZ = HEADER_CAMERA_SHOT.rotZ;
  let shotScaleDelta = headerScaleDelta;
  let liveAnchorX = HEADER_CAMERA_SHOT.anchorX;
  let livePerspX = HEADER_CAMERA_SHOT.perspX;
  let livePerspY = HEADER_CAMERA_SHOT.perspY;

  for (let i = 0; i < codeEntries.length; i++) {
    const { line, meta } = codeEntries[i];
    const transitionStart = Math.max(0, line.start - 0.42);
    const transitionEnd = transitionStart + 1.18;
    if (timeSec < transitionStart) break;

    const glide = interpolate(timeSec, [transitionStart, transitionEnd], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.bezier(0.37, 0, 0.22, 1),
    });

    // Subtle cinema lens rack-focus pull mid-angle swing (soft 1.25px peak, zero harsh flash)
    if (glide > 0.01 && glide < 0.99) {
      rackFocusBlur = Math.max(rackFocusBlur, Math.sin(glide * Math.PI) * 1.25);
    }

    const rowIndex = i + 2;
    const isFinal = i === lastIdx;
    const isClimax = isFinal || isEmotionalLine(line.text, meta.errorHint);
    const nextStart = i < codeEntries.length - 1 ? codeEntries[i + 1].line.start : totalSec - 0.5;
    const { smoothCharPos } = computeVocalSyncedReveal(
      line,
      meta.code,
      timeSec,
      isClimax,
      nextStart
    );

    const indentPx = Math.min(2, meta.indent) * INDENT_STEP;
    const lineStartX = EDITOR_PAD_LEFT + GUTTER_W + indentPx;
    const liveCaretX = lineStartX + smoothCharPos * CHAR_W;

    // On final climax line, pull framing centered & sweep a slow low-angle hero orbit across the phrase!
    const climaxCenterBias = isFinal ? -95 : 0;
    const lineMinFocusX = lineStartX + (isFinal ? 200 : 235);
    const lineTargetX = Math.max(lineMinFocusX, liveCaretX + climaxCenterBias);
    const lineTargetY = EDITOR_TOP_OFFSET + rowIndex * ROW_STEP + ROW_STEP / 2;

    focusX = focusX + (lineTargetX - focusX) * glide;
    focusY = focusY + (lineTargetY - focusY) * glide;

    // Pick distinct 3D shot angle for this line (or slow hero orbit for final climax line)
    let targetShot: CameraShot;
    if (isFinal) {
      const climaxOrbit = interpolate(
        timeSec,
        [line.start, Math.max(line.start + 0.8, line.end + 0.6)],
        [0, 1],
        { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.sin) }
      );
      targetShot = {
        rotY: -15 + climaxOrbit * 24, // Sweeps smoothly from -15° left -> +9° right across climax!
        rotX: -11 + climaxOrbit * 8,  // Dramatic low-angle upward hero settling smoothly!
        rotZ: -3.2 + climaxOrbit * 3.8,
        scaleDelta: 0,
        anchorX: 635,
        perspX: 50,
        perspY: 55,
      };
    } else {
      targetShot = LINE_CAMERA_SHOTS[i % LINE_CAMERA_SHOTS.length];
    }

    shotRotY = shotRotY + (targetShot.rotY - shotRotY) * glide;
    shotRotX = shotRotX + (targetShot.rotX - shotRotX) * glide;
    shotRotZ = shotRotZ + (targetShot.rotZ - shotRotZ) * glide;
    shotScaleDelta = shotScaleDelta + (targetShot.scaleDelta - shotScaleDelta) * glide;
    liveAnchorX = liveAnchorX + (targetShot.anchorX - liveAnchorX) * glide;
    livePerspX = livePerspX + (targetShot.perspX - livePerspX) * glide;
    livePerspY = livePerspY + (targetShot.perspY - livePerspY) * glide;
  }

  const smoothRow = (focusY - EDITOR_TOP_OFFSET - ROW_STEP / 2) / ROW_STEP;

  // Dramatic continuous push-in crescendo (1.32x -> 1.66x) + per-shot zoom rhythm
  const continuousPushIn = interpolate(songProgress, [0, 1], [1.32, 1.66], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.sin),
  });

  // Silky cinema dolly breath per new line (+4.6% -> butter-soft settle)
  let lineDollyBoost = 0;
  for (let i = 0; i < codeEntries.length - 1; i++) {
    const dt = timeSec - codeEntries[i].line.start;
    if (dt >= -0.18 && dt <= 1.5) {
      const up = interpolate(dt, [-0.18, 0.42], [0, 1], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
        easing: Easing.inOut(Easing.sin),
      });
      const settle = interpolate(dt, [0.42, 1.5], [1, 0], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
        easing: Easing.inOut(Easing.sin),
      });
      lineDollyBoost = Math.max(lineDollyBoost, up * settle * 0.046);
    }
  }

  // Mid-song emotional climax surge
  let midClimaxBoost = 0;
  for (let i = 0; i < codeEntries.length - 1; i++) {
    if (/(mati tanpamu|full of poison|toxins in my bloodstream|love feels anymore)/i.test(codeEntries[i].line.text)) {
      const l = codeEntries[i].line;
      const inPeak = interpolate(
        timeSec,
        [l.start - 0.18, l.start + 0.62, l.end + 0.22, l.end + 0.95],
        [0, 1, 1, 0],
        { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
      );
      midClimaxBoost = Math.max(midClimaxBoost, inPeak * 0.15);
    }
  }

  const finalClimaxRamp =
    lastIdx >= 0
      ? interpolate(timeSec, [lastLyricStart - 0.2, lastLyricEnd], [0, 1], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
          easing: Easing.inOut(Easing.cubic),
        })
      : 0;
  const preFinalScale = continuousPushIn + shotScaleDelta + lineDollyBoost + midClimaxBoost;
  const camScale = preFinalScale + (1.96 - preFinalScale) * finalClimaxRamp;

  // Living Steadicam micro-drift layered on top of the active multi-angle 3D shot
  const handheldX = Math.sin(timeSec * 0.5) * 9 + Math.cos(timeSec * 0.27) * 4.5;
  const handheldY = Math.cos(timeSec * 0.41) * 7 + Math.sin(timeSec * 0.23) * 3;
  const camRotateY = shotRotY + Math.sin(timeSec * 0.42) * 2.2;
  const camRotateX = shotRotX + Math.cos(timeSec * 0.36) * 1.6;
  const camRotateZ = shotRotZ + Math.sin(timeSec * 0.31) * 0.85;

  // Sweeping physical glass glare position tied to live 3D camera yaw angle
  const glassGlarePos = 50 + camRotateY * 2.2 + Math.sin(songProgress * Math.PI * 2) * 14;

  // 3-Layer Parallax (Far 0.18x, Mid 0.42x, Foreground Bokeh 1.38x)
  const deltaX = focusX - headerMinFocusX;
  const deltaY = (smoothRow - 1) * ROW_STEP;

  const farParX = -deltaX * 0.18 + handheldX * 0.22;
  const farParY = -deltaY * 0.18 + handheldY * 0.22;
  const farScale = 1 + (camScale - 1) * 0.18;

  const midParX = -deltaX * 0.42 + handheldX * 0.45;
  const midParY = -deltaY * 0.42 + handheldY * 0.45;
  const midScale = 1 + (camScale - 1) * 0.42;

  const foreParX = -deltaX * 1.38 + handheldX * 1.5;
  const foreParY = -deltaY * 1.38 + handheldY * 1.5;
  const foreScale = 1 + (camScale - 1) * 0.65;

  // Soft slow-breathing caret (sinusoidal, never harsh blink)
  const caretBreathOpacity = (0.38 + 0.62 * (0.5 + 0.5 * Math.sin(timeSec * 3.4))) * outroGlowFade;

  const rimLightX = interpolate(songProgress, [0, 1], [14, 86], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const amberGlowAlpha = (0.12 + dramaLevel * 0.14 + smoothMusicEnergy * 0.04) * outroGlowFade;
  const crimsonEmberAlpha = (0.04 + emotionalSurge * 0.11 + finalClimaxRamp * 0.1) * outroGlowFade;
  const tealRimAlpha = (0.13 + glowLevel * 0.065) * outroGlowFade;
  const flareAlpha =
    (activeIdx >= 0 ? 0.28 + dramaLevel * 0.34 + smoothMusicEnergy * 0.14 : 0.12) * outroGlowFade;
  const isFinalNow = activeIdx === lastIdx && lastIdx >= 0;

  // Detect whether any 3D VS Code shortcut surface (`Ctrl+Shift+P`, `Ctrl+F`, `Ctrl+\``) is active right now
  let activeShortcut: {
    kind: ShortcutSurfaceKind;
    idx: number;
    line: LyricLine;
    nextStart: number | null;
    strength: number;
  } | null = null;
  for (let i = 0; i < codeEntries.length; i++) {
    const kind = getShortcutSurfaceKind(i, codeEntries.length);
    if (!kind) continue;
    const nextStart = i < codeEntries.length - 1 ? codeEntries[i + 1].line.start : totalSec - 0.5;
    const strength = computeShortcutOverlayStrength(codeEntries[i].line, timeSec, nextStart);
    if (strength > (activeShortcut?.strength ?? 0.005)) {
      activeShortcut = { kind, idx: i, line: codeEntries[i].line, nextStart, strength };
    }
  }
  const shortcutStrength = activeShortcut ? activeShortcut.strength * outroGlowFade : 0;
  const editorCamScale = camScale * (1 - shortcutStrength * 0.06);
  const editorBlurTotal = rackFocusBlur + shortcutStrength * 3.6;
  const editorDimOpacity = 1 - shortcutStrength * 0.62;
  const effectiveFlareAlpha = flareAlpha * (1 - shortcutStrength * 0.72);

  // Dynamic spotlight vignette tightens inward as drama rises
  const vigInnerStop = Math.round(36 - dramaLevel * 13); // 36% -> 23%
  const vigMidAlpha = (0.58 + dramaLevel * 0.18).toFixed(3);
  const vigOuterAlpha = (0.94 + dramaLevel * 0.05).toFixed(3);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: palette.bg,
        fontFamily: FONT_MONO,
        overflow: 'hidden',
        opacity: introOpacity,
      }}
    >
      {/* FAR PARALLAX LAYER (0.18x): Rim Light + Volumetric Shaft + Lower Depth Glow + Far Bokeh Dust */}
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
            width: 1120,
            height: 760,
            transform: 'translate(-50%, -30%)',
            background: `radial-gradient(ellipse at center, rgba(${palette.rimPrimaryRgb}, ${tealRimAlpha.toFixed(
              3
            )}) 0%, rgba(${palette.rimSecondaryRgb}, ${(tealRimAlpha * 0.45).toFixed(
              3
            )}) 34%, rgba(${palette.rimSecondaryRgb}, ${(tealRimAlpha * 0.12).toFixed(
              3
            )}) 58%, transparent 78%)`,
          }}
        />

        {/* Volumetric Diagonal Projector Light Shaft (smooth feathered gradient — zero heavy blur cost!) */}
        <div
          style={{
            position: 'absolute',
            left: `${(rimLightX * 0.75 + 10).toFixed(1)}%`,
            top: '-12%',
            width: 520,
            height: 2250,
            transform: 'translateX(-50%) rotate(-22deg)',
            background: `linear-gradient(90deg, transparent 0%, rgba(${
              isFinalNow ? palette.shaftClimaxRgb : palette.shaftPrimaryRgb
            }, ${((0.055 + smoothMusicEnergy * 0.06) * outroGlowFade).toFixed(
              3
            )}) 36%, rgba(${palette.shaftMidRgb}, ${(
              (0.042 + dramaLevel * 0.052) *
              outroGlowFade
            ).toFixed(3)}) 52%, transparent 100%)`,
          }}
        />

        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: '80%',
            width: 1280,
            height: 780,
            transform: 'translate(-50%, -50%)',
            background: `radial-gradient(ellipse at center, rgba(${palette.lowerDepthRgb}, ${(
              0.12 * outroGlowFade
            ).toFixed(3)}) 0%, rgba(${palette.lowerDepthRgb}, ${(
              0.04 * outroGlowFade
            ).toFixed(3)}) 44%, transparent 76%)`,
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
                  ? `rgba(${palette.bokehWarmRgb}, ${alpha.toFixed(3)})`
                  : `rgba(${palette.bokehCoolRgb}, ${alpha.toFixed(3)})`,
                filter: `blur(${blurPx.toFixed(1)}px)`,
              }}
            />
          );
        })}
      </AbsoluteFill>

      {/* MID PARALLAX LAYER (0.42x): Active Ambient Glow + Emotional Bloom + Mid Bokeh Dust */}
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
            width: 1200,
            height: 680,
            transform: 'translate(-50%, -50%)',
            background: `radial-gradient(ellipse at center, rgba(${palette.activeGlowRgb}, ${amberGlowAlpha.toFixed(
              3
            )}) 0%, rgba(${palette.activeGlowSecRgb}, ${(amberGlowAlpha * 0.42).toFixed(
              3
            )}) 36%, rgba(${palette.activeGlowSecRgb}, ${(amberGlowAlpha * 0.1).toFixed(
              3
            )}) 60%, transparent 78%)`,
          }}
        />

        {/* Deep Crimson-Rose Heartbreak Bloom behind active zone during emotional peaks */}
        {crimsonEmberAlpha > 0.004 && (
          <div
            style={{
              position: 'absolute',
              left: `${ANCHOR_X - 140}px`,
              top: `${ANCHOR_Y + 20}px`,
              width: 1260,
              height: 740,
              transform: 'translate(-50%, -50%)',
              background: `radial-gradient(ellipse at center, rgba(${palette.emotionalBloomRgb}, ${crimsonEmberAlpha.toFixed(
                3
              )}) 0%, rgba(${palette.emotionalBloomSecRgb}, ${(crimsonEmberAlpha * 0.5).toFixed(
                3
              )}) 38%, rgba(${palette.emotionalBloomSecRgb}, ${(crimsonEmberAlpha * 0.12).toFixed(
                3
              )}) 62%, transparent 78%)`,
            }}
          />
        )}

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
                  ? `rgba(${palette.bokehWarmRgb}, ${alpha.toFixed(3)})`
                  : `rgba(${palette.bokehAccentRgb}, ${(alpha * 0.85).toFixed(3)})`,
                filter: `blur(${blurPx.toFixed(1)}px)`,
              }}
            />
          );
        })}
      </AbsoluteFill>

      {/* FOREGROUND 3D MULTI-ANGLE MACRO CAMERA STAGE (perspective 720px + dynamic perspectiveOrigin + preserve-3d) */}
      <AbsoluteFill
        style={{
          perspective: 720,
          perspectiveOrigin: `${livePerspX.toFixed(1)}% ${livePerspY.toFixed(1)}%`,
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
            transformStyle: 'preserve-3d',
            transformOrigin: `${liveAnchorX.toFixed(2)}px ${ANCHOR_Y}px`,
            transform: `translate3d(${handheldX.toFixed(2)}px, ${handheldY.toFixed(
              2
            )}px, 0px) scale(${editorCamScale.toFixed(5)}) rotateX(${camRotateX.toFixed(
              3
            )}deg) rotateY(${camRotateY.toFixed(3)}deg) rotateZ(${camRotateZ.toFixed(
              3
            )}deg) translate3d(${(liveAnchorX - focusX).toFixed(2)}px, ${(
              ANCHOR_Y - focusY
            ).toFixed(2)}px, 0px)`,
            filter: editorBlurTotal > 0.08 ? `blur(${editorBlurTotal.toFixed(2)}px)` : 'none',
            opacity: editorDimOpacity,
          }}
        >
          {/* Physical 3D OLED Monitor Backplane (recessed -26px in Z-space with indent guides + sweeping glass glare) */}
          <div
            style={{
              position: 'absolute',
              left: EDITOR_PAD_LEFT - 36,
              top: 72,
              width: 2240,
              height: 2900,
              borderRadius: 18,
              border: `1px solid rgba(${palette.bandTopEdgeRgb}, 0.14)`,
              background: `linear-gradient(125deg, rgba(12, 16, 28, 0.52) 0%, rgba(${palette.vignetteRgb}, 0.72) 55%, rgba(2, 3, 8, 0.88) 100%)`,
              transform: 'translateZ(-26px)',
              overflow: 'hidden',
              pointerEvents: 'none',
            }}
          >
            {/* Subtle IDE vertical indent guides & perspective grid cues */}
            {[0, 1, 2, 3, 4].map((col) => (
              <div
                key={`guide-${col}`}
                style={{
                  position: 'absolute',
                  left: GUTTER_W + 36 + col * INDENT_STEP * 2,
                  top: 140,
                  bottom: 120,
                  width: 1,
                  backgroundColor: `rgba(${palette.bandTopEdgeRgb}, ${col === 0 ? 0.1 : 0.045})`,
                }}
              />
            ))}
            {/* Sweeping diagonal monitor glass glare sheen that reacts to 3D camera orbit */}
            <div
              style={{
                position: 'absolute',
                left: `${glassGlarePos.toFixed(1)}%`,
                top: -200,
                width: 420,
                height: 3400,
                transform: 'translateX(-50%) rotate(18deg)',
                background: `linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, ${(
                  0.042 * outroGlowFade
                ).toFixed(3)}) 48%, rgba(${palette.rimPrimaryRgb}, ${(
                  0.055 * outroGlowFade
                ).toFixed(3)}) 56%, transparent 100%)`,
              }}
            />
          </div>

          {/* Floating 3D Code Minimap Rail on far right of monitor (recessed -16px in Z-space) */}
          <div
            style={{
              position: 'absolute',
              left: EDITOR_PAD_LEFT + 1580,
              top: EDITOR_TOP_OFFSET - 40,
              width: 88,
              padding: '18px 12px',
              borderLeft: `1px solid rgba(${palette.bandTopEdgeRgb}, 0.12)`,
              backgroundColor: 'rgba(6, 8, 16, 0.42)',
              transform: 'translateZ(-16px)',
              opacity: 0.44 * outroGlowFade,
              filter: 'blur(1.4px)',
              pointerEvents: 'none',
            }}
          >
            {Array.from({ length: Math.max(10, codeEntries.length + 4) }, (_, mIdx) => {
              const isCur = mIdx === activeIdx + 2;
              const barW = 24 + ((mIdx * 19) % 40);
              return (
                <div
                  key={`mm-${mIdx}`}
                  style={{
                    height: 6,
                    width: barW,
                    marginBottom: 14,
                    borderRadius: 3,
                    backgroundColor: isCur
                      ? `rgba(${palette.bandLeftAccentRgb}, 0.92)`
                      : 'rgba(148, 163, 184, 0.28)',
                    boxShadow: isCur ? `0 0 12px rgba(${palette.bandLeftAccentRgb}, 0.7)` : 'none',
                  }}
                />
              );
            })}
          </div>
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

          {/* Code Rows inside Virtual 3D Monitor */}
          <div
            style={{
              position: 'absolute',
              left: EDITOR_PAD_LEFT,
              top: EDITOR_TOP_OFFSET,
              width: 2300,
              transformStyle: 'preserve-3d',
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
              const headerTokens = tokenizeCode(chrome.headerCode, glowLevel, palette);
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
                    backgroundColor: `rgba(${palette.bandBgRgb}, ${(activeStrength * 0.44).toFixed(3)})`,
                    borderTop: `1px solid rgba(${palette.bandTopEdgeRgb}, ${(activeStrength * 0.24).toFixed(3)})`,
                    borderBottom: `1px solid rgba(${palette.bandBotEdgeRgb}, ${(activeStrength * 0.18).toFixed(3)})`,
                    borderLeft: `4px solid rgba(${palette.bandLeftAccentRgb}, ${(activeStrength * 0.85).toFixed(3)})`,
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
                    {renderSlicedTokens(headerTokens, headerRevealed, activeStrength, palette, 0, false)}
                    {isHeaderCursor && (
                      <span
                        style={{
                          display: 'inline-block',
                          width: 4.5,
                          height: '1.14em',
                          backgroundColor: palette.caretColor,
                          marginLeft: 2,
                          verticalAlign: '-0.16em',
                          boxShadow:
                            `0 0 18px 4px rgba(${palette.caretGlowRgb},0.92), 0 0 42px 9px rgba(${palette.caretOuterGlowRgb},0.48)`,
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
              const appearSec = getLineAppearSec(line, meta.code);
              const isFuture = timeSec < appearSec;
              const isActive = idx === activeIdx;
              const isFinalLine = idx === lastIdx;

              if (isFuture) {
                return <div key={line.id} style={{ height: ROW_STEP }} />;
              }

              const emotional = isFinalLine || isEmotionalLine(line.text, meta.errorHint);
              const nextStart =
                idx < codeEntries.length - 1 ? codeEntries[idx + 1].line.start : totalSec - 0.5;
              const { revealedChars, progress, isTypingNow } = computeVocalSyncedReveal(
                line,
                meta.code,
                timeSec,
                emotional,
                nextStart
              );

              const fullCode = meta.code;
              const tokens = tokenizeCode(fullCode, glowLevel, palette);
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

              // Subtle Editor Detail 1: Live VS Code selection highlight sweep on emotional words right after typing finishes
              const selectionStrength =
                isActive && emotional
                  ? interpolate(progress, [0.76, 0.96], [0, 1], {
                      extrapolateLeft: 'clamp',
                      extrapolateRight: 'clamp',
                      easing: Easing.out(Easing.cubic),
                    }) * outroGlowFade
                  : 0;

              // Subtle Editor Detail 2: Autocomplete dropdown ONLY on first autocomplete line
              const isMengertiLine = /tak pernah ku mengerti|full of poison/i.test(line.text);
              const showAutocomplete =
                isActive &&
                !meta.errorHint &&
                (isMengertiLine || idx === 0) &&
                Array.isArray(meta.autocomplete) &&
                meta.autocomplete.length >= 2 &&
                progress > 0.24 &&
                progress < 0.92;

              // Physical 3D Z-axis depth: active line floats forward (+34px), older lines recede into depth (-16..-40px)
              const rowZ = isActive ? 34 : -14 - Math.min(3, dist) * 9;

              // Transparent Active Highlight Band + Subtle Edge Light
              const bandAlpha = activeStrength * (0.44 + glowLevel * 0.14) * outroGlowFade;
              const topEdgeAlpha = activeStrength * (0.28 + glowLevel * 0.18) * outroGlowFade;
              const botEdgeAlpha = activeStrength * (0.2 + glowLevel * 0.16) * outroGlowFade;
              const leftAccentAlpha = activeStrength * (0.86 + glowLevel * 0.14) * outroGlowFade;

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
                    transform: `translateZ(${rowZ.toFixed(1)}px)`,
                    backgroundColor: `rgba(${palette.bandBgRgb}, ${bandAlpha.toFixed(3)})`,
                    borderTop: `1px solid rgba(${palette.bandTopEdgeRgb}, ${topEdgeAlpha.toFixed(3)})`,
                    borderBottom: `1px solid rgba(${palette.bandBotEdgeRgb}, ${botEdgeAlpha.toFixed(3)})`,
                    borderLeft: `4px solid rgba(${palette.bandLeftAccentRgb}, ${leftAccentAlpha.toFixed(3)})`,
                    boxShadow:
                      activeStrength > 0.4
                        ? `0 22px 48px rgba(0, 0, 0, 0.52), 0 0 ${Math.round(44 + glowLevel * 28)}px rgba(${palette.bandShadowRgb}, ${(
                            0.1 * outroGlowFade +
                            glowLevel * 0.09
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
                        palette,
                        dramaLevel,
                        isFinalLine,
                        selectionStrength
                      )}

                      {isActive && (
                        <span
                          style={{
                            display: 'inline-block',
                            width: 4.5,
                            height: '1.14em',
                            backgroundColor: isFinalLine ? palette.caretFinalColor : palette.caretColor,
                            marginLeft: 2,
                            verticalAlign: '-0.16em',
                            boxShadow: isFinalLine
                              ? `0 0 ${Math.round(20 * outroGlowFade)}px 4px rgba(${palette.climaxGlowRgb}, ${(
                                  0.92 * outroGlowFade
                                ).toFixed(2)}), 0 0 ${Math.round(
                                  48 * outroGlowFade
                                )}px 10px rgba(${palette.climaxGlowSecRgb}, ${(0.45 * outroGlowFade).toFixed(2)})`
                              : `0 0 ${Math.round(
                                  18 + glowLevel * 12
                                )}px 4px rgba(${palette.caretGlowRgb}, ${(0.9 * outroGlowFade).toFixed(
                                  2
                                )}), 0 0 ${Math.round(
                                  44 + glowLevel * 22
                                )}px 10px rgba(${palette.caretOuterGlowRgb}, ${(
                                  (0.42 + glowLevel * 0.2) *
                                  outroGlowFade
                                ).toFixed(2)})`,
                            opacity: isTypingNow ? outroGlowFade : caretBreathOpacity,
                          }}
                        />
                      )}

                      {autoCloseGhost && (
                        <span style={{ color: `rgba(${palette.stringInnerGlowRgb}, 0.3)` }}>
                          {autoCloseGhost}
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
                        {renderSlicedTokens(tokens, revealedChars, 0, palette, 0, false)}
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

                  {/* Subtle 3D Recessed Terminal Whisper below code (adds live IDE depth without distracting from lyrics) */}
                  <div
                    style={{
                      position: 'absolute',
                      left: GUTTER_W,
                      top: (closeRow + 2) * ROW_STEP + 16,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 18,
                      padding: '12px 22px',
                      borderRadius: 8,
                      border: `1px solid rgba(${palette.bandTopEdgeRgb}, 0.14)`,
                      backgroundColor: 'rgba(6, 9, 18, 0.56)',
                      transform: 'translateZ(-18px)',
                      opacity: 0.32 * outroGlowFade,
                      filter: 'blur(1.2px)',
                      fontSize: 22,
                      color: '#94a3b8',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <span style={{ color: palette.climaxCommentColor }}>▶</span>
                    <span>{`run ${chrome.fileName}`}</span>
                    <span style={{ opacity: 0.5 }}>·</span>
                    <span>{`line ${String(Math.max(1, activeIdx + 1)).padStart(2, '0')}/${String(
                      Math.max(1, codeEntries.length)
                    ).padStart(2, '0')}`}</span>
                    <div
                      style={{
                        width: 110,
                        height: 4,
                        borderRadius: 99,
                        backgroundColor: 'rgba(148,163,184,0.18)',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          width: `${Math.round(songProgress * 100)}%`,
                          height: '100%',
                          backgroundColor: `rgb(${palette.bandLeftAccentRgb})`,
                        }}
                      />
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      </AbsoluteFill>

      {/* Floating 3D Antigravity IDE Surfaces (Command Palette, Find Bar, Integrated Terminal) */}
      {activeShortcut && (
        <ShortcutSurface3D
          kind={activeShortcut.kind}
          line={activeShortcut.line}
          lineIndex={activeShortcut.idx}
          timeSec={timeSec}
          nextLineStart={activeShortcut.nextStart}
          fileName={chrome.fileName}
          isEnglish={isEnglish}
          palette={palette}
          outroGlowFade={outroGlowFade}
          caretBreathOpacity={caretBreathOpacity}
        />
      )}

      {/* Subtle Anamorphic Horizontal Optical Flare aligned with Active Caret Plane */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: ANCHOR_Y - 22,
          height: 44,
          pointerEvents: 'none',
          zIndex: 25,
          opacity: effectiveFlareAlpha,
          mixBlendMode: 'screen',
        }}
      >
        {/* Wide soft optical streak */}
        <div
          style={{
            position: 'absolute',
            left: '6%',
            right: '4%',
            top: 10,
            height: 24,
            background: isFinalNow ? palette.flareWideClimax : palette.flareWideNormal,
            filter: 'blur(12px)',
          }}
        />
        {/* Crisp razor-thin anamorphic core */}
        <div
          style={{
            position: 'absolute',
            left: '16%',
            right: '10%',
            top: 20,
            height: 3,
            background: isFinalNow ? palette.flareCoreClimax : palette.flareCoreNormal,
            filter: 'blur(1.5px)',
          }}
        />
      </div>

      {/* FOREGROUND MACRO BOKEH LAYER (1.38x Parallax — peripheral orbs for 3D cinema depth) */}
      <AbsoluteFill
        style={{
          pointerEvents: 'none',
          zIndex: 26,
          transformOrigin: `${ANCHOR_X}px ${ANCHOR_Y}px`,
          transform: `translate3d(${(foreParX * 0.28).toFixed(1)}px, ${(foreParY * 0.16).toFixed(
            1
          )}px, 0px) scale(${foreScale.toFixed(4)})`,
        }}
      >
        {Array.from({ length: BOKEH_FORE_COUNT }, (_, i) => {
          const isTopBand = i % 2 === 0;
          const seedX = random(`fg-x-${i}`) * 1180 - 50;
          const seedY = isTopBand
            ? 80 + random(`fg-yt-${i}`) * 460
            : 1380 + random(`fg-yb-${i}`) * 520;
          const driftAmpX = 24 + random(`fg-dx-${i}`) * 34;
          const driftAmpY = 18 + random(`fg-dy-${i}`) * 24;
          const freq = 0.18 + random(`fg-fr-${i}`) * 0.2;
          const size = 64 + random(`fg-sz-${i}`) * 84;
          const blurPx = 22 + random(`fg-bl-${i}`) * 18;
          const alpha = (0.045 + random(`fg-op-${i}`) * 0.055 + dramaLevel * 0.03) * outroGlowFade;
          const x = seedX + Math.sin(timeSec * freq + i * 2.1) * driftAmpX;
          const y = seedY + Math.cos(timeSec * (freq * 0.85) + i * 1.7) * driftAmpY;
          const color =
            i % 3 === 0
              ? `rgba(${palette.bokehWarmRgb}, ${alpha.toFixed(3)})`
              : i % 3 === 1
                ? `rgba(${palette.bokehAccentRgb}, ${(alpha * (0.55 + dramaLevel * 0.65)).toFixed(3)})`
                : `rgba(${palette.bokehCoolRgb}, ${(alpha * 0.85).toFixed(3)})`;
          return (
            <div
              key={`fore-${i}`}
              style={{
                position: 'absolute',
                left: x,
                top: y,
                width: size,
                height: size,
                borderRadius: '50%',
                backgroundColor: color,
                filter: `blur(${blurPx.toFixed(1)}px)`,
              }}
            />
          );
        })}
      </AbsoluteFill>

      {/* Soft Left & Right Edge Falloff Mask (pure gradient — fast 60fps, zero slow backdropFilter) */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: 130,
          background: `linear-gradient(90deg, rgba(${palette.vignetteOuterRgb},0.92) 0%, rgba(${palette.vignetteRgb},0.42) 48%, rgba(${palette.vignetteRgb},0) 100%)`,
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
          width: 130,
          background: `linear-gradient(270deg, rgba(${palette.vignetteOuterRgb},0.92) 0%, rgba(${palette.vignetteRgb},0.42) 48%, rgba(${palette.vignetteRgb},0) 100%)`,
          pointerEvents: 'none',
          zIndex: 28,
        }}
      />

      {/* Dynamic Spotlight Optical Cinema Vignette (tightens inward during climax!) */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(ellipse 78% 64% at 54% 53%, rgba(${palette.vignetteRgb},0) ${vigInnerStop}%, rgba(${palette.vignetteRgb},${vigMidAlpha}) 70%, rgba(${palette.vignetteOuterRgb},${vigOuterAlpha}) 100%)`,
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
            `inset 18px 0 48px rgba(${palette.edgeAberrationLeftRgb}, 0.08), inset -18px 0 48px rgba(${palette.edgeAberrationRightRgb}, 0.085), inset 0 16px 40px rgba(${palette.rimPrimaryRgb}, 0.055), inset 0 -16px 40px rgba(${palette.emotionalBloomRgb}, 0.055)`,
        }}
      />

      {/* Fine Cinematic Film Grain (5.5%, synced to music energy) */}
      <FilmGrain energy={smoothMusicEnergy} dark grainOpacity={0.055} />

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
