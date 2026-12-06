import fs from 'node:fs';
import path from 'node:path';
import type { CodeLanguage, CodeLineMeta, LyricLine, LyricWord } from '../../src/types/song';
import { cleanArtifactText, detectIsVocalise, isNonLyricArtifact } from './transcribe';

const DEFAULT_GEMINI_MODEL = 'gemini-3.1-flash-lite';
const FALLBACK_GEMINI_MODELS = [
  'gemini-3.1-flash-lite',
  'gemini-flash-latest',
  'gemini-3-flash-preview',
];

export function loadDotEnv(rootDir = process.cwd()): void {
  const envPath = path.join(rootDir, '.env');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf-8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (key && !(key in process.env)) {
      process.env[key] = val;
    }
  }
}

export function saveEnvVar(rootDir: string, key: string, value: string): void {
  const envPath = path.join(rootDir, '.env');
  const existingLines = fs.existsSync(envPath)
    ? fs.readFileSync(envPath, 'utf-8').split(/\r?\n/)
    : [];

  const sanitized = value.replace(/[\r\n]/g, '').trim();
  let replaced = false;
  const outLines: string[] = [];

  for (const line of existingLines) {
    const trimmed = line.trim();
    if (trimmed.startsWith(`${key}=`)) {
      if (sanitized) {
        outLines.push(`${key}=${sanitized}`);
      }
      replaced = true;
    } else if (line.length > 0 || outLines.length > 0) {
      outLines.push(line);
    }
  }

  if (!replaced && sanitized) {
    outLines.push(`${key}=${sanitized}`);
  }

  const finalText = outLines.join('\n').replace(/\n+$/, '') + (outLines.length > 0 ? '\n' : '');
  fs.writeFileSync(envPath, finalText, 'utf-8');

  if (sanitized) {
    process.env[key] = sanitized;
  } else {
    delete process.env[key];
  }
}

export function getGeminiApiKey(rootDir = process.cwd()): string {
  loadDotEnv(rootDir);
  return (process.env.GEMINI_API_KEY || '').trim();
}

export function getGeminiModel(rootDir = process.cwd()): string {
  loadDotEnv(rootDir);
  return (process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim() || DEFAULT_GEMINI_MODEL;
}

export function maskApiKey(key: string): string {
  if (!key) return '';
  if (key.length <= 10) return '****';
  return `${key.slice(0, 6)}...${key.slice(-4)}`;
}

function getAudioMimeType(audioPath: string): string {
  const ext = path.extname(audioPath).toLowerCase();
  if (ext === '.wav') return 'audio/wav';
  if (ext === '.ogg') return 'audio/ogg';
  if (ext === '.m4a') return 'audio/mp4';
  if (ext === '.flac') return 'audio/flac';
  return 'audio/mp3';
}

function stripLrcTimestamps(raw: string): string {
  return raw
    .split(/\r?\n/)
    .map((l) => l.replace(/\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]/g, '').trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'))
    .join('\n');
}

export async function fetchLrclibReferenceLyrics(
  title: string,
  artist: string
): Promise<string> {
  const q = `${artist} ${title}`.replace(/Untitled|Unknown Artist/gi, '').trim();
  if (q.length < 3) return '';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const resp = await fetch(
      `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`,
      {
        headers: { 'User-Agent': 'VideoVodeStudio/1.0' },
        signal: controller.signal,
      }
    );
    if (!resp.ok) return '';
    const rows = (await resp.json()) as Array<{
      plainLyrics?: string | null;
      syncedLyrics?: string | null;
    }>;
    if (!Array.isArray(rows) || rows.length === 0) return '';

    const best =
      rows.find((r) => r.plainLyrics && r.plainLyrics.trim().length > 20) ||
      rows.find((r) => r.syncedLyrics && r.syncedLyrics.trim().length > 20);
    if (!best) return '';

    const text = best.plainLyrics?.trim()
      ? best.plainLyrics.trim()
      : stripLrcTimestamps(best.syncedLyrics || '');

    return text.slice(0, 3500);
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
  }
}

