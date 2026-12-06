import fs from 'node:fs';
import path from 'node:path';
import {
  downloadWhisperModel,
  installWhisperCpp,
  toCaptions,
  transcribe,
} from '@remotion/install-whisper-cpp';
import type { Caption } from '@remotion/captions';
import type { LyricLine, LyricWord, SongOverrides } from '../../src/types/song';

const LYRICS_TEMPLATE = `# Optional lyrics file for VideoVode (lines starting with # are ignored)
#
# Priority order:
#   1. public/audio/lyrics.lrc  -> synced timestamps [mm:ss.xx] Lyric text
#      (works with full-song .lrc even for 30s clips; auto-detects clipStartSec or set it in src/overrides.json)
#   2. public/audio/lyrics.txt  -> plain lines (one lyric line per line), aligned with Whisper timestamps
#   3. No lyric file            -> automatic Whisper transcription using overrides.language (default "id")
#
# Example lyrics.txt:
# Tak pernah ku mengerti
# Aku segila ini
# Aku hidup untukmu
# Aku mati tanpamu
`;

const HALLUCINATION_PATTERNS: RegExp[] = [
  /thank\s*you\s*(so\s*much\s*)?for\s*watching/i,
  /thanks\s*for\s*watching/i,
  /please\s*subscribe/i,
  /\bsubscribe\b/i,
  /like\s+and\s+subscribe/i,
  /terima\s*kasih\s*(telah|sudah)\s*menonton/i,
  /jangan\s*lupa\s*(like|subscribe|komen)/i,
  /subtitles?\s*by/i,
  /translated\s*by/i,
  /caption(ed|s)?\s*by/i,
  /amara\.org/i,
  /^\s*www\./i,
];

const VOCALISE_WORD_RE =
  /^(o+h+|u+h+|a+h+|e+h+|i+h+|w+o+a+h+|w+o+o+h+|y+e+a+h+|h+m+|m+m+|h+a+|l+a+|n+a+|d+a+|o+o+h*|u+u+h*|h+u+h+|o+h*-o+h*(-u+h*)?|u+h*-o+h*(-o+h*)?)$/i;

export function ensureLyricsTemplate(rootDir: string): void {
  const txtPath = path.join(rootDir, 'public', 'audio', 'lyrics.txt');
  if (!fs.existsSync(txtPath)) {
    fs.mkdirSync(path.dirname(txtPath), { recursive: true });
    fs.writeFileSync(txtPath, LYRICS_TEMPLATE, 'utf-8');
  }
}

