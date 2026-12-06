import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import type { FakeUiMetadata, SongConfig, SongOverrides } from '../../src/types/song';
import { convertImageToJpeg, probeDurationWithFfmpeg } from './ffmpeg';

const GENERIC_RAW_NAMES = new Set([
  's',
  'a',
  'x',
  'lagu',
  'song',
  'audio',
  'music',
  'musik',
  'track',
  'clip',
  'cut',
  'excerpt',
  'test',
  'sample',
  'demo',
  'sound',
  'voice',
  'record',
  'recording',
  'untitled',
  'file',
  'input',
  'output',
  'video',
  'mp3',
  'wav',
]);

// 5x7 crisp bitmap font for generated cover title initial (A-Z, 0-9, fallback ?)
const GLYPHS_5X7: Record<string, string[]> = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10011', '10101', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '11110', '10001', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  '?': ['01110', '10001', '00010', '00100', '00100', '00000', '00100'],
};

function parseHumanTitleFromFilename(filePath: string): {
  title: string | null;
  artist: string | null;
} {
  const rawBase = path.basename(filePath, path.extname(filePath)).trim();
  const normalized = rawBase.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  const lower = normalized.toLowerCase();

  // Reject single short/generic raw filenames like "s", "lagu", "track1", "song_01"
  if (!normalized || normalized.length <= 5) {
    return { title: null, artist: null };
  }
  const strippedDigits = lower.replace(/[\d\s\-_]+/g, '');
  if (!strippedDigits || GENERIC_RAW_NAMES.has(lower) || GENERIC_RAW_NAMES.has(strippedDigits)) {
    return { title: null, artist: null };
  }

  // Support "Artist - Title" format if clearly separated
  const dashSplit = normalized.split(/\s+-\s+/);
  if (dashSplit.length >= 2) {
    const candidateArtist = dashSplit[0].trim();
    const candidateTitle = dashSplit.slice(1).join(' - ').trim();
    if (
      candidateTitle.length >= 2 &&
      !GENERIC_RAW_NAMES.has(candidateTitle.toLowerCase())
    ) {
      return {
        title: candidateTitle,
        artist: candidateArtist.length >= 2 ? candidateArtist : null,
      };
    }
  }

  // Only allow filename fallback if it has at least 2 words (never raw single-word filenames)
  const words = normalized.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return { title: normalized, artist: null };
  }

  return { title: null, artist: null };
}

