import fs from 'node:fs';
import path from 'node:path';
import { SCENE_MAP } from '../src/scene-library';
import type {
  AudioAnalysis,
  LyricLine,
  LyricWord,
  PlanItem,
  SongConfig,
  SongOverrides,
} from '../src/types/song';
import { analyzeWavAudio, synthesizeFallbackAudioAnalysis } from './lib/audio-analysis';
import { convertTo16kMonoWav, convertToVocalFocus16kMonoWav } from './lib/ffmpeg';
import {
  buildFallbackCodeLine,
  getGeminiApiKey,
  getGeminiModel,
  loadDotEnv,
  transcribeAndAlignWithGemini,
} from './lib/gemini-lyrics';
import { buildDefaultFakeUi, extractSongMetadata } from './lib/metadata';
import { buildScenePlan, getActiveSceneSequence } from './lib/planner';
import {
  alignLyricsTextWithWords,
  buildLyricsFromLrc,
  buildPlaceholderLyrics,
  ensureLyricsTemplate,
  groupWordsIntoLines,
  printLyricsTable,
  runWhisperWords,
  splitLinesIntoPhrases,
} from './lib/transcribe';

const ROOT_DIR = process.cwd();
const GENERATED_DIR = path.join(ROOT_DIR, 'src', 'generated');
const OVERRIDES_PATH = path.join(ROOT_DIR, 'src', 'overrides.json');
const AUDIO_DIR = path.join(ROOT_DIR, 'public', 'audio');
const LYRICS_LRC_PATH = path.join(AUDIO_DIR, 'lyrics.lrc');
const LYRICS_TXT_PATH = path.join(AUDIO_DIR, 'lyrics.txt');
const TMP_DIR = path.join(ROOT_DIR, '.tmp');

function readOverrides(): SongOverrides {
  if (!fs.existsSync(OVERRIDES_PATH)) return {};
  try {
    return JSON.parse(fs.readFileSync(OVERRIDES_PATH, 'utf-8')) as SongOverrides;
  } catch (err) {
    console.warn('[WARN] Could not parse src/overrides.json, using defaults:', err);
    return {};
  }
}

function readJsonIfExists<T>(filePath: string): T | null {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
  } catch {
    return null;
  }
}

