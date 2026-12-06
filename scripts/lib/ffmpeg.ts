import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

let cachedFfmpegPath: string | null | undefined = undefined;

export function resolveFfmpegPath(rootDir = process.cwd()): string | null {
  if (cachedFfmpegPath !== undefined) return cachedFfmpegPath;

  // 1. Check PATH
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    cachedFfmpegPath = 'ffmpeg';
    return cachedFfmpegPath;
  } catch {
    // not in PATH, check Remotion bundled compositor binaries
  }

  // 2. Check node_modules/@remotion/compositor-*
  const remotionDir = path.join(rootDir, 'node_modules', '@remotion');
  if (fs.existsSync(remotionDir)) {
    const entries = fs.readdirSync(remotionDir);
    for (const entry of entries) {
      if (!entry.startsWith('compositor-')) continue;
      const exeName = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
      const candidate = path.join(remotionDir, entry, exeName);
      if (fs.existsSync(candidate)) {
        try {
          execFileSync(candidate, ['-version'], { stdio: 'ignore' });
          cachedFfmpegPath = candidate;
          return cachedFfmpegPath;
        } catch {
          // keep looking
        }
      }
    }
  }

  cachedFfmpegPath = null;
  return null;
}

export function convertTo16kMonoWav(
  inputPath: string,
  wavOutputPath: string,
  rootDir = process.cwd()
): boolean {
  const ffmpeg = resolveFfmpegPath(rootDir);
  if (!ffmpeg) {
    console.warn('[WARN] ffmpeg not found in PATH or node_modules/@remotion/compositor-*.');
    return false;
  }

  fs.mkdirSync(path.dirname(wavOutputPath), { recursive: true });
  execFileSync(
    ffmpeg,
    ['-y', '-i', inputPath, '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', wavOutputPath],
    { stdio: 'pipe' }
  );
  return true;
}

function applyVocalBandpassToWav(wavPath: string): void {
  const buf = fs.readFileSync(wavPath);
  if (buf.length <= 44) return;

  // Locate fmt sampleRate and data chunk
  let offset = 12;
  let sampleRate = 16000;
  let dataOffset = 44;
  let dataSize = buf.length - 44;

  while (offset + 8 <= buf.length) {
    const chunkId = buf.toString('ascii', offset, offset + 4);
    const chunkSize = buf.readUInt32LE(offset + 4);
    if (chunkId === 'fmt ') {
      sampleRate = buf.readUInt32LE(offset + 12) || 16000;
    } else if (chunkId === 'data') {
      dataOffset = offset + 8;
      dataSize = Math.min(chunkSize, buf.length - dataOffset);
      break;
    }
    offset += 8 + chunkSize;
  }

  const count = Math.floor(dataSize / 2);
  if (count <= 0) return;

  const samples = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    samples[i] = buf.readInt16LE(dataOffset + i * 2) / 32768;
  }

  // 2nd-order Butterworth High-Pass @ 180Hz (cuts bass & kick drum rumble)
  const runBiquad = (
    input: Float32Array,
    b0: number,
    b1: number,
    b2: number,
    a1: number,
    a2: number
  ): Float32Array => {
    const out = new Float32Array(input.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < input.length; i++) {
      const x0 = input[i];
      const y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      out[i] = y0;
      x2 = x1;
      x1 = x0;
      y2 = y1;
      y1 = y0;
    }
    return out;
  };

  const makeHighpass = (fc: number, fsRate: number) => {
    const w0 = (2 * Math.PI * fc) / fsRate;
    const cosW = Math.cos(w0);
    const alpha = Math.sin(w0) / Math.SQRT2;
    const a0 = 1 + alpha;
    return {
      b0: (1 + cosW) / 2 / a0,
      b1: -(1 + cosW) / a0,
      b2: (1 + cosW) / 2 / a0,
      a1: (-2 * cosW) / a0,
      a2: (1 - alpha) / a0,
    };
  };

  const makeLowpass = (fc: number, fsRate: number) => {
    const w0 = (2 * Math.PI * fc) / fsRate;
    const cosW = Math.cos(w0);
    const alpha = Math.sin(w0) / Math.SQRT2;
    const a0 = 1 + alpha;
    return {
      b0: (1 - cosW) / 2 / a0,
      b1: (1 - cosW) / a0,
      b2: (1 - cosW) / 2 / a0,
      a1: (-2 * cosW) / a0,
      a2: (1 - alpha) / a0,
    };
  };

  const hp = makeHighpass(180, sampleRate);
  const lp = makeLowpass(3800, sampleRate);
  let filtered = runBiquad(samples, hp.b0, hp.b1, hp.b2, hp.a1, hp.a2);
  filtered = runBiquad(filtered, lp.b0, lp.b1, lp.b2, lp.a1, lp.a2);

  // Peak normalize to 0.92 for clear Whisper speech/singing detection
  let peak = 0.0001;
  for (let i = 0; i < filtered.length; i++) {
    const a = Math.abs(filtered[i]);
    if (a > peak) peak = a;
  }
  const gain = Math.min(6, 0.92 / peak);

  const outBuf = Buffer.from(buf);
  for (let i = 0; i < filtered.length; i++) {
    const v = Math.max(-1, Math.min(1, filtered[i] * gain));
    outBuf.writeInt16LE(Math.round(v * 32767), dataOffset + i * 2);
  }
  fs.writeFileSync(wavPath, outBuf);
}

export function convertToVocalFocus16kMonoWav(
  inputPath: string,
  wavOutputPath: string,
  rootDir = process.cwd()
): boolean {
  const ok = convertTo16kMonoWav(inputPath, wavOutputPath, rootDir);
  if (!ok) return false;
  try {
    applyVocalBandpassToWav(wavOutputPath);
  } catch (err) {
    console.warn('[WARN] Pure-TS vocal bandpass skipped:', err);
  }
  return true;
}

export function probeDurationWithFfmpeg(
  inputPath: string,
  rootDir = process.cwd()
): number | null {
  const ffmpeg = resolveFfmpegPath(rootDir);
  if (!ffmpeg) return null;

  try {
    execFileSync(ffmpeg, ['-i', inputPath], { stdio: 'pipe' });
  } catch (err: unknown) {
    const stderr =
      typeof err === 'object' && err !== null && 'stderr' in err
        ? String((err as { stderr?: Buffer | string }).stderr ?? '')
        : '';
    const m = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
    if (m) {
      const hours = Number(m[1]);
      const mins = Number(m[2]);
      const secs = Number(m[3]);
      const total = hours * 3600 + mins * 60 + secs;
      if (Number.isFinite(total) && total > 0) {
        return Number(total.toFixed(3));
      }
    }
  }
  return null;
}

export function convertImageToJpeg(
  inputPath: string,
  outputJpgPath: string,
  rootDir = process.cwd()
): boolean {
  const ffmpeg = resolveFfmpegPath(rootDir);
  if (!ffmpeg) return false;
  try {
    fs.mkdirSync(path.dirname(outputJpgPath), { recursive: true });
    execFileSync(
      ffmpeg,
      ['-y', '-i', inputPath, '-frames:v', '1', '-q:v', '2', outputJpgPath],
      { stdio: 'pipe' }
    );
    return fs.existsSync(outputJpgPath);
  } catch {
    return false;
  }
}