function generateCoverWithInitial(
  outputJpgPath: string,
  title: string,
  artist: string,
  rootDir: string
): void {
  const width = 512;
  const height = 512;
  const png = new PNG({ width, height });

  const seedText = `${title}|${artist}`;
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }

  // Rich cinematic gradient palette
  const palettes: Array<[[number, number, number], [number, number, number], [number, number, number]]> = [
    [[28, 12, 34], [142, 24, 52], [230, 88, 96]],
    [[14, 22, 48], [32, 74, 152], [96, 168, 255]],
    [[34, 14, 24], [122, 22, 46], [244, 184, 68]],
    [[18, 26, 36], [54, 42, 124], [218, 72, 118]],
  ];
  const [c1, c2, c3] = palettes[hash % palettes.length];

  const cx = width / 2;
  const cy = height / 2;

  for (let y = 0; y < height; y++) {
    const ty = y / (height - 1);
    for (let x = 0; x < width; x++) {
      const tx = x / (width - 1);
      const diag = tx * 0.45 + ty * 0.55;
      const dx = (x - cx) / cx;
      const dy = (y - cy) / cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const glow = Math.max(0, 1 - dist * 1.15);

      let r = c1[0] + (c2[0] - c1[0]) * diag + (c3[0] - c2[0]) * glow * 0.55;
      let g = c1[1] + (c2[1] - c1[1]) * diag + (c3[1] - c2[1]) * glow * 0.55;
      let b = c1[2] + (c2[2] - c1[2]) * diag + (c3[2] - c2[2]) * glow * 0.55;

      // Subtle vinyl groove ring accent
      const ringDist = Math.abs(dist - 0.78);
      if (ringDist < 0.012) {
        const ringAlpha = (1 - ringDist / 0.012) * 0.25;
        r = r * (1 - ringAlpha) + 255 * ringAlpha;
        g = g * (1 - ringAlpha) + 255 * ringAlpha;
        b = b * (1 - ringAlpha) + 255 * ringAlpha;
      }

      // Vignette border
      const vig = Math.max(0.55, 1 - dist * 0.35);
      const idx = (width * y + x) << 2;
      png.data[idx] = Math.min(255, Math.max(0, Math.round(r * vig)));
      png.data[idx + 1] = Math.min(255, Math.max(0, Math.round(g * vig)));
      png.data[idx + 2] = Math.min(255, Math.max(0, Math.round(b * vig)));
      png.data[idx + 3] = 255;
    }
  }

  // Draw centered crisp title initial with subtle drop shadow
  const firstAlnum = (title.match(/[A-Za-z0-9]/)?.[0] ?? '?').toUpperCase();
  const glyph = GLYPHS_5X7[firstAlnum] ?? GLYPHS_5X7['?'];
  const cell = 34;
  const glyphW = 5 * cell;
  const glyphH = 7 * cell;
  const startX = Math.round((width - glyphW) / 2);
  const startY = Math.round((height - glyphH) / 2);

  const blendPixel = (px: number, py: number, rr: number, gg: number, bb: number, alpha: number) => {
    if (px < 0 || px >= width || py < 0 || py >= height) return;
    const idx = (width * py + px) << 2;
    png.data[idx] = Math.round(png.data[idx] * (1 - alpha) + rr * alpha);
    png.data[idx + 1] = Math.round(png.data[idx + 1] * (1 - alpha) + gg * alpha);
    png.data[idx + 2] = Math.round(png.data[idx + 2] * (1 - alpha) + bb * alpha);
  };

  for (let row = 0; row < 7; row++) {
    for (let col = 0; col < 5; col++) {
      if (glyph[row][col] !== '1') continue;
      const x0 = startX + col * cell;
      const y0 = startY + row * cell;
      // Soft shadow
      for (let dy = 0; dy < cell; dy++) {
        for (let dx = 0; dx < cell; dx++) {
          blendPixel(x0 + dx + 8, y0 + dy + 10, 0, 0, 0, 0.35);
        }
      }
    }
  }
  for (let row = 0; row < 7; row++) {
    for (let col = 0; col < 5; col++) {
      if (glyph[row][col] !== '1') continue;
      const x0 = startX + col * cell;
      const y0 = startY + row * cell;
      for (let dy = 1; dy < cell - 1; dy++) {
        for (let dx = 1; dx < cell - 1; dx++) {
          blendPixel(x0 + dx, y0 + dy, 255, 255, 255, 0.94);
        }
      }
    }
  }

  fs.mkdirSync(path.dirname(outputJpgPath), { recursive: true });
  const tmpPngPath = path.join(rootDir, '.tmp', 'cover-generated.png');
  fs.mkdirSync(path.dirname(tmpPngPath), { recursive: true });
  fs.writeFileSync(tmpPngPath, PNG.sync.write(png));

  // Convert PNG -> real JPG via ffmpeg if available; fallback to PNG bytes
  if (!convertImageToJpeg(tmpPngPath, outputJpgPath, rootDir)) {
    fs.copyFileSync(tmpPngPath, outputJpgPath);
  }
}

export function buildDefaultFakeUi(artist: string, now = new Date()): FakeUiMetadata {
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  const dayNames = [
    'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday',
  ];

  const dayName = dayNames[now.getDay()];
  const monthIndex = now.getMonth();
  const monthName = monthNames[monthIndex];
  const dateNum = now.getDate();
  const year = now.getFullYear();

  return {
    chatTimestamp: 'Today 2:46 AM',
    chatContact: artist && artist !== 'Unknown Artist' ? artist : 'You',
    notesTime: '02:46',
    calendarMonthYear: `${monthName} ${year}`,
    calendarMonthIndex: monthIndex,
    calendarYear: year,
    calendarDay: dateNum,
    lockscreenDate: `${dayName}, ${monthName} ${dateNum}`,
    lockscreenTime: '12:00',
  };
}