function writeJson(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

function findFirstAudioFile(): string | null {
  if (!fs.existsSync(AUDIO_DIR)) return null;
  const files = fs
    .readdirSync(AUDIO_DIR)
    .filter((f) => /\.(mp3|wav|m4a|ogg)$/i.test(f))
    .map((f) => {
      const full = path.join(AUDIO_DIR, f);
      return { full, mtimeMs: fs.statSync(full).mtimeMs };
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs);
  return files.length > 0 ? files[0].full : null;
}

function readNonCommentLinesText(filePath: string): string {
  if (!fs.existsSync(filePath)) return '';
  return fs
    .readFileSync(filePath, 'utf-8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'))
    .join(', ');
}

function hasNonCommentLines(filePath: string): boolean {
  return readNonCommentLinesText(filePath).length > 0;
}

async function resolveLyrics(
  wavPath: string | null,
  originalAudioPath: string | null,
  songMeta: { title: string; artist: string },
  durationSec: number,
  overrides: SongOverrides,
  cachedWords: LyricWord[] | null,
  lyricBearingSceneCount: number
): Promise<LyricLine[]> {
  let whisperWords: LyricWord[] = cachedWords ?? [];

  const getWhisperWords = async (): Promise<LyricWord[]> => {
    if (whisperWords.length > 0) return whisperWords;
    if (!wavPath || !fs.existsSync(wavPath)) return [];
    try {
      const promptHint = readNonCommentLinesText(LYRICS_TXT_PATH);
      whisperWords = await runWhisperWords(wavPath, ROOT_DIR, overrides, promptHint);
      writeJson(path.join(TMP_DIR, 'whisper-words.json'), whisperWords);
      return whisperWords;
    } catch (err) {
      console.warn('[WARN] Whisper transcription failed, degrading gracefully:', err);
      return [];
    }
  };

  let lines: LyricLine[] = [];
  let source = 'none';
  const hasExplicitLrcOffset =
    typeof overrides.clipStartSec === 'number' && overrides.clipStartSec > 0;
  const geminiApiKey = getGeminiApiKey(ROOT_DIR);

  // Priority (1): Gemini Audio API + LRCLIB (100% automatic & accurate whenever GEMINI_API_KEY is set)
  if (geminiApiKey && originalAudioPath && fs.existsSync(originalAudioPath)) {
    try {
      const userHint = fs.existsSync(LYRICS_LRC_PATH)
        ? fs.readFileSync(LYRICS_LRC_PATH, 'utf-8')
        : hasNonCommentLines(LYRICS_TXT_PATH)
          ? fs.readFileSync(LYRICS_TXT_PATH, 'utf-8')
          : '';
      const geminiLines = await transcribeAndAlignWithGemini({
        audioPath: originalAudioPath,
        durationSec,
        title: songMeta.title,
        artist: songMeta.artist,
        language: overrides.language,
        codeLang: overrides.codeLang || 'js',
        userLyricsHint: userHint,
        apiKey: geminiApiKey,
        model: getGeminiModel(ROOT_DIR),
      });
      if (geminiLines.length >= 2) {
        lines = geminiLines;
        source = 'gemini-audio';
      } else {
        console.warn('[WARN] Gemini returned too few lines (< 2), falling back to local pipeline.');
      }
    } catch (err) {
      console.warn('[WARN] Gemini Audio alignment failed, falling back to local pipeline:', err);
    }
  }

  // Priority (2): Explicit manual-offset lyrics.lrc (when Gemini is not set or failed)
  if (lines.length === 0 && fs.existsSync(LYRICS_LRC_PATH) && hasExplicitLrcOffset) {
    try {
      const lrcLines = buildLyricsFromLrc(LYRICS_LRC_PATH, durationSec, overrides, []);
      if (lrcLines.length > 0) {
        lines = lrcLines;
        source = 'lyrics.lrc (offset)';
      }
    } catch (err) {
      console.warn('[WARN] Failed to process lyrics.lrc with explicit offset:', err);
    }
  }

  // Priority (a): public/audio/lyrics.lrc (local fallback)
  if (lines.length === 0 && fs.existsSync(LYRICS_LRC_PATH)) {
    try {
      const needsAutoOffset = !hasExplicitLrcOffset;
      const wordsForOffset = needsAutoOffset ? await getWhisperWords() : [];
      const lrcLines = buildLyricsFromLrc(
        LYRICS_LRC_PATH,
        durationSec,
        overrides,
        wordsForOffset
      );
      if (lrcLines.length > 0) {
        lines = lrcLines;
        source = 'lyrics.lrc';
      } else {
        console.warn('[WARN] lyrics.lrc had no valid lines inside the clip window.');
      }
    } catch (err) {
      console.warn('[WARN] Failed to process lyrics.lrc:', err);
    }
  }

  // Priority (b): public/audio/lyrics.txt (only if it has real non-comment lines)
  if (lines.length === 0 && hasNonCommentLines(LYRICS_TXT_PATH)) {
    try {
      const words = await getWhisperWords();
      const aligned = alignLyricsTextWithWords(LYRICS_TXT_PATH, words, durationSec);
      if (aligned && aligned.length > 0) {
        lines = aligned;
        source = 'lyrics.txt';
      }
    } catch (err) {
      console.warn('[WARN] Failed to align lyrics.txt:', err);
    }
  }

  // Priority (c): Whisper transcription directly
  if (lines.length === 0) {
    try {
      const words = await getWhisperWords();
      const grouped = groupWordsIntoLines(words, durationSec);
      if (grouped.length >= 3) {
        lines = grouped;
        source = 'whisper';
      } else {
        console.warn(
          `\n========================================================================\n` +
            `[WARN] Whisper produced only ${grouped.length} valid lyric line(s) (< 3).\n` +
            `       Falling back to 6 placeholder lines ("LYRIC LINE 1"...).\n` +
            `       Please add public/audio/lyrics.lrc (or public/audio/lyrics.txt) and re-run npm run prepare!\n` +
            `========================================================================\n`
        );
        lines = buildPlaceholderLyrics(durationSec);
        source = 'placeholder';
      }
    } catch (err) {
      console.warn('[WARN] Whisper fallback failed, using placeholder lines:', err);
      lines = buildPlaceholderLyrics(durationSec);
      source = 'placeholder';
    }
  }

  console.log(`[Lyrics] Source: ${source} (${lines.length} base lines)`);

  // Phrase splitting only needed for multiScene mode when line count < lyric-bearing scenes
  const isCodeFlow = overrides.videoStyle !== 'multiScene';
  const targetCount = Math.max(1, lyricBearingSceneCount);
  if (!isCodeFlow && lines.length > 0 && lines.length < targetCount && source !== 'placeholder') {
    const split = splitLinesIntoPhrases(lines, targetCount);
    console.log(
      `[Lyrics] Split ${lines.length} lines into ${split.length} phrases (target >= ${targetCount} lyric-bearing scenes)`
    );
    lines = split;
  }

  // Ensure every lyric line has a clean readable codeLine for CodeFlow mode
  const codeLang = overrides.codeLang || 'js';
  lines = lines.map((line, idx) =>
    line.codeLine?.code
      ? line
      : {
          ...line,
          codeLine: buildFallbackCodeLine(line.text, idx, lines.length, codeLang, line.isVocalise),
        }
  );

  printLyricsTable(lines);
  return lines;
}

async function main(): Promise<void> {
  loadDotEnv(ROOT_DIR);

  // Skip automatic npm install lifecycle hook, but allow `npm run prepare`!
  if (
    process.env.npm_lifecycle_event === 'prepare' &&
    (process.env.npm_command === 'install' ||
      process.env.npm_command === 'ci' ||
      process.env.npm_command === 'add')
  ) {
    console.log('[prepare] Skipping automatic prepare during npm install.');
    return;
  }

  const args = process.argv.slice(2);
  const lyricsOnly = args.includes('--lyrics-only');
  const planOnly = args.includes('--plan-only');
  const positionalArg = args.find((a) => !a.startsWith('--'));

  const overrides = readOverrides();
  const activeScenes = getActiveSceneSequence(overrides);
  const lyricBearingSceneCount = activeScenes.filter(
    (id) => SCENE_MAP[id]?.lyricBearing
  ).length;

  try {
    ensureLyricsTemplate(ROOT_DIR);
  } catch (err) {
    console.warn('[WARN] Could not create lyrics.txt template:', err);
  }

  // --plan-only fast path
  if (planOnly) {
    const song = readJsonIfExists<SongConfig>(path.join(GENERATED_DIR, 'song.json'));
    const lyrics = readJsonIfExists<LyricLine[]>(path.join(GENERATED_DIR, 'lyrics.json')) ?? [];
    const analysis =
      readJsonIfExists<AudioAnalysis>(path.join(GENERATED_DIR, 'audio.json')) ??
      synthesizeFallbackAudioAnalysis(song?.durationSec ?? 30, 30);

    const durationSec = song?.durationSec ?? 30;
    const plan = buildScenePlan(durationSec, lyrics, analysis, overrides);
    writeJson(path.join(GENERATED_DIR, 'plan.json'), plan);
    console.log(`[OK] Re-planned ${plan.length} scenes -> src/generated/plan.json`);
    return;
  }

  // --lyrics-only fast path
  if (lyricsOnly) {
    const song = readJsonIfExists<SongConfig>(path.join(GENERATED_DIR, 'song.json'));
    const analysis =
      readJsonIfExists<AudioAnalysis>(path.join(GENERATED_DIR, 'audio.json')) ??
      synthesizeFallbackAudioAnalysis(song?.durationSec ?? 30, 30);
    const cachedWords = readJsonIfExists<LyricWord[]>(path.join(TMP_DIR, 'whisper-words.json'));
    const vocalWavPath = path.join(TMP_DIR, 'audio-vocal-16k.wav');
    const fallbackWavPath = path.join(TMP_DIR, 'audio-16k.wav');
    const whisperWav = fs.existsSync(vocalWavPath) ? vocalWavPath : fallbackWavPath;
    const origAudio = song?.audioSrc
      ? path.join(ROOT_DIR, 'public', song.audioSrc)
      : findFirstAudioFile();
    const durationSec = song?.durationSec ?? 30;

    const lyrics = await resolveLyrics(
      fs.existsSync(whisperWav) ? whisperWav : null,
      origAudio && fs.existsSync(origAudio) ? origAudio : null,
      { title: song?.title || overrides.title || 'Untitled', artist: song?.artist || overrides.artist || 'Unknown Artist' },
      durationSec,
      overrides,
      cachedWords,
      lyricBearingSceneCount
    );
    writeJson(path.join(GENERATED_DIR, 'lyrics.json'), lyrics);

    const plan = buildScenePlan(durationSec, lyrics, analysis, overrides);
    writeJson(path.join(GENERATED_DIR, 'plan.json'), plan);
    console.log(`[OK] Updated lyrics.json (${lyrics.length} phrases) & plan.json (${plan.length} scenes)`);
    return;
  }

  // Full pipeline
  const resolvedAudio = positionalArg
    ? path.resolve(ROOT_DIR, positionalArg)
    : findFirstAudioFile();

  let songConfig: SongConfig;
  if (resolvedAudio && fs.existsSync(resolvedAudio)) {
    console.log(`[1/5] Extracting metadata & cover art from ${path.basename(resolvedAudio)}...`);
    try {
      songConfig = await extractSongMetadata(resolvedAudio, ROOT_DIR, overrides);
    } catch (err) {
      console.warn('[WARN] Metadata extraction failed, using safe fallback:', err);
      const title = overrides.title?.trim() || 'Untitled';
      const artist = overrides.artist?.trim() || 'Unknown Artist';
      songConfig = {
        title,
        artist,
        durationSec: 30,
        audioSrc: path.relative(path.join(ROOT_DIR, 'public'), resolvedAudio).replace(/\\/g, '/'),
        coverSrc: 'img/cover.jpg',
        hasCover: false,
        preparedAt: new Date().toISOString(),
        fakeUi: { ...buildDefaultFakeUi(artist), ...(overrides.fakeUi ?? {}) },
      };
    }
  } else {
    console.warn('[WARN] No audio file found in public/audio/. Writing safe fallback generated files.');
    const title = overrides.title?.trim() || 'Untitled';
    const artist = overrides.artist?.trim() || 'Unknown Artist';
    songConfig = {
      title,
      artist,
      durationSec: 30,
      audioSrc: '',
      coverSrc: 'img/cover.jpg',
      hasCover: false,
      preparedAt: new Date().toISOString(),
      fakeUi: { ...buildDefaultFakeUi(artist), ...(overrides.fakeUi ?? {}) },
    };
  }
  writeJson(path.join(GENERATED_DIR, 'song.json'), songConfig);

  // [2/5] Convert audio to 16kHz mono WAV (full-spectrum for beats + vocal-focus for Whisper)
  const wavPath = path.join(TMP_DIR, 'audio-16k.wav');
  const vocalWavPath = path.join(TMP_DIR, 'audio-vocal-16k.wav');
  let wavReady = false;
  let vocalWavReady = false;
  if (resolvedAudio && fs.existsSync(resolvedAudio)) {
    console.log('[2/5] Converting audio to 16kHz mono WAV & vocal-focus WAV via ffmpeg...');
    try {
      wavReady = convertTo16kMonoWav(resolvedAudio, wavPath, ROOT_DIR);
      vocalWavReady = convertToVocalFocus16kMonoWav(resolvedAudio, vocalWavPath, ROOT_DIR);
    } catch (err) {
      console.warn('[WARN] ffmpeg conversion failed, continuing with fallbacks:', err);
      wavReady = false;
      vocalWavReady = false;
    }
  }

  // [3/5] Audio analysis -> src/generated/audio.json
  console.log('[3/5] Analyzing audio energy & beats...');
  let analysis: AudioAnalysis;
  try {
    if (wavReady && fs.existsSync(wavPath)) {
      analysis = analyzeWavAudio(wavPath, 30);
    } else {
      throw new Error('WAV not available');
    }
  } catch (err) {
    console.warn('[WARN] Audio analysis failed, synthesizing gentle sine energy:', err);
    analysis = synthesizeFallbackAudioAnalysis(songConfig.durationSec, 30);
  }
  writeJson(path.join(GENERATED_DIR, 'audio.json'), analysis);

  // [4/5] Lyrics -> src/generated/lyrics.json
  console.log('[4/5] Resolving lyrics (priority: Gemini Audio+LRCLIB > lyrics.lrc > lyrics.txt > Whisper)...');
  let lyrics: LyricLine[];
  try {
    const whisperInputWav =
      vocalWavReady && fs.existsSync(vocalWavPath)
        ? vocalWavPath
        : wavReady && fs.existsSync(wavPath)
          ? wavPath
          : null;
    lyrics = await resolveLyrics(
      whisperInputWav,
      resolvedAudio && fs.existsSync(resolvedAudio) ? resolvedAudio : null,
      { title: songConfig.title, artist: songConfig.artist },
      songConfig.durationSec,
      overrides,
      null,
      lyricBearingSceneCount
    );
  } catch (err) {
    console.warn('[WARN] Lyrics step failed unexpectedly, using placeholders:', err);
    lyrics = buildPlaceholderLyrics(songConfig.durationSec);
  }
  writeJson(path.join(GENERATED_DIR, 'lyrics.json'), lyrics);

  // [5/5] Scene Plan -> src/generated/plan.json
  console.log('[5/5] Building fixed-weight beat-snapped scene plan...');
  let plan: PlanItem[];
  try {
    plan = buildScenePlan(songConfig.durationSec, lyrics, analysis, overrides);
  } catch (err) {
    console.warn('[WARN] Scene planner failed, building minimal fallback plan:', err);
    plan = buildScenePlan(songConfig.durationSec, [], analysis, {});
  }
  writeJson(path.join(GENERATED_DIR, 'plan.json'), plan);

  // Clean up legacy audio-analysis.json if present
  const legacyAudioPath = path.join(GENERATED_DIR, 'audio-analysis.json');
  if (fs.existsSync(legacyAudioPath)) {
    try {
      fs.unlinkSync(legacyAudioPath);
    } catch {
      // ignore
    }
  }

  console.log('\n--- SCENE PLAN ---');
  for (const p of plan) {
    const dur = (p.endSec - p.startSec).toFixed(2).padStart(5);
    console.log(
      `${p.sceneId.padEnd(14)} | ${p.startSec.toFixed(2).padStart(6)}s -> ${p.endSec
        .toFixed(2)
        .padStart(6)}s (${dur}s) | lyrics=[${p.lyricIndexes.join(',')}] echo=${p.echoLyricIndex ?? '-'}`
    );
  }
  console.log('------------------');
  console.log(
    `\nDone! Prepared "${songConfig.title}" by ${songConfig.artist} (${songConfig.durationSec}s, ${analysis.bpm} BPM, ${lyrics.length} phrases, ${plan.length} scenes).`
  );
}

main().catch((err) => {
  console.error('[WARN] Top-level prepare error recovered:', err);
});