function buildProportionalWords(text: string, start: number, end: number): LyricWord[] {
  const tokens = text.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];
  const safeEnd = Math.max(start + 0.25, end);
  const span = safeEnd - start;
  const weights = tokens.map((t) => Math.max(1, t.replace(/[^a-zA-Z0-9]/g, '').length));
  const totalW = weights.reduce((a, b) => a + b, 0) || 1;

  let cursor = start;
  return tokens.map((tok, i) => {
    const dur = (weights[i] / totalW) * span;
    const wStart = Number(cursor.toFixed(3));
    const wEnd = Number((i === tokens.length - 1 ? safeEnd : cursor + dur).toFixed(3));
    cursor += dur;
    return { text: tok, start: wStart, end: Math.max(wStart + 0.05, wEnd) };
  });
}

async function uploadToGeminiFilesApi(
  audioPath: string,
  mimeType: string,
  apiKey: string
): Promise<string> {
  const data = fs.readFileSync(audioPath);
  const url = `https://generativelanguage.googleapis.com/upload/v1beta/files?uploadType=media&key=${encodeURIComponent(
    apiKey
  )}`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': mimeType,
      'X-Goog-Upload-Protocol': 'raw',
    },
    body: data,
  });
  if (!resp.ok) {
    const txt = await resp.text();
    throw new Error(`Gemini File Upload gagal (${resp.status}): ${txt.slice(0, 240)}`);
  }
  const json = (await resp.json()) as { file?: { uri?: string } };
  if (!json.file?.uri) {
    throw new Error('Gemini File Upload tidak mengembalikan file URI.');
  }
  return json.file.uri;
}