export async function extractSongMetadata(
  audioPath: string,
  rootDir: string,
  overrides: SongOverrides
): Promise<SongConfig> {
  let id3Title: string | undefined;
  let id3Artist: string | undefined;
  let id3Album: string | undefined;
  let id3Duration: number | undefined;
  let id3PictureData: Uint8Array | undefined;

  try {
    const { parseBuffer } = await import('music-metadata');
    const metadata = await parseBuffer(fs.readFileSync(audioPath));
    id3Title = metadata.common.title?.trim() || undefined;
    id3Artist = metadata.common.artist?.trim() || undefined;
    id3Album = metadata.common.album?.trim() || undefined;
    id3Duration = metadata.format.duration;
    if (metadata.common.picture?.[0]?.data?.length) {
      id3PictureData = metadata.common.picture[0].data;
    }
  } catch (err) {
    console.warn('[WARN] music-metadata failed to parse audio tags:', err);
  }

  const fromFile = parseHumanTitleFromFilename(audioPath);

  // Priority: overrides.json > ID3 tags > clean human filename > "Untitled" / "Unknown Artist"
  const overrideTitle = overrides.title?.trim() || undefined;
  const overrideArtist = overrides.artist?.trim() || undefined;

  let title = overrideTitle || id3Title || fromFile.title || '';
  let artist = overrideArtist || id3Artist || fromFile.artist || '';

  if (!title) {
    title = 'Untitled';
    console.warn(
      `\n========================================================================\n` +
        `[WARN] Could not determine song title from overrides.json or ID3 tags.\n` +
        `       Refusing to render raw filename "${path.basename(audioPath)}" as title.\n` +
        `       Using "Untitled" / "Unknown Artist". Set title & artist in src/overrides.json!\n` +
        `========================================================================\n`
    );
  }
  if (!artist) {
    artist = 'Unknown Artist';
  }

  let durationSec =
    typeof id3Duration === 'number' && Number.isFinite(id3Duration) && id3Duration > 0
      ? Number(id3Duration.toFixed(3))
      : 0;

  if (durationSec <= 0) {
    const probed = probeDurationWithFfmpeg(audioPath, rootDir);
    if (probed && probed > 0) {
      durationSec = probed;
    } else {
      durationSec = 30;
      console.warn('[WARN] Could not read exact duration from audio file, defaulting to 30s.');
    }
  }

  // Cover priority: overrides.coverPath > ID3 cover > generated gradient square with title initial
  const coverOutPath = path.join(rootDir, 'public', 'img', 'cover.jpg');
  fs.mkdirSync(path.dirname(coverOutPath), { recursive: true });

  let hasCover = false;
  if (overrides.coverPath && overrides.coverPath.trim().length > 0) {
    const resolvedCover = path.resolve(rootDir, overrides.coverPath.trim());
    if (fs.existsSync(resolvedCover)) {
      if (path.resolve(resolvedCover) !== path.resolve(coverOutPath)) {
        if (!convertImageToJpeg(resolvedCover, coverOutPath, rootDir)) {
          fs.copyFileSync(resolvedCover, coverOutPath);
        }
      }
      hasCover = true;
    } else {
      console.warn(`[WARN] overrides.coverPath not found: ${resolvedCover}`);
    }
  }

  if (!hasCover && id3PictureData && id3PictureData.length > 0) {
    const tmpPic = path.join(rootDir, '.tmp', 'id3-cover.bin');
    fs.mkdirSync(path.dirname(tmpPic), { recursive: true });
    fs.writeFileSync(tmpPic, id3PictureData);
    if (!convertImageToJpeg(tmpPic, coverOutPath, rootDir)) {
      fs.writeFileSync(coverOutPath, id3PictureData);
    }
    hasCover = true;
  }

  if (!hasCover) {
    generateCoverWithInitial(coverOutPath, title, artist, rootDir);
  }

  const publicDir = path.join(rootDir, 'public');
  const relAudio = path.relative(publicDir, audioPath).replace(/\\/g, '/');

  const defaultFakeUi = buildDefaultFakeUi(artist);
  const fakeUi: FakeUiMetadata = {
    ...defaultFakeUi,
    ...(overrides.fakeUi ?? {}),
  };

  return {
    title,
    artist,
    album: id3Album,
    durationSec,
    audioSrc: relAudio,
    coverSrc: 'img/cover.jpg',
    hasCover,
    preparedAt: new Date().toISOString(),
    fakeUi,
  };
}
