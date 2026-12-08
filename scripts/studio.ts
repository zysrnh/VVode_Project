import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';
import { URL } from 'node:url';
import { SCENE_LIBRARY } from '../src/scene-library';
import type {
  AudioAnalysis,
  CodeLanguage,
  LyricLine,
  PlanItem,
  SceneId,
  SongConfig,
  SongOverrides,
  VideoStyle,
} from '../src/types/song';
import { convertImageToJpeg } from './lib/ffmpeg';
import {
  buildFallbackCodeLine,
  getGeminiApiKey,
  getGeminiModel,
  loadDotEnv,
  maskApiKey,
  saveEnvVar,
} from './lib/gemini-lyrics';

const ROOT_DIR = process.cwd();
loadDotEnv(ROOT_DIR);
const PORT = Number(process.env.STUDIO_PORT || 3333);
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const AUDIO_DIR = path.join(PUBLIC_DIR, 'audio');
const IMG_DIR = path.join(PUBLIC_DIR, 'img');
const GENERATED_DIR = path.join(ROOT_DIR, 'src', 'generated');
const OVERRIDES_PATH = path.join(ROOT_DIR, 'src', 'overrides.json');
const TMP_DIR = path.join(ROOT_DIR, '.tmp');
const OUT_DIR = path.join(ROOT_DIR, 'out');
const CHECK_DIR = path.join(OUT_DIR, 'check');
const VIDEO_OUT_PATH = path.join(OUT_DIR, 'video.mp4');
const UI_HTML_PATH = path.join(ROOT_DIR, 'scripts', 'studio-ui.html');

function sanitizeFilenamePart(raw: string, fallback: string): string {
  const words = raw
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return fallback;
  return words
    .slice(0, 5)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join('');
}

function buildBrandedVideoFilename(): string {
  const ov = readJsonSafe<SongOverrides>(OVERRIDES_PATH, {});
  const sg = readJsonSafe<SongConfig | null>(path.join(GENERATED_DIR, 'song.json'), null);
  const title = sanitizeFilenamePart(ov.title || sg?.title || 'Untitled', 'Untitled');
  const artist = sanitizeFilenamePart(ov.artist || sg?.artist || 'Artist', 'Artist');
  const baseName = `ZYSRNH_${title}_${artist}_60fps.mp4`;
  const targetAbs = path.join(OUT_DIR, baseName);
  // If browser currently locks the exact same file on Windows, fall back cleanly with short suffix
  if (fs.existsSync(targetAbs)) {
    try {
      fs.unlinkSync(targetAbs);
    } catch {
      return `ZYSRNH_${title}_${artist}_60fps_${Date.now().toString().slice(-4)}.mp4`;
    }
  }
  return baseName;
}

function getLatestRenderedVideoPath(): string | null {
  if (!fs.existsSync(OUT_DIR)) return null;
  const candidates = fs
    .readdirSync(OUT_DIR)
    .filter((f) => /\.mp4$/i.test(f) && !f.includes('.remotion-in-progress'))
    .map((f) => {
      const full = path.join(OUT_DIR, f);
      const stat = fs.statSync(full);
      return { full, mtimeMs: stat.mtimeMs, size: stat.size };
    })
    .filter((c) => c.size > 10_000)
    .sort((a, b) => b.mtimeMs - a.mtimeMs);
  return candidates[0]?.full ?? null;
}

function cleanupOldRenders(keepPath: string): void {
  if (!fs.existsSync(OUT_DIR)) return;
  const keepResolved = path.resolve(keepPath);
  for (const f of fs.readdirSync(OUT_DIR)) {
    const full = path.join(OUT_DIR, f);
    if (path.resolve(full) === keepResolved) continue;
    if (f.includes('.remotion-in-progress') || /^render-\d+\.mp4$/i.test(f)) {
      try {
        fs.unlinkSync(full);
      } catch {
        // File might still be streamed by browser on Windows; ignore safely
      }
    }
  }
}

type JobType = 'idle' | 'prepare' | 'plan' | 'stills' | 'render' | 'auto';
type JobStatus = 'idle' | 'running' | 'done' | 'error';

interface ActiveJob {
  id: number;
  type: JobType;
  status: JobStatus;
  progress: number;
  message: string;
  logs: string[];
  startedAt: string | null;
  finishedAt: string | null;
}

let jobSeq = 0;
let runningProc: ChildProcess | null = null;
let remotionStudioProc: ChildProcess | null = null;

const job: ActiveJob = {
  id: 0,
  type: 'idle',
  status: 'idle',
  progress: 0,
  message: 'Siap menerima upload lagu & lirik.',
  logs: [],
  startedAt: null,
  finishedAt: null,
};