async function callGeminiGenerateContent(
  model: string,
  apiKey: string,
  body: unknown,
  timeoutMs = 35000
): Promise<{ status: number; text: string }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    return { status: resp.status, text: await resp.text() };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    if (isAbort) {
      return { status: 504, text: `Request timeout after ${Math.round(timeoutMs / 1000)}s` };
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export interface GeminiLyricsOptions {
  audioPath: string;
  durationSec: number;
  title: string;
  artist: string;
  language?: string;
  codeLang?: CodeLanguage;
  userLyricsHint?: string;
  apiKey: string;
  model?: string;
}

export function buildFallbackCodeLine(
  text: string,
  index: number,
  total: number,
  codeLang: CodeLanguage = 'js',
  isVocalise = false
): CodeLineMeta {
  const safe = text.replace(/"/g, "'").trim();
  if (isVocalise) {
    return {
      code: codeLang === 'py' ? `# ${safe}` : `// ${safe}`,
      indent: 1,
    };
  }

  const isLast = index === total - 1;
  const isMidClimax = index === Math.floor(total / 2);

  if (codeLang === 'php') {
    const patterns = [
      `$rasa = "${safe}";`,
      `if ($hati->merasa("${safe}")) {`,
      `return hidup("${safe}");`,
      `throw new Exception("${safe}");`,
    ];
    const code = isLast ? `return "${safe}";` : patterns[index % patterns.length];
    return {
      code,
      indent: isMidClimax ? 2 : 1,
      errorHint: isMidClimax ? 'hati tidak siap' : undefined,
    };
  }

  if (codeLang === 'py') {
    const patterns = [
      `rasa = "${safe}"`,
      `if hati("${safe}"):`,
      `await hidup("${safe}")`,
      `return "${safe}"`,
    ];
    const code = isLast ? `return "${safe}"` : patterns[index % patterns.length];
    return {
      code,
      indent: isMidClimax ? 2 : 1,
      errorHint: isMidClimax ? 'terlalu dalam' : undefined,
    };
  }

  if (codeLang === 'tsx') {
    const patterns = [
      `<Hati text="${safe}" />`,
      `<Rasa value="${safe}" />`,
      `<Kenangan>{"${safe}"}</Kenangan>`,
      `<Akhir>{"${safe}"}</Akhir>`,
    ];
    return {
      code: patterns[index % patterns.length],
      indent: 1,
      errorHint: isMidClimax ? 'masih terasa' : undefined,
    };
  }

  // Default: genuine idiomatic JavaScript / TypeScript flow
  const patterns = [
    `const rasa = "${safe}";`,
    `if (!mengerti("${safe}")) {`,
    `await hidup("${safe}");`,
    `throw new Error("${safe}");`,
    `const sadar = "${safe}";`,
    `while (masih("${safe}")) {`,
    `return "${safe}";`,
  ];
  const code = isLast ? `return "${safe}";` : patterns[index % patterns.length];
  return {
    code,
    indent: index >= 2 && index <= 4 ? 2 : 1,
    errorHint: isMidClimax ? 'terlalu dalam' : undefined,
  };
}

export async function transcribeAndAlignWithGemini(
  opts: GeminiLyricsOptions
): Promise<LyricLine[]> {
  const { audioPath, durationSec, title, artist, language, userLyricsHint, apiKey } = opts;
  const codeLang: CodeLanguage = opts.codeLang || 'js';
  const primaryModel = opts.model || DEFAULT_GEMINI_MODEL;

  let referenceLyrics = userLyricsHint ? stripLrcTimestamps(userLyricsHint) : '';
  if (!referenceLyrics) {
    console.log(`[Gemini] Mencari referensi lirik resmi di LRCLIB untuk "${title}" - ${artist}...`);
    referenceLyrics = await fetchLrclibReferenceLyrics(title, artist);
    if (referenceLyrics) {
      console.log(`[Gemini] Referensi lirik LRCLIB ditemukan (${referenceLyrics.split('\n').length} baris).`);
    }
  } else {
    console.log(`[Gemini] Menggunakan lirik referensi dari input user.`);
  }

  const stat = fs.statSync(audioPath);
  const mimeType = getAudioMimeType(audioPath);

  let audioPart:
    | { inline_data: { mime_type: string; data: string } }
    | { file_data: { mime_type: string; file_uri: string } };

  if (stat.size <= 14 * 1024 * 1024) {
    const b64 = fs.readFileSync(audioPath).toString('base64');
    audioPart = {
      inline_data: {
        mime_type: mimeType,
        data: b64,
      },
    };
  } else {
    console.log(`[Gemini] File audio > 14MB, mengunggah via Gemini Files API...`);
    const fileUri = await uploadToGeminiFilesApi(audioPath, mimeType, apiKey);
    audioPart = {
      file_data: {
        mime_type: mimeType,
        file_uri: fileUri,
      },
    };
  }

  const langRule =
    language && language !== 'auto'
      ? `The song is sung in language code "${language}". Keep the exact original sung language — NEVER translate it to English.`
      : `Keep the exact original sung language — NEVER translate lyrics into another language.`;

  const codeLangExample: Record<CodeLanguage, string> = {
    js: `Genuine idiomatic JavaScript (.js) that flows like a REAL program (NOT repetitive obj.verb() calls!). Mix real JS constructs naturally across lines:
  - const hati = "Tak pernah ku mengerti";
  - if (aku.segila("ini")) {
  -   await hidup("Aku hidup untukmu");
  -   throw new Error("Aku mati tanpamu");
  - }
  - try { const sadar = "Tak pernah kusadari"; }
  - catch { console.log("Aku sebodoh ini"); }
  - return hidup("Aku hidup untukmu");
  - // Uh-oh-oh-ah`,
    ts: `Genuine idiomatic TypeScript (.ts) mixing const, if, await, try/catch, throw new Error, return, and // comments naturally.`,
    php: `Genuine idiomatic PHP/Laravel (.php) mixing $var = "...", if (...), return, throw new Exception("..."), and // comments.`,
    py: `Genuine idiomatic Python (.py) mixing variables, if/else, await, raise ValueError("..."), return, and # comments.`,
    tsx: `Clean React TSX (.tsx) mixing const, return, and readable JSX components with lyric text props.`,
  };

  const promptParts = [
    `You are a precise audio-to-lyrics alignment and idiomatic code formatting engine for a cinematic coding lyric video.`,
    `Listen carefully to the attached audio from 0.00 seconds to ${durationSec.toFixed(2)} seconds.`,
    `Song metadata: Title="${title}", Artist="${artist}".`,
    langRule,
    referenceLyrics
      ? `Below are the official full-song lyrics for reference. Note that the attached audio might only be a short clip/chorus from the middle of the song. Match ONLY the exact lines that are actually sung in this audio clip, using the exact spelling from the reference, and give their exact start/end timestamps in seconds relative to 0.00 of THIS audio file:\n---\n${referenceLyrics}\n---`
      : `Transcribe every sung lyric phrase heard in this audio clip accurately with exact start/end timestamps in seconds relative to 0.00 of THIS audio file.`,
    `For EACH lyric line, write ONE clean, authentic line of code in:\n${codeLangExample[codeLang]}`,
    `CRITICAL STYLE & READABILITY RULES for "code":`,
    `- Make the sequence of lines read like a REAL, coherent JavaScript/code function body — vary statements (const, let, if, await, try, catch, throw new Error, return, console.log, // comment). NEVER repeat the same obj.verb("...") pattern on consecutive lines!`,
    `- Keep the ACTUAL lyric words 100% intact & easy to read with normal spaces inside double quotes ("...")!`,
    `- Keep every line concise (ideally <= 42 characters) so it looks crisp and never wraps awkwardly.`,
    `- For vocalises like "Oh-oh-uh" / "Uh-oh-oh-ah", ALWAYS write a comment ("// Uh-oh-oh-ah").`,
    `- Set "indent" to 1 (top level inside function) or 2 (nested inside an if / try / block) so the indentation creates real code structure.`,
    `- Add "errorHint" (short 2-3 word emotional note in the song's language, e.g. "tak terbalas") on ONLY 1 or 2 emotional peak lines; leave empty string "" on other lines.`,
    `- Add "autocomplete" (array of 3 short 1-2 word strings, first item matching a key word in that line's string) on ONLY 1 or 2 highlight lines; leave empty array [] on other lines.`,
    `Output Rules:`,
    `1. Output strictly valid JSON matching the schema.`,
    `2. Timestamps MUST be accurate in decimal seconds (e.g. 6.75), strictly inside [0, ${durationSec.toFixed(2)}], sorted chronologically, with end > start.`,
    `3. Each line should be a complete natural singable line (2 to 7 words).`,
    `4. Do NOT include instrumental markers like [Music], [Intro], [Lirik], or translator credits.`,
  ];

  const requestBody = {
    contents: [
      {
        role: 'user',
        parts: [audioPart, { text: promptParts.join('\n') }],
      },
    ],
    generationConfig: {
      temperature: 0.15,
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          lines: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                text: { type: 'STRING' },
                start: { type: 'NUMBER' },
                end: { type: 'NUMBER' },
                code: { type: 'STRING' },
                indent: { type: 'INTEGER' },
                errorHint: { type: 'STRING' },
                autocomplete: {
                  type: 'ARRAY',
                  items: { type: 'STRING' },
                },
              },
              required: ['text', 'start', 'end', 'code', 'indent'],
            },
          },
        },
        required: ['lines'],
      },
    },
  };

  const modelCandidates = Array.from(
    new Set([primaryModel, ...FALLBACK_GEMINI_MODELS])
  );

  let res: { status: number; text: string } = { status: 0, text: '' };
  let usedModel = primaryModel;
  for (let i = 0; i < modelCandidates.length; i++) {
    usedModel = modelCandidates[i];
    console.log(`[Gemini] Menganalisis audio + menyinkronkan lirik via ${usedModel}...`);
    res = await callGeminiGenerateContent(usedModel, apiKey, requestBody);
    if (res.status >= 200 && res.status < 300) {
      break;
    }
    if (
      (res.status === 404 || res.status === 429 || res.status === 503 || res.status === 504) &&
      i < modelCandidates.length - 1
    ) {
      console.warn(
        `[Gemini] Model ${usedModel} gagal (HTTP ${res.status}), mencoba model berikutnya...`
      );
      continue;
    }
    break;
  }

  if (res.status < 200 || res.status >= 300) {
    throw new Error(`Gemini API error (${res.status}) pada ${usedModel}: ${res.text.slice(0, 300)}`);
  }

  const envelope = JSON.parse(res.text) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const rawJsonText = envelope.candidates?.[0]?.content?.parts?.[0]?.text || '';
  if (!rawJsonText) {
    throw new Error('Gemini tidak mengembalikan JSON lirik.');
  }

  const parsed = JSON.parse(rawJsonText) as {
    lines?: Array<{
      text?: string;
      start?: number;
      end?: number;
      code?: string;
      indent?: number;
      errorHint?: string;
      autocomplete?: string[];
    }>;
  };

  const rawItems = Array.isArray(parsed.lines) ? parsed.lines : [];
  const cleaned: LyricLine[] = [];

  for (let idx = 0; idx < rawItems.length; idx++) {
    const item = rawItems[idx];
    const text = cleanArtifactText(String(item.text || ''));
    if (!text || isNonLyricArtifact(text)) continue;

    const rawStart = Number(item.start);
    const rawEnd = Number(item.end);
    if (!Number.isFinite(rawStart) || !Number.isFinite(rawEnd)) continue;

    const start = Number(Math.max(0, Math.min(durationSec - 0.2, rawStart)).toFixed(3));
    const end = Number(
      Math.max(start + 0.3, Math.min(durationSec, rawEnd)).toFixed(3)
    );

    const isVocalise = detectIsVocalise(text);
    const rawCode = String(item.code || '').replace(/[\r\n]+/g, ' ').trim();
    const fallbackMeta = buildFallbackCodeLine(text, cleaned.length, rawItems.length, codeLang, isVocalise);
    const indent =
      typeof item.indent === 'number' && Number.isFinite(item.indent)
        ? Math.max(0, Math.min(3, Math.round(item.indent)))
        : fallbackMeta.indent;
    const errorHint = String(item.errorHint || '').trim() || undefined;
    const autocomplete = Array.isArray(item.autocomplete)
      ? item.autocomplete.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 3)
      : [];

    const id = `line-${cleaned.length}`;
    cleaned.push({
      id,
      parentId: id,
      fullLineText: text,
      text,
      start,
      end,
      isVocalise,
      words: buildProportionalWords(text, start, end),
      codeLine: {
        code: rawCode || fallbackMeta.code,
        indent,
        ...(errorHint ? { errorHint } : {}),
        ...(autocomplete.length >= 2 ? { autocomplete } : {}),
      },
    });
  }

  cleaned.sort((a, b) => a.start - b.start);

  // Prevent overlapping timestamps between consecutive lines
  for (let i = 0; i < cleaned.length - 1; i++) {
    if (cleaned[i].end > cleaned[i + 1].start) {
      const clampedEnd = Math.max(cleaned[i].start + 0.25, cleaned[i + 1].start - 0.03);
      cleaned[i].end = Number(clampedEnd.toFixed(3));
      cleaned[i].words = buildProportionalWords(
        cleaned[i].text,
        cleaned[i].start,
        cleaned[i].end
      );
    }
  }

  return cleaned;
}