function normalizeToken(word: string): string {
  return word.toLowerCase().replace(/[^a-z0-9']/g, '');
}

function normalizeLineForDup(line: string): string {
  return line
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanArtifactText(raw: string): string {
  let s = raw.trim();
  // Remove bracketed/parenthesized tokens like [Music], [Musik], [_BEG_], (singing)
  s = s.replace(/\[[^\]]*\]/g, ' ');
  s = s.replace(/\([^)]*\)/g, ' ');
  // Remove music note symbols
  s = s.replace(/[♪♫♬♩🎵🎶★☆]+/g, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  return s;
}

export function isNonLyricArtifact(text: string): boolean {
  const raw = text.trim();
  if (!raw) return true;
  if (/^\[.*\]$/.test(raw) || /^\(.*\)$/.test(raw)) return true;
  if (/^[♪♫♬♩🎵🎶\s.,!?;:\-_~*]+$/.test(raw)) return true;

  const cleaned = cleanArtifactText(raw);
  if (cleaned.length < 2) return true;

  for (const pat of HALLUCINATION_PATTERNS) {
    if (pat.test(cleaned)) return true;
  }
  return false;
}

export function detectIsVocalise(text: string): boolean {
  const cleaned = text
    .toLowerCase()
    .replace(/[.,!?;:'"()[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return false;
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return false;

  let vocaliseCount = 0;
  for (const part of parts) {
    const subParts = part.split('-').filter(Boolean);
    if (subParts.length > 0 && subParts.every((sp) => VOCALISE_WORD_RE.test(sp))) {
      vocaliseCount++;
    }
  }
  return vocaliseCount === parts.length;
}

function buildProportionalWords(text: string, start: number, end: number): LyricWord[] {
  const tokens = text.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];
  const safeEnd = Math.max(start + 0.25, end);
  const span = safeEnd - start;
  const weights = tokens.map((t) => Math.max(1, t.replace(/[^a-zA-Z0-9]/g, '').length));
  const totalW = weights.reduce((a, b) => a + b, 0);

  let cursor = start;
  return tokens.map((tok, i) => {
    const dur = (weights[i] / totalW) * span;
    const wStart = Number(cursor.toFixed(3));
    const wEnd = Number((i === tokens.length - 1 ? safeEnd : cursor + dur).toFixed(3));
    cursor += dur;
    return { text: tok, start: wStart, end: Math.max(wStart + 0.05, wEnd) };
  });
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

function wordSimilarity(a: string, b: string): number {
  const na = normalizeToken(a);
  const nb = normalizeToken(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.length >= 3 && nb.length >= 3 && (na.includes(nb) || nb.includes(na))) {
    return 0.8;
  }
  const dist = levenshtein(na, nb);
  const maxLen = Math.max(na.length, nb.length);
  const sim = 1 - dist / maxLen;
  return sim >= 0.65 ? sim : 0;
}

function captionsToWordTokens(captions: Caption[]): LyricWord[] {
  const rawMerged: LyricWord[] = [];

  for (const cap of captions) {
    const raw = cap.text;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    // Skip whisper special markers like [_BEG_], [MUSIC], (singing)
    if (/^\[.*\]$/.test(trimmed) || /^\(.*\)$/.test(trimmed)) continue;
    if (/[♪♫♬♩🎵🎶]/.test(trimmed)) continue;

    const start = Number((cap.startMs / 1000).toFixed(3));
    const end = Number((Math.max(cap.endMs, cap.startMs + 80) / 1000).toFixed(3));
    const startsWithSpace = /^\s/.test(raw);

    if (!startsWithSpace && rawMerged.length > 0 && !/^[.,!?;:'"]+$/.test(trimmed)) {
      const prev = rawMerged[rawMerged.length - 1];
      prev.text += trimmed;
      prev.end = Math.max(prev.end, end);
    } else if (/^[.,!?;:'"]+$/.test(trimmed) && rawMerged.length > 0) {
      const prev = rawMerged[rawMerged.length - 1];
      prev.text += trimmed;
      prev.end = Math.max(prev.end, end);
    } else {
      rawMerged.push({ text: trimmed, start, end });
    }
  }

  // Post-merge filter: catches split bracket tokens like "[" + "L" + "ir" + "ik" + "]" -> "[Lirik]"
  const words: LyricWord[] = [];
  for (const w of rawMerged) {
    const rawText = w.text.trim();
    if (/^\[.*\]$/.test(rawText) || /^\(.*\)$/.test(rawText)) continue;
    const cleaned = cleanArtifactText(rawText);
    if (!cleaned || /^[.,!?;:\-_~*]+$/.test(cleaned)) continue;
    for (const piece of cleaned.split(/\s+/).filter(Boolean)) {
      if (/^\[.*\]$/.test(piece) || /^\(.*\)$/.test(piece)) continue;
      words.push({ text: piece, start: w.start, end: w.end });
    }
  }

  return words;
}

export async function runWhisperWords(
  wavPath: string,
  rootDir: string,
  overrides: SongOverrides,
  promptHint?: string
): Promise<LyricWord[]> {
  const whisperDir = path.join(rootDir, 'whisper.cpp');
  const rawLang = overrides.language?.trim() || 'id';
  const language = (rawLang === 'auto' ? 'auto' : rawLang) as Parameters<
    typeof transcribe
  >[0]['language'];

  const modelFilePath = (m: string) => path.join(whisperDir, `ggml-${m}.bin`);
  const preferredLocalOrder = ['medium', 'small', 'base', 'tiny'];
  const localModels = fs.existsSync(whisperDir)
    ? fs
        .readdirSync(whisperDir)
        .filter(
          (f) =>
            /^ggml-.+\.bin$/i.test(f) &&
            fs.statSync(path.join(whisperDir, f)).size > 50_000_000
        )
        .map((f) => f.replace(/^ggml-/i, '').replace(/\.bin$/i, ''))
    : [];

  let whisperModel = process.env.WHISPER_MODEL?.trim() || '';
  if (!whisperModel) {
    const foundPreferred = preferredLocalOrder.find((m) => localModels.includes(m));
    whisperModel = foundPreferred || localModels[0] || 'small';
  }

  const mainBin = path.join(whisperDir, process.platform === 'win32' ? 'main.exe' : 'main');
  if (!fs.existsSync(mainBin)) {
    console.log(`[Whisper] Ensuring whisper.cpp (v1.5.5) in ${whisperDir}...`);
    await installWhisperCpp({
      to: whisperDir,
      version: '1.5.5',
    });
  } else {
    console.log(`[Whisper] Using local whisper.cpp binary in ${whisperDir}`);
  }

  const targetModelFile = modelFilePath(whisperModel);
  if (fs.existsSync(targetModelFile) && fs.statSync(targetModelFile).size > 50_000_000) {
    console.log(`[Whisper] Using local model "${whisperModel}" (${targetModelFile})`);
  } else {
    console.log(`[Whisper] Downloading model "${whisperModel}"...`);
    try {
      await downloadWhisperModel({
        model: whisperModel as Parameters<typeof downloadWhisperModel>[0]['model'],
        folder: whisperDir,
      });
    } catch (downloadErr) {
      if (fs.existsSync(targetModelFile) && fs.statSync(targetModelFile).size < 50_000_000) {
        try {
          fs.unlinkSync(targetModelFile);
        } catch {
          // ignore
        }
      }
      if (localModels.length > 0) {
        console.warn(
          `[Whisper] Download of "${whisperModel}" failed; falling back to local model "${localModels[0]}".`
        );
        whisperModel = localModels[0];
      } else {
        throw downloadErr;
      }
    }
  }

  // Only pass --prompt when user provided real lyrics (never meta-labels like "Lirik lagu" which trigger [Lirik] loops)
  const cleanHint = (promptHint ?? '').replace(/\s+/g, ' ').trim();
  const additionalArgs: [string, string][] = [];

  if (cleanHint.length > 0) {
    additionalArgs.push(['--prompt', cleanHint.slice(0, 220)]);
  } else {
    // Disable cross-segment context when transcribing raw music to prevent repetition loops
    additionalArgs.push(['-mc', '0']);
  }

  console.log(
    `[Whisper] Transcribing audio (model="${whisperModel}", language="${language}", translate=false${
      cleanHint ? `, lyricsPrompt="${cleanHint.slice(0, 48)}..."` : ', mode=auto'
    })...`
  );
  const whisperCppOutput = await transcribe({
    model: whisperModel as Parameters<typeof transcribe>[0]['model'],
    whisperPath: whisperDir,
    whisperCppVersion: '1.5.5',
    inputPath: wavPath,
    language,
    translateToEnglish: false,
    tokenLevelTimestamps: true,
    additionalArgs: additionalArgs.length > 0 ? additionalArgs : undefined,
  });

  const { captions } = toCaptions({ whisperCppOutput });
  return captionsToWordTokens(captions);
}

export function groupWordsIntoLines(words: LyricWord[], durationSec: number): LyricLine[] {
  if (words.length === 0) return [];

  const rawGroups: LyricWord[][] = [];
  let current: LyricWord[] = [];

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const prev = current[current.length - 1];
    const gap = prev ? word.start - prev.end : 0;

    const shouldBreak =
      current.length > 0 &&
      (gap > 0.6 ||
        current.length >= 7 ||
        (current.length >= 4 && /[.!?]$/.test(prev.text)));

    if (shouldBreak) {
      rawGroups.push(current);
      current = [];
    }
    current.push(word);
  }
  if (current.length > 0) {
    rawGroups.push(current);
  }

  const lines: LyricLine[] = [];
  let lastNorm = '';

  for (const grp of rawGroups) {
    const rawText = grp.map((w) => w.text).join(' ');
    if (isNonLyricArtifact(rawText)) continue;
    const cleanedText = cleanArtifactText(rawText);
    if (cleanedText.length < 2) continue;

    const norm = normalizeLineForDup(cleanedText);
    if (!norm || norm === lastNorm) continue;
    lastNorm = norm;

    const start = Number(Math.max(0, Math.min(durationSec, grp[0].start)).toFixed(3));
    const end = Number(
      Math.max(start + 0.25, Math.min(durationSec, grp[grp.length - 1].end)).toFixed(3)
    );

    const cleanWords = grp
      .map((w) => ({
        text: cleanArtifactText(w.text),
        start: Number(Math.max(0, Math.min(durationSec, w.start)).toFixed(3)),
        end: Number(Math.max(0, Math.min(durationSec, w.end)).toFixed(3)),
      }))
      .filter((w) => w.text.length > 0 && !/^\[.*\]$/.test(w.text) && !/^\(.*\)$/.test(w.text));

    if (cleanWords.length === 0) continue;
    const finalText = cleanWords.map((w) => w.text).join(' ');
    if (isNonLyricArtifact(finalText)) continue;

    const id = `line-${lines.length}`;
    lines.push({
      id,
      parentId: id,
      fullLineText: finalText,
      text: finalText,
      start,
      end,
      isVocalise: detectIsVocalise(finalText),
      words: cleanWords,
    });
  }

  return lines;
}

interface ParsedLrcLine {
  start: number;
  text: string;
}

export function parseLrcFile(lrcPath: string): ParsedLrcLine[] {
  const raw = fs.readFileSync(lrcPath, 'utf-8');
  const entries: ParsedLrcLine[] = [];
  const tsRegex = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const timestamps: number[] = [];
    let match: RegExpExecArray | null;
    tsRegex.lastIndex = 0;
    while ((match = tsRegex.exec(trimmed)) !== null) {
      const mins = Number(match[1]);
      const secs = Number(match[2]);
      const fracStr = match[3] ?? '0';
      const frac =
        fracStr.length === 3
          ? Number(fracStr) / 1000
          : fracStr.length === 2
            ? Number(fracStr) / 100
            : Number(fracStr) / 10;
      timestamps.push(mins * 60 + secs + frac);
    }

    if (timestamps.length === 0) continue;
    const textPart = cleanArtifactText(trimmed.replace(tsRegex, '').trim());
    if (!textPart || isNonLyricArtifact(textPart)) continue;

    for (const ts of timestamps) {
      entries.push({ start: Number(ts.toFixed(3)), text: textPart });
    }
  }

  entries.sort((a, b) => a.start - b.start);
  return entries;
}

function detectLrcClipStartSec(
  lrcEntries: ParsedLrcLine[],
  whisperWords: LyricWord[]
): number {
  const validWords = whisperWords.filter((w) => normalizeToken(w.text).length >= 2);
  if (validWords.length < 2 || lrcEntries.length === 0) return 0;

  // Try first 3 words (and also slide slightly in case word 0 is an intro tail)
  const maxAnchor = Math.min(3, Math.max(1, validWords.length - 2));
  let bestScore = 0;
  let bestOffset = 0;
  let bestMatchedText = '';

  for (let anchor = 0; anchor < maxAnchor; anchor++) {
    const probe = validWords.slice(anchor, anchor + 3);
    if (probe.length === 0) continue;

    for (const entry of lrcEntries) {
      const lrcWords = entry.text.split(/\s+/).filter(Boolean);
      if (lrcWords.length === 0) continue;

      let score = 0;
      for (const pw of probe) {
        let bestWordSim = 0;
        for (const lw of lrcWords) {
          bestWordSim = Math.max(bestWordSim, wordSimilarity(pw.text, lw));
        }
        score += bestWordSim;
      }
      const normScore = score / probe.length;
      if (normScore > bestScore) {
        bestScore = normScore;
        bestOffset = Math.max(0, Number((entry.start - probe[0].start).toFixed(3)));
        bestMatchedText = entry.text;
      }
    }
  }

  if (bestScore >= 0.55) {
    console.log(
      `[LRC] Auto-detected clipStartSec = ${bestOffset.toFixed(2)}s (matched "${bestMatchedText}", score=${bestScore.toFixed(2)})`
    );
    return bestOffset;
  }

  console.warn(
    `[LRC] Could not confidently auto-detect clipStartSec (best score=${bestScore.toFixed(2)}); defaulting to 0s.`
  );
  return 0;
}

export function buildLyricsFromLrc(
  lrcPath: string,
  durationSec: number,
  overrides: SongOverrides,
  whisperWords: LyricWord[]
): LyricLine[] {
  const entries = parseLrcFile(lrcPath);
  if (entries.length === 0) return [];

  let clipStartSec = 0;
  if (typeof overrides.clipStartSec === 'number' && overrides.clipStartSec > 0) {
    clipStartSec = overrides.clipStartSec;
    console.log(`[LRC] Using overrides.clipStartSec = ${clipStartSec}s`);
  } else {
    clipStartSec = detectLrcClipStartSec(entries, whisperWords);
  }

  let clipEndSec = clipStartSec + durationSec;
  let inWindow = entries.filter(
    (e) => e.start >= clipStartSec && e.start <= clipEndSec
  );

  // If clipStartSec was 0 (unset) and full-song LRC starts much later than this clip duration,
  // pick the densest vocal chorus window instead of discarding real LRC lyrics.
  if (inWindow.length === 0 && clipStartSec === 0 && entries.length > 0) {
    let bestStart = entries[0].start;
    let bestCount = 0;
    for (const candidate of entries) {
      const winStart = Math.max(0, candidate.start - 1.5);
      const winEnd = winStart + durationSec;
      const count = entries.filter((e) => e.start >= winStart && e.start <= winEnd).length;
      if (count > bestCount) {
        bestCount = count;
        bestStart = winStart;
      }
    }
    clipStartSec = Number(bestStart.toFixed(3));
    clipEndSec = clipStartSec + durationSec;
    inWindow = entries.filter((e) => e.start >= clipStartSec && e.start <= clipEndSec);
    console.warn(
      `[LRC] No lines in 0..${durationSec.toFixed(1)}s; auto-selected densest LRC window at clipStartSec=${clipStartSec}s (${inWindow.length} lines). Set Offset LRC or GEMINI_API_KEY for exact sync.`
    );
  }

  const lines: LyricLine[] = [];
  let lastNorm = '';

  for (let i = 0; i < inWindow.length; i++) {
    const cur = inWindow[i];
    const next = inWindow[i + 1];
    const text = cleanArtifactText(cur.text);
    if (isNonLyricArtifact(text)) continue;

    const norm = normalizeLineForDup(text);
    if (!norm || norm === lastNorm) continue;
    lastNorm = norm;

    const start = Number(Math.max(0, Math.min(durationSec, cur.start - clipStartSec)).toFixed(3));
    const rawEnd = next ? next.start - clipStartSec - 0.05 : Math.min(durationSec, start + 3.2);
    const end = Number(Math.max(start + 0.35, Math.min(durationSec, rawEnd)).toFixed(3));

    const id = `line-${lines.length}`;
    lines.push({
      id,
      parentId: id,
      fullLineText: text,
      text,
      start,
      end,
      isVocalise: detectIsVocalise(text),
      words: buildProportionalWords(text, start, end),
    });
  }

  return lines;
}

function mapLinesOntoVocalSegments(
  rawLines: string[],
  transcribedWords: LyricWord[],
  durationSec: number
): LyricLine[] {
  // Group Whisper word timestamps into contiguous vocal singing intervals (skipping pauses > 0.65s)
  const sorted = [...transcribedWords]
    .filter((w) => w.end > w.start && w.start < durationSec)
    .sort((a, b) => a.start - b.start);

  if (sorted.length === 0) {
    return distributeLinesProportionally(rawLines, durationSec);
  }

  const segments: Array<{ start: number; end: number }> = [];
  for (const w of sorted) {
    const start = Math.max(0, Math.min(durationSec, w.start));
    const end = Math.max(start + 0.1, Math.min(durationSec, w.end));
    const prev = segments[segments.length - 1];
    if (prev && start - prev.end <= 0.65) {
      prev.end = Math.max(prev.end, end);
    } else {
      segments.push({ start, end });
    }
  }

  const totalVocalDur = segments.reduce((sum, s) => sum + (s.end - s.start), 0);
  if (totalVocalDur < 1.0) {
    return distributeLinesProportionally(rawLines, durationSec);
  }

  // Helper: map a cumulative vocal-time offset [0..totalVocalDur] back to actual wall-clock seconds
  const vocalOffsetToTime = (offset: number): number => {
    let rem = Math.max(0, Math.min(totalVocalDur, offset));
    for (const seg of segments) {
      const len = seg.end - seg.start;
      if (rem <= len + 1e-6) {
        return seg.start + rem;
      }
      rem -= len;
    }
    return segments[segments.length - 1].end;
  };

  const weights = rawLines.map((l) => Math.max(4, l.replace(/\s+/g, '').length));
  const totalW = weights.reduce((a, b) => a + b, 0) || 1;

  let vocalCursor = 0;
  return rawLines.map((text, idx) => {
    const vocalDur = (weights[idx] / totalW) * totalVocalDur;
    const start = Number(vocalOffsetToTime(vocalCursor).toFixed(3));
    const rawEnd = vocalOffsetToTime(vocalCursor + vocalDur);
    const end = Number(Math.max(start + 0.35, Math.min(durationSec, rawEnd)).toFixed(3));
    vocalCursor += vocalDur;

    const id = `line-${idx}`;
    return {
      id,
      parentId: id,
      fullLineText: text,
      text,
      start,
      end,
      isVocalise: detectIsVocalise(text),
      words: buildProportionalWords(text, start, end),
    };
  });
}

function distributeLinesProportionally(rawLines: string[], durationSec: number): LyricLine[] {
  const vocalStart = Math.min(1.5, durationSec * 0.08);
  const vocalEnd = Math.max(vocalStart + 1.0, durationSec - Math.min(1.5, durationSec * 0.08));
  const span = vocalEnd - vocalStart;

  const weights = rawLines.map((l) => Math.max(4, l.replace(/\s+/g, '').length));
  const totalW = weights.reduce((a, b) => a + b, 0);

  let cursor = vocalStart;
  return rawLines.map((text, idx) => {
    const dur = (weights[idx] / totalW) * span;
    const start = Number(cursor.toFixed(3));
    const end = Number(Math.min(durationSec, cursor + Math.max(0.4, dur - 0.05)).toFixed(3));
    cursor += dur;
    const id = `line-${idx}`;
    return {
      id,
      parentId: id,
      fullLineText: text,
      text,
      start,
      end,
      isVocalise: detectIsVocalise(text),
      words: buildProportionalWords(text, start, end),
    };
  });
}

export function alignLyricsTextWithWords(
  lyricsTxtPath: string,
  transcribedWords: LyricWord[],
  durationSec: number
): LyricLine[] | null {
  const rawLines = fs
    .readFileSync(lyricsTxtPath, 'utf-8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'))
    .map((l) => cleanArtifactText(l))
    .filter((l) => !isNonLyricArtifact(l));

  if (rawLines.length === 0) {
    return null;
  }

  if (transcribedWords.length === 0) {
    console.warn(
      '[Lyrics] Whisper words unavailable; distributing lyrics.txt lines proportionally across vocal span.'
    );
    return distributeLinesProportionally(rawLines, durationSec);
  }

  const aligned: Array<LyricLine | null> = new Array(rawLines.length).fill(null);
  let cursor = 0;
  let alignedCount = 0;

  for (let lineIdx = 0; lineIdx < rawLines.length; lineIdx++) {
    const lineText = rawLines[lineIdx];
    const lineWords = lineText.split(/\s+/).filter(Boolean);
    if (lineWords.length === 0) continue;

    let bestScore = 0;
    let bestStartIdx = -1;
    let bestEndIdx = -1;

    const searchLimit = Math.min(transcribedWords.length, cursor + 50);
    for (let startIdx = cursor; startIdx < searchLimit; startIdx++) {
      let score = 0;
      let tIdx = startIdx;
      for (const lw of lineWords) {
        let matched = false;
        for (let look = tIdx; look < Math.min(transcribedWords.length, tIdx + 3); look++) {
          const sim = wordSimilarity(lw, transcribedWords[look].text);
          if (sim > 0) {
            score += sim;
            tIdx = look + 1;
            matched = true;
            break;
          }
        }
        if (!matched) {
          tIdx = Math.min(transcribedWords.length, tIdx + 1);
        }
      }

      const normalizedScore = score / lineWords.length;
      if (normalizedScore > bestScore) {
        bestScore = normalizedScore;
        bestStartIdx = startIdx;
        bestEndIdx = Math.max(startIdx, Math.min(transcribedWords.length - 1, tIdx - 1));
      }
    }

    if (bestScore >= 0.4 && bestStartIdx !== -1) {
      const startSec = Number(
        Math.max(0, Math.min(durationSec, transcribedWords[bestStartIdx].start)).toFixed(3)
      );
      const endSec = Number(
        Math.max(
          startSec + 0.35,
          Math.min(durationSec, transcribedWords[bestEndIdx].end)
        ).toFixed(3)
      );

      const id = `line-${lineIdx}`;
      aligned[lineIdx] = {
        id,
        parentId: id,
        fullLineText: lineText,
        text: lineText,
        start: startSec,
        end: endSec,
        isVocalise: detectIsVocalise(lineText),
        words: buildProportionalWords(lineText, startSec, endSec),
      };
      cursor = bestEndIdx + 1;
      alignedCount++;
    }
  }

  // If fewer than 30% of lines aligned by text, map user lyrics onto Whisper's detected vocal timing intervals
  if (alignedCount < Math.ceil(rawLines.length * 0.3)) {
    console.warn(
      `[Lyrics] Text match was ${alignedCount}/${rawLines.length} lines; snapping user lyrics onto Whisper vocal activity segments.`
    );
    return mapLinesOntoVocalSegments(rawLines, transcribedWords, durationSec);
  }

  const vocalStart = Math.min(1.5, durationSec * 0.08);
  const vocalEnd = Math.max(vocalStart + 1.0, durationSec - Math.min(1.5, durationSec * 0.08));
  const result: LyricLine[] = [];

  for (let i = 0; i < rawLines.length; i++) {
    if (aligned[i]) {
      result.push(aligned[i]!);
      continue;
    }

    let prevEnd = vocalStart;
    for (let p = i - 1; p >= 0; p--) {
      if (aligned[p]) {
        prevEnd = aligned[p]!.end + 0.12;
        break;
      }
    }

    let nextStart = vocalEnd;
    let nextDist = rawLines.length - i;
    for (let n = i + 1; n < rawLines.length; n++) {
      if (aligned[n]) {
        nextStart = aligned[n]!.start - 0.12;
        nextDist = n - i;
        break;
      }
    }

    const slot = Math.max(0.6, (nextStart - prevEnd) / Math.max(1, nextDist));
    const startSec = Number(Math.max(0, Math.min(durationSec - 0.3, prevEnd)).toFixed(3));
    const endSec = Number(Math.min(durationSec, startSec + slot).toFixed(3));
    const id = `line-${i}`;
    const fallbackLine: LyricLine = {
      id,
      parentId: id,
      fullLineText: rawLines[i],
      text: rawLines[i],
      start: startSec,
      end: endSec,
      isVocalise: detectIsVocalise(rawLines[i]),
      words: buildProportionalWords(rawLines[i], startSec, endSec),
    };
    aligned[i] = fallbackLine;
    result.push(fallbackLine);
  }

  return result;
}

export function buildPlaceholderLyrics(durationSec: number): LyricLine[] {
  const count = 6;
  const startSpan = Math.min(1.5, durationSec * 0.08);
  const endSpan = Math.max(startSpan + 2, durationSec - Math.min(1.5, durationSec * 0.08));
  const step = (endSpan - startSpan) / count;

  return Array.from({ length: count }, (_, idx) => {
    const start = Number((startSpan + idx * step).toFixed(3));
    const end = Number(Math.min(durationSec, start + step - 0.15).toFixed(3));
    const text = `LYRIC LINE ${idx + 1}`;
    const id = `line-${idx}`;
    return {
      id,
      parentId: id,
      fullLineText: text,
      text,
      start,
      end,
      isVocalise: false,
      words: buildProportionalWords(text, start, end),
    };
  });
}

function splitOnePhrase(line: LyricLine): [LyricLine, LyricLine] {
  const words =
    line.words.length >= 2
      ? line.words
      : buildProportionalWords(line.text, line.start, line.end);

  // Target 3-5 word chunks when possible; otherwise split near middle
  let splitIdx = Math.ceil(words.length / 2);
  if (words.length >= 7) {
    splitIdx = Math.min(5, Math.max(3, Math.round(words.length / 2)));
  } else if (words.length >= 6) {
    splitIdx = 3;
  }

  const leftWords = words.slice(0, splitIdx);
  const rightWords = words.slice(splitIdx);

  const leftText = leftWords.map((w) => w.text).join(' ');
  const rightText = rightWords.map((w) => w.text).join(' ');

  const leftStart = leftWords[0].start;
  const leftEnd = Math.max(leftStart + 0.15, leftWords[leftWords.length - 1].end);
  const rightStart = Math.max(leftEnd, rightWords[0].start);
  const rightEnd = Math.max(rightStart + 0.15, rightWords[rightWords.length - 1].end);

  const parentId = line.parentId ?? line.id;
  const fullLineText = line.fullLineText ?? line.text;

  return [
    {
      id: `${line.id}a`,
      parentId,
      fullLineText,
      text: leftText,
      start: Number(leftStart.toFixed(3)),
      end: Number(leftEnd.toFixed(3)),
      isVocalise: detectIsVocalise(leftText),
      words: leftWords,
    },
    {
      id: `${line.id}b`,
      parentId,
      fullLineText,
      text: rightText,
      start: Number(rightStart.toFixed(3)),
      end: Number(rightEnd.toFixed(3)),
      isVocalise: detectIsVocalise(rightText),
      words: rightWords,
    },
  ];
}

export function splitLinesIntoPhrases(
  lines: LyricLine[],
  targetPhraseCount: number
): LyricLine[] {
  const result = [...lines];

  // First pass: split lines with >= 6 words into 3-5 word phrases
  let safety = 0;
  while (result.length < targetPhraseCount && safety < 50) {
    safety++;
    let bestIdx = -1;
    let bestWordCount = 0;

    for (let i = 0; i < result.length; i++) {
      const wc = result[i].text.split(/\s+/).filter(Boolean).length;
      if (wc > bestWordCount) {
        bestWordCount = wc;
        bestIdx = i;
      }
    }

    // Stop if no phrase can be split meaningfully (at least 4 words -> 2+2, or >= 6 -> 3+3)
    if (bestIdx === -1 || bestWordCount < 4) break;

    const [a, b] = splitOnePhrase(result[bestIdx]);
    result.splice(bestIdx, 1, a, b);
  }

  return result.map((item, idx) => ({
    ...item,
    id: `p-${idx}`,
  }));
}

export function printLyricsTable(lyrics: LyricLine[]): void {
  console.log('\n--- LYRICS SUMMARY ---');
  console.log('ID     | START  | END    | VOC | TEXT');
  console.log('-------+--------+--------+-----+----------------------------------------');
  for (const l of lyrics) {
    const idCol = l.id.padEnd(6);
    const sCol = l.start.toFixed(2).padStart(6);
    const eCol = l.end.toFixed(2).padStart(6);
    const vCol = (l.isVocalise ? 'yes' : ' - ').padEnd(3);
    console.log(`${idCol} | ${sCol} | ${eCol} | ${vCol} | ${l.text}`);
  }
  console.log('----------------------\n');

  if (lyrics.length < 4) {
    console.warn(
      `[WARN] Only ${lyrics.length} lyric lines/phrases survived! Consider adding public/audio/lyrics.lrc or public/audio/lyrics.txt for better sync.`
    );
  }
}