function appendLog(line: string): void {
  const cleaned = line.replace(/\r/g, '').trimEnd();
  if (!cleaned) return;
  job.logs.push(cleaned);
  if (job.logs.length > 300) {
    job.logs.splice(0, job.logs.length - 300);
  }
  parseProgressFromLog(cleaned);
}

function parseProgressFromLog(line: string): void {
  if (job.type === 'prepare' || job.type === 'auto') {
    if (line.includes('[1/5]')) {
      job.progress = job.type === 'auto' ? 8 : 15;
      job.message = 'Membaca metadata & cover album...';
    } else if (line.includes('[2/5]')) {
      job.progress = job.type === 'auto' ? 14 : 30;
      job.message = 'Konversi audio ke 16kHz WAV...';
    } else if (line.includes('[3/5]')) {
      job.progress = job.type === 'auto' ? 20 : 45;
      job.message = 'Analisis beat, BPM & energi audio...';
    } else if (line.includes('[4/5]')) {
      job.progress = job.type === 'auto' ? 25 : 60;
      job.message = 'Membaca & menyinkronkan lirik (Gemini Audio / LRCLIB)...';
    } else if (line.includes('[Gemini]')) {
      job.progress = job.type === 'auto' ? 32 : 75;
      job.message = line.replace(/^\[Gemini\]\s*/, '');
    } else if (line.includes('[5/5]')) {
      job.progress = job.type === 'auto' ? 40 : 90;
      job.message = 'Menyusun timeline otomatis...';
    }
  }
  if (job.type === 'render' || job.type === 'auto') {
    const renderedMatch = line.match(/Rendered\s+(\d+)\s*\/\s*(\d+)/i);
    if (renderedMatch) {
      const cur = Number(renderedMatch[1]);
      const total = Math.max(1, Number(renderedMatch[2]));
      job.progress =
        job.type === 'auto'
          ? Math.min(94, 42 + Math.round((cur / total) * 52))
          : Math.min(92, Math.round((cur / total) * 90));
      job.message = `Rendering frame ${cur}/${total}...`;
    } else if (/stitching|encoding/i.test(line)) {
      job.progress = 96;
      job.message = 'Encoding video MP4 final...';
    }
  } else if (job.type === 'stills') {
    const stillMatch = line.match(/\[(\d+)\/(\d+)\]/);
    if (stillMatch) {
      const cur = Number(stillMatch[1]);
      const total = Math.max(1, Number(stillMatch[2]));
      job.progress = Math.min(95, Math.round((cur / total) * 95));
      job.message = `Membuat preview scene ${cur}/${total}...`;
    }
  }
}

function readJsonSafe<T>(filePath: string, fallback: T): T {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
  } catch {
    return fallback;
  }
}

function writeJsonSafe(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readBodyBuffer(req: IncomingMessage, maxBytes = 80 * 1024 * 1024): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error(`Payload terlalu besar (maks ${Math.round(maxBytes / 1024 / 1024)} MB)`));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function getUploadedLyricsInfo(): { mode: 'lrc' | 'txt' | 'auto'; text: string } {
  const lrcPath = path.join(AUDIO_DIR, 'lyrics.lrc');
  const txtPath = path.join(AUDIO_DIR, 'lyrics.txt');
  if (fs.existsSync(lrcPath)) {
    return { mode: 'lrc', text: fs.readFileSync(lrcPath, 'utf-8') };
  }
  if (fs.existsSync(txtPath)) {
    const raw = fs.readFileSync(txtPath, 'utf-8');
    const nonComments = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0 && !l.startsWith('#'));
    if (nonComments.length > 0) {
      return { mode: 'txt', text: raw };
    }
  }
  return { mode: 'auto', text: '' };
}

function findCurrentAudioFilename(): string | null {
  if (!fs.existsSync(AUDIO_DIR)) return null;
  const files = fs
    .readdirSync(AUDIO_DIR)
    .filter((f) => /\.(mp3|wav|m4a|ogg)$/i.test(f))
    .map((f) => ({ name: f, mtimeMs: fs.statSync(path.join(AUDIO_DIR, f)).mtimeMs }))
    .sort((a, b) => b.mtimeMs - a.mtimeMs);
  return files[0]?.name ?? null;
}

function getCheckStills(): Array<{ name: string; url: string; mtimeMs: number }> {
  if (!fs.existsSync(CHECK_DIR)) return [];
  return fs
    .readdirSync(CHECK_DIR)
    .filter((f) => f.endsWith('.png'))
    .sort((a, b) => a.localeCompare(b))
    .map((name) => {
      const stat = fs.statSync(path.join(CHECK_DIR, name));
      return {
        name,
        url: `/media/check/${encodeURIComponent(name)}?t=${Math.round(stat.mtimeMs)}`,
        mtimeMs: stat.mtimeMs,
      };
    });
}

function getStudioState() {
  const overrides = readJsonSafe<SongOverrides>(OVERRIDES_PATH, {});
  const song = readJsonSafe<SongConfig | null>(path.join(GENERATED_DIR, 'song.json'), null);
  const lyrics = readJsonSafe<LyricLine[]>(path.join(GENERATED_DIR, 'lyrics.json'), []);
  const plan = readJsonSafe<PlanItem[]>(path.join(GENERATED_DIR, 'plan.json'), []);
  const audioAnalysis = readJsonSafe<AudioAnalysis | null>(
    path.join(GENERATED_DIR, 'audio.json'),
    null
  );

  const audioFilename = findCurrentAudioFilename();
  const coverPath = path.join(IMG_DIR, 'cover.jpg');
  const coverExists = fs.existsSync(coverPath);
  const coverMtime = coverExists ? Math.round(fs.statSync(coverPath).mtimeMs) : 0;

  const latestVideoPath = getLatestRenderedVideoPath();
  const videoStat = latestVideoPath && fs.existsSync(latestVideoPath) ? fs.statSync(latestVideoPath) : null;

  const whisperDir = path.join(ROOT_DIR, 'whisper.cpp');
  const whisperModels = fs.existsSync(whisperDir)
    ? fs
        .readdirSync(whisperDir)
        .filter(
          (f) =>
            /^ggml-.+\.bin$/i.test(f) &&
            fs.statSync(path.join(whisperDir, f)).size > 50_000_000
        )
    : [];

  const geminiKey = getGeminiApiKey(ROOT_DIR);
  const geminiModel = getGeminiModel(ROOT_DIR);

  return {
    overrides,
    song,
    lyrics,
    plan,
    audioAnalysis: audioAnalysis
      ? {
          bpm: audioAnalysis.bpm,
          beatsCount: audioAnalysis.beats.length,
          fps: audioAnalysis.fps,
          synthetic: Boolean(audioAnalysis.synthetic),
        }
      : null,
    audioFilename,
    coverUrl: coverExists ? `/media/cover?t=${coverMtime}` : null,
    uploadedLyrics: getUploadedLyricsInfo(),
    video: videoStat
      ? {
          exists: true,
          sizeBytes: videoStat.size,
          updatedAt: videoStat.mtime.toISOString(),
          url: `/media/video?t=${Math.round(videoStat.mtimeMs)}`,
        }
      : { exists: false, sizeBytes: 0, updatedAt: null, url: null },
    stills: getCheckStills(),
    sceneLibrary: SCENE_LIBRARY,
    whisperModels,
    gemini: {
      configured: geminiKey.length > 0,
      maskedKey: maskApiKey(geminiKey),
      model: geminiModel,
    },
    remotionStudioRunning: Boolean(remotionStudioProc && !remotionStudioProc.killed),
    job,
  };
}

function startBackgroundJob(
  type: JobType,
  initialMessage: string,
  command: string,
  args: string[],
  onSuccess?: () => void
): boolean {
  if (job.status === 'running') {
    return false;
  }

  jobSeq += 1;
  job.id = jobSeq;
  job.type = type;
  job.status = 'running';
  job.progress = 5;
  job.message = initialMessage;
  job.logs = [`> ${command} ${args.join(' ')}`];
  job.startedAt = new Date().toISOString();
  job.finishedAt = null;

  const proc = spawn(command, args, {
    cwd: ROOT_DIR,
    shell: process.platform === 'win32',
    env: { ...process.env, FORCE_COLOR: '0' },
  });
  runningProc = proc;

  let stdoutBuf = '';
  let stderrBuf = '';

  proc.stdout.on('data', (chunk: Buffer) => {
    stdoutBuf += chunk.toString('utf-8');
    const lines = stdoutBuf.split('\n');
    stdoutBuf = lines.pop() ?? '';
    for (const l of lines) appendLog(l);
  });

  proc.stderr.on('data', (chunk: Buffer) => {
    stderrBuf += chunk.toString('utf-8');
    const lines = stderrBuf.split('\n');
    stderrBuf = lines.pop() ?? '';
    for (const l of lines) appendLog(l);
  });

  proc.on('close', (code) => {
    if (stdoutBuf.trim()) appendLog(stdoutBuf);
    if (stderrBuf.trim()) appendLog(stderrBuf);
    runningProc = null;
    job.finishedAt = new Date().toISOString();
    if (code === 0) {
      if (onSuccess) {
        try {
          onSuccess();
        } catch {
          // ignore post-hook error
        }
      }
      job.status = 'done';
      job.progress = 100;
      if (type === 'prepare') job.message = 'ML selesai membaca lagu, lirik & menyusun kode!';
      else if (type === 'plan') job.message = 'Timeline berhasil diperbarui!';
      else if (type === 'stills') job.message = 'Preview frame berhasil dibuat!';
      else if (type === 'render' || type === 'auto')
        job.message = 'Video MP4 selesai dibuat! Langsung play & download.';
    } else {
      job.status = 'error';
      job.message = `Proses ${type} gagal (exit code ${code ?? 'unknown'}). Cek log di bawah.`;
    }
  });

  proc.on('error', (err) => {
    appendLog(`[ERROR] ${err.message}`);
    runningProc = null;
    job.status = 'error';
    job.finishedAt = new Date().toISOString();
    job.message = `Gagal menjalankan perintah: ${err.message}`;
  });

  return true;
}

function serveFileWithRange(
  req: IncomingMessage,
  res: ServerResponse,
  filePath: string,
  contentType: string,
  downloadName?: string
): void {
  if (!fs.existsSync(filePath)) {
    res.writeHead(404);
    res.end('File not found');
    return;
  }

  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const range = req.headers.range;

  const baseHeaders: Record<string, string | number> = {
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-store',
  };
  if (downloadName) {
    baseHeaders['Content-Disposition'] = `attachment; filename="${downloadName}"`;
  }

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
    const safeStart = Number.isFinite(start) ? Math.max(0, start) : 0;
    const safeEnd = Number.isFinite(end) ? Math.min(fileSize - 1, end) : fileSize - 1;
    const chunkSize = safeEnd - safeStart + 1;

    res.writeHead(206, {
      ...baseHeaders,
      'Content-Range': `bytes ${safeStart}-${safeEnd}/${fileSize}`,
      'Content-Length': chunkSize,
    });
    fs.createReadStream(filePath, { start: safeStart, end: safeEnd }).pipe(res);
    return;
  }

  res.writeHead(200, {
    ...baseHeaders,
    'Content-Length': fileSize,
  });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url || '/', `http://localhost:${PORT}`);
    const pathname = reqUrl.pathname;
    const method = req.method || 'GET';

    // Serve Studio HTML UI
    if (method === 'GET' && pathname === '/') {
      const html = fs.readFileSync(UI_HTML_PATH, 'utf-8');
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(html);
      return;
    }

    // GET current studio state
    if (method === 'GET' && pathname === '/api/state') {
      sendJson(res, 200, getStudioState());
      return;
    }

    // GET job status only (fast polling)
    if (method === 'GET' && pathname === '/api/job') {
      sendJson(res, 200, job);
      return;
    }

    // POST save Gemini API Key & model into local .env
    if (method === 'POST' && pathname === '/api/gemini-key') {
      const buf = await readBodyBuffer(req, 1024 * 1024);
      const body = JSON.parse(buf.toString('utf-8')) as {
        apiKey?: string;
        model?: string;
      };
      if (typeof body.apiKey === 'string') {
        saveEnvVar(ROOT_DIR, 'GEMINI_API_KEY', body.apiKey.trim());
      }
      if (typeof body.model === 'string' && body.model.trim()) {
        saveEnvVar(ROOT_DIR, 'GEMINI_MODEL', body.model.trim());
      }
      const keyNow = getGeminiApiKey(ROOT_DIR);
      sendJson(res, 200, {
        ok: true,
        configured: keyNow.length > 0,
        maskedKey: maskApiKey(keyNow),
        model: getGeminiModel(ROOT_DIR),
      });
      return;
    }

    // GET fetch lyrics from LRCLIB (free public synced lyrics DB)
    if (method === 'GET' && pathname === '/api/fetch-lyrics') {
      const title = (reqUrl.searchParams.get('title') || '').trim();
      const artist = (reqUrl.searchParams.get('artist') || '').trim();
      if (!title && !artist) {
        sendJson(res, 400, { error: 'Isi Judul Lagu atau Nama Artis terlebih dahulu.' });
        return;
      }

      const query = encodeURIComponent(`${artist} ${title}`.trim());
      const lrcResp = await fetch(`https://lrclib.net/api/search?q=${query}`, {
        headers: { 'User-Agent': 'VideoVodeStudio/1.0' },
      });
      if (!lrcResp.ok) {
        sendJson(res, 502, { error: `LRCLIB error (${lrcResp.status})` });
        return;
      }

      const results = (await lrcResp.json()) as Array<{
        trackName?: string;
        artistName?: string;
        duration?: number;
        syncedLyrics?: string | null;
        plainLyrics?: string | null;
      }>;

      if (!Array.isArray(results) || results.length === 0) {
        sendJson(res, 404, { error: 'Lirik tidak ditemukan di database LRCLIB.' });
        return;
      }

      // Prefer entry with syncedLyrics, otherwise plainLyrics
      const best =
        results.find((r) => r.syncedLyrics && r.syncedLyrics.trim().length > 0) ||
        results.find((r) => r.plainLyrics && r.plainLyrics.trim().length > 0) ||
        results[0];

      sendJson(res, 200, {
        ok: true,
        trackName: best.trackName || title,
        artistName: best.artistName || artist,
        duration: best.duration || 0,
        syncedLyrics: best.syncedLyrics || '',
        plainLyrics: best.plainLyrics || '',
      });
      return;
    }

    // POST raw file upload (?kind=audio|cover&name=...)
    if (method === 'POST' && pathname === '/api/upload-file') {
      const kind = reqUrl.searchParams.get('kind');
      const rawName = path.basename(reqUrl.searchParams.get('name') || 'upload');
      const ext = path.extname(rawName).toLowerCase();
      const buf = await readBodyBuffer(req);

      if (buf.length === 0) {
        sendJson(res, 400, { error: 'File kosong.' });
        return;
      }

      if (kind === 'audio') {
        if (!['.mp3', '.wav', '.m4a', '.ogg'].includes(ext)) {
          sendJson(res, 400, { error: 'Format audio harus .mp3, .wav, .m4a, atau .ogg' });
          return;
        }
        fs.mkdirSync(AUDIO_DIR, { recursive: true });

        // Save with unique timestamp prefix so Windows <audio> file locks NEVER cause EPERM
        const cleanBase = path
          .basename(rawName, ext)
          .replace(/[^a-zA-Z0-9._\- ]/g, '_')
          .trim() || 'song';
        const safeName = `${Date.now()}-${cleanBase}${ext}`;
        const target = path.join(AUDIO_DIR, safeName);
        fs.writeFileSync(target, buf);

        // Best-effort cleanup of older audio files (ignore EPERM if browser still streams old track)
        for (const f of fs.readdirSync(AUDIO_DIR)) {
          if (f === safeName) continue;
          if (/\.(mp3|wav|m4a|ogg)$/i.test(f)) {
            try {
              fs.unlinkSync(path.join(AUDIO_DIR, f));
            } catch {
              // Locked by browser on Windows; newest mtimeMs always wins anyway
            }
          }
        }

        // Clear previous song's lyrics files so old lyrics never leak into the new song
        const oldLrc = path.join(AUDIO_DIR, 'lyrics.lrc');
        const oldTxt = path.join(AUDIO_DIR, 'lyrics.txt');
        if (fs.existsSync(oldLrc)) {
          try {
            fs.unlinkSync(oldLrc);
          } catch {
            // ignore
          }
        }
        try {
          fs.writeFileSync(oldTxt, '# Kosong — siap untuk lagu baru\n', 'utf-8');
        } catch {
          // ignore
        }

        // Extract ID3 title/artist (or clean filename) and reset overrides for the new track
        let detectedTitle = '';
        let detectedArtist = '';
        try {
          const { parseBuffer } = await import('music-metadata');
          const meta = await parseBuffer(buf);
          detectedTitle = meta.common.title?.trim() || '';
          detectedArtist = meta.common.artist?.trim() || '';
        } catch {
          // fallback to filename
        }

        if (!detectedTitle) {
          const humanName = path
            .basename(rawName, ext)
            .replace(/[_]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
          const dashParts = humanName.split(/\s+-\s+/);
          if (dashParts.length >= 2) {
            detectedArtist = detectedArtist || dashParts[0].trim();
            detectedTitle = dashParts.slice(1).join(' - ').trim();
          } else {
            detectedTitle = humanName || 'Untitled';
          }
        }

        const overrides = readJsonSafe<SongOverrides>(OVERRIDES_PATH, {});
        overrides.title = detectedTitle || null;
        overrides.artist = detectedArtist || null;
        overrides.clipStartSec = 0;
        writeJsonSafe(OVERRIDES_PATH, overrides);

        // Clear stale Whisper / WAV cache for the new track
        for (const tmpName of ['whisper-words.json', 'audio-16k.wav', 'audio-vocal-16k.wav']) {
          const p = path.join(TMP_DIR, tmpName);
          if (fs.existsSync(p)) {
            try {
              fs.unlinkSync(p);
            } catch {
              // ignore
            }
          }
        }

        sendJson(res, 200, {
          ok: true,
          filename: safeName,
          displayName: rawName,
          title: detectedTitle,
          artist: detectedArtist,
          sizeBytes: buf.length,
        });
        return;
      }

      if (kind === 'cover') {
        if (!['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
          sendJson(res, 400, { error: 'Format cover harus .jpg, .png, atau .webp' });
          return;
        }
        fs.mkdirSync(IMG_DIR, { recursive: true });
        fs.mkdirSync(TMP_DIR, { recursive: true });
        const rawCoverTmp = path.join(TMP_DIR, `uploaded-cover${ext}`);
        const coverOut = path.join(IMG_DIR, 'cover.jpg');
        fs.writeFileSync(rawCoverTmp, buf);

        if (!convertImageToJpeg(rawCoverTmp, coverOut, ROOT_DIR)) {
          fs.copyFileSync(rawCoverTmp, coverOut);
        }

        // Persist coverPath in overrides.json so prepare.ts keeps it
        const overrides = readJsonSafe<SongOverrides>(OVERRIDES_PATH, {});
        overrides.coverPath = 'public/img/cover.jpg';
        writeJsonSafe(OVERRIDES_PATH, overrides);

        sendJson(res, 200, { ok: true, coverUrl: `/media/cover?t=${Date.now()}` });
        return;
      }

      sendJson(res, 400, { error: 'Parameter kind harus audio atau cover.' });
      return;
    }

    // POST save metadata, lyrics text, and overrides
    if (method === 'POST' && pathname === '/api/config') {
      const buf = await readBodyBuffer(req, 5 * 1024 * 1024);
      const body = JSON.parse(buf.toString('utf-8')) as {
        title?: string;
        artist?: string;
        language?: string;
        videoStyle?: VideoStyle;
        codeLang?: CodeLanguage;
        clipStartSec?: number;
        lyricsText?: string;
        dropScenes?: SceneId[];
        clearCoverOverride?: boolean;
      };

      const overrides = readJsonSafe<SongOverrides>(OVERRIDES_PATH, {});
      if (typeof body.title === 'string') {
        overrides.title = body.title.trim() || null;
      }
      if (typeof body.artist === 'string') {
        overrides.artist = body.artist.trim() || null;
      }
      if (typeof body.language === 'string') {
        overrides.language = body.language.trim() || 'id';
      }
      if (body.videoStyle === 'codeFlow' || body.videoStyle === 'multiScene') {
        overrides.videoStyle = body.videoStyle;
      }
      if (
        body.codeLang === 'js' ||
        body.codeLang === 'ts' ||
        body.codeLang === 'php' ||
        body.codeLang === 'py' ||
        body.codeLang === 'tsx'
      ) {
        overrides.codeLang = body.codeLang;
      }
      if (typeof body.clipStartSec === 'number' && Number.isFinite(body.clipStartSec)) {
        overrides.clipStartSec = Math.max(0, body.clipStartSec);
      }
      if (Array.isArray(body.dropScenes)) {
        overrides.dropScenes = body.dropScenes;
      }
      if (body.clearCoverOverride) {
        overrides.coverPath = null;
      }
      writeJsonSafe(OVERRIDES_PATH, overrides);

      // Handle lyrics text (auto-detect LRC vs plain text vs auto Whisper)
      if (typeof body.lyricsText === 'string') {
        fs.mkdirSync(AUDIO_DIR, { recursive: true });
        const lrcPath = path.join(AUDIO_DIR, 'lyrics.lrc');
        const txtPath = path.join(AUDIO_DIR, 'lyrics.txt');
        const trimmed = body.lyricsText.trim();

        const hasLrcTimestamps = /\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\]/.test(trimmed);
        if (!trimmed) {
          if (fs.existsSync(lrcPath)) fs.unlinkSync(lrcPath);
          fs.writeFileSync(txtPath, '# Kosong — Whisper ML akan transkrip otomatis\n', 'utf-8');
        } else if (hasLrcTimestamps) {
          fs.writeFileSync(lrcPath, trimmed + '\n', 'utf-8');
          if (fs.existsSync(txtPath)) {
            fs.writeFileSync(txtPath, '# Menggunakan lyrics.lrc\n', 'utf-8');
          }
        } else {
          if (fs.existsSync(lrcPath)) fs.unlinkSync(lrcPath);
          fs.writeFileSync(txtPath, trimmed + '\n', 'utf-8');
        }
        // Clear stale Whisper cache whenever lyrics or language config is updated
        const cachePath = path.join(TMP_DIR, 'whisper-words.json');
        if (fs.existsSync(cachePath)) {
          try {
            fs.unlinkSync(cachePath);
          } catch {
            // ignore
          }
        }
      }

      sendJson(res, 200, { ok: true, overrides });
      return;
    }

    // POST save manually edited ML lyrics & re-plan immediately
    if (method === 'POST' && pathname === '/api/lyrics') {
      const buf = await readBodyBuffer(req, 5 * 1024 * 1024);
      const body = JSON.parse(buf.toString('utf-8')) as {
        lyrics: Array<{
          id?: string;
          text: string;
          start: number;
          end: number;
          code?: string;
          indent?: number;
          errorHint?: string;
          autocomplete?: string[];
        }>;
      };

      if (!Array.isArray(body.lyrics)) {
        sendJson(res, 400, { error: 'Format lyrics harus array.' });
        return;
      }

      const overridesNow = readJsonSafe<SongOverrides>(OVERRIDES_PATH, {});
      const codeLangNow: CodeLanguage = overridesNow.codeLang || 'js';

      const normalized: LyricLine[] = body.lyrics
        .map((item, idx) => {
          const text = String(item.text || '').trim();
          const start = Math.max(0, Number(item.start) || 0);
          const end = Math.max(start + 0.25, Number(item.end) || start + 1.5);
          const tokens = text.split(/\s+/).filter(Boolean);
          const span = Math.max(0.25, end - start);
          const weights = tokens.map((t) => Math.max(1, t.length));
          const sumW = weights.reduce((a, b) => a + b, 0) || 1;
          let cursor = start;
          const words = tokens.map((tok, wIdx) => {
            const dur = (weights[wIdx] / sumW) * span;
            const ws = Number(cursor.toFixed(3));
            const we = Number((wIdx === tokens.length - 1 ? end : cursor + dur).toFixed(3));
            cursor += dur;
            return { text: tok, start: ws, end: Math.max(ws + 0.05, we) };
          });
          const id = item.id || `p-${idx}`;
          const fallbackCode = buildFallbackCodeLine(
            text,
            idx,
            body.lyrics.length,
            codeLangNow,
            false
          );
          const customCode = String(item.code || '').trim();
          return {
            id,
            parentId: id,
            fullLineText: text,
            text,
            start: Number(start.toFixed(3)),
            end: Number(end.toFixed(3)),
            isVocalise: false,
            words,
            codeLine: {
              code: customCode || fallbackCode.code,
              indent:
                typeof item.indent === 'number' && Number.isFinite(item.indent)
                  ? item.indent
                  : fallbackCode.indent,
              ...(item.errorHint ? { errorHint: item.errorHint } : {}),
              ...(Array.isArray(item.autocomplete) && item.autocomplete.length >= 2
                ? { autocomplete: item.autocomplete }
                : {}),
            },
          };
        })
        .filter((l) => l.text.length > 0)
        .sort((a, b) => a.start - b.start);

      writeJsonSafe(path.join(GENERATED_DIR, 'lyrics.json'), normalized);

      const started = startBackgroundJob(
        'plan',
        'Menyusun ulang timeline scene berdasarkan lirik yang diedit...',
        'npm',
        ['run', 'prepare:plan-only']
      );
      sendJson(res, 200, { ok: true, count: normalized.length, replanning: started });
      return;
    }

    // POST trigger full ML prepare pipeline
    if (method === 'POST' && pathname === '/api/prepare') {
      const started = startBackgroundJob(
        'prepare',
        'Memulai pipeline ML (analisis beat + Whisper alignment + scene planner)...',
        'npm',
        ['run', 'prepare']
      );
      if (!started) {
        sendJson(res, 409, { error: 'Masih ada proses yang sedang berjalan.' });
        return;
      }
      sendJson(res, 202, { ok: true, job });
      return;
    }

    // POST trigger quick plan-only update
    if (method === 'POST' && pathname === '/api/replan') {
      const started = startBackgroundJob(
        'plan',
        'Menyusun ulang urutan & durasi scene...',
        'npm',
        ['run', 'prepare:plan-only']
      );
      if (!started) {
        sendJson(res, 409, { error: 'Masih ada proses yang sedang berjalan.' });
        return;
      }
      sendJson(res, 202, { ok: true, job });
      return;
    }

    // POST render mid-scene preview stills
    if (method === 'POST' && pathname === '/api/stills') {
      const started = startBackgroundJob(
        'stills',
        'Merender thumbnail preview tiap scene...',
        'npm',
        ['run', 'check']
      );
      if (!started) {
        sendJson(res, 409, { error: 'Masih ada proses yang sedang berjalan.' });
        return;
      }
      sendJson(res, 202, { ok: true, job });
      return;
    }

    // POST 1-Click Auto Generate: Prepare ML + Render MP4 automatically
    if (method === 'POST' && pathname === '/api/auto-generate') {
      fs.mkdirSync(OUT_DIR, { recursive: true });
      const fileName = buildBrandedVideoFilename();
      const uniqueRelOut = `out/${fileName}`;
      const uniqueAbsOut = path.join(ROOT_DIR, uniqueRelOut);
      const chainCmd =
        `npm run prepare && npx remotion render src/index.ts SongVideo ${uniqueRelOut} --codec=h264 --crf=15 --pixel-format=yuv420p --audio-bitrate=320k --width=1080 --height=1920`;
      const started = startBackgroundJob(
        'auto',
        '1-Klik Auto Generate: Membaca lagu dengan ML lalu langsung render MP4...',
        chainCmd,
        [],
        () => {
          cleanupOldRenders(uniqueAbsOut);
        }
      );
      if (!started) {
        sendJson(res, 409, { error: 'Masih ada proses yang sedang berjalan.' });
        return;
      }
      sendJson(res, 202, { ok: true, job });
      return;
    }

    // POST render final MP4 video with clean ZYSRNH_<Title>_<Artist>_60fps.mp4 naming
    if (method === 'POST' && pathname === '/api/render') {
      fs.mkdirSync(OUT_DIR, { recursive: true });
      const fileName = buildBrandedVideoFilename();
      const uniqueRelOut = `out/${fileName}`;
      const uniqueAbsOut = path.join(ROOT_DIR, uniqueRelOut);
      const started = startBackgroundJob(
        'render',
        `Merender ${fileName} (1080x1920 60fps H.264)...`,
        'npx',
        [
          'remotion',
          'render',
          'src/index.ts',
          'SongVideo',
          uniqueRelOut,
          '--codec=h264',
          '--crf=15',
          '--pixel-format=yuv420p',
          '--audio-bitrate=320k',
          '--width=1080',
          '--height=1920',
        ],
        () => {
          cleanupOldRenders(uniqueAbsOut);
        }
      );
      if (!started) {
        sendJson(res, 409, { error: 'Masih ada proses yang sedang berjalan.' });
        return;
      }
      sendJson(res, 202, { ok: true, job });
      return;
    }

    // POST cancel active job
    if (method === 'POST' && pathname === '/api/cancel') {
      if (runningProc && !runningProc.killed) {
        runningProc.kill();
        runningProc = null;
        job.status = 'error';
        job.message = 'Proses dibatalkan oleh pengguna.';
        job.finishedAt = new Date().toISOString();
      }
      sendJson(res, 200, { ok: true, job });
      return;
    }

    // POST launch Remotion Studio on port 3000 for interactive frame preview
    if (method === 'POST' && pathname === '/api/open-remotion-studio') {
      if (!remotionStudioProc || remotionStudioProc.killed) {
        remotionStudioProc = spawn('npm', ['run', 'dev'], {
          cwd: ROOT_DIR,
          shell: process.platform === 'win32',
          stdio: 'ignore',
        });
        remotionStudioProc.on('exit', () => {
          remotionStudioProc = null;
        });
      }
      sendJson(res, 200, { ok: true, url: 'http://localhost:3000' });
      return;
    }

    // Media endpoints
    if (method === 'GET' && pathname === '/media/cover') {
      serveFileWithRange(req, res, path.join(IMG_DIR, 'cover.jpg'), 'image/jpeg');
      return;
    }

    if (method === 'GET' && pathname === '/media/video') {
      const dl = reqUrl.searchParams.get('download') === '1';
      const targetVideo = getLatestRenderedVideoPath() || VIDEO_OUT_PATH;
      serveFileWithRange(
        req,
        res,
        targetVideo,
        'video/mp4',
        dl ? path.basename(targetVideo) : undefined
      );
      return;
    }

    if (method === 'GET' && pathname === '/media/audio') {
      const audioName = findCurrentAudioFilename();
      if (!audioName) {
        res.writeHead(404);
        res.end('No audio');
        return;
      }
      const ext = path.extname(audioName).toLowerCase();
      const mime =
        ext === '.wav'
          ? 'audio/wav'
          : ext === '.ogg'
            ? 'audio/ogg'
            : ext === '.m4a'
              ? 'audio/mp4'
              : 'audio/mpeg';
      serveFileWithRange(req, res, path.join(AUDIO_DIR, audioName), mime);
      return;
    }

    if (method === 'GET' && pathname.startsWith('/media/check/')) {
      const fileName = path.basename(decodeURIComponent(pathname.replace('/media/check/', '')));
      if (!fileName.endsWith('.png')) {
        res.writeHead(400);
        res.end('Invalid image');
        return;
      }
      serveFileWithRange(req, res, path.join(CHECK_DIR, fileName), 'image/png');
      return;
    }

    res.writeHead(404);
    res.end('Not Found');
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    sendJson(res, 500, { error: message });
  }
});

server.listen(PORT, () => {
  console.log(`\n=======================================================`);
  console.log(`  VideoVode Studio aktif di: http://localhost:${PORT}`);
  console.log(`  Upload lagu + cover + lirik -> ML -> Render MP4`);
  console.log(`=======================================================\n`);
});
