import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { LyricLine, PlanItem, SongConfig, SongOverrides } from '../src/types/song';

const ROOT_DIR = process.cwd();
const PLAN_PATH = path.join(ROOT_DIR, 'src', 'generated', 'plan.json');
const SONG_PATH = path.join(ROOT_DIR, 'src', 'generated', 'song.json');
const LYRICS_PATH = path.join(ROOT_DIR, 'src', 'generated', 'lyrics.json');
const OVERRIDES_PATH = path.join(ROOT_DIR, 'src', 'overrides.json');
const CHECK_DIR = path.join(ROOT_DIR, 'out', 'check');
const FPS = 30;

function main(): void {
  if (!fs.existsSync(PLAN_PATH) || !fs.existsSync(SONG_PATH)) {
    console.error('[ERROR] Missing src/generated/plan.json or song.json. Run `npm run prepare` first.');
    process.exit(1);
  }

  const plan = JSON.parse(fs.readFileSync(PLAN_PATH, 'utf-8')) as PlanItem[];
  const song = JSON.parse(fs.readFileSync(SONG_PATH, 'utf-8')) as SongConfig;
  const lyrics = fs.existsSync(LYRICS_PATH)
    ? (JSON.parse(fs.readFileSync(LYRICS_PATH, 'utf-8')) as LyricLine[])
    : [];
  const overrides = fs.existsSync(OVERRIDES_PATH)
    ? (JSON.parse(fs.readFileSync(OVERRIDES_PATH, 'utf-8')) as SongOverrides)
    : {};
  const isCodeFlow = overrides.videoStyle !== 'multiScene';
  const totalFrames = Math.max(1, Math.ceil(song.durationSec * FPS));

  fs.mkdirSync(CHECK_DIR, { recursive: true });
  for (const f of fs.readdirSync(CHECK_DIR)) {
    if (f.endsWith('.png')) {
      fs.unlinkSync(path.join(CHECK_DIR, f));
    }
  }

  const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';

  const targets: Array<{ label: string; frame: number }> = isCodeFlow
    ? (() => {
        const list: Array<{ label: string; frame: number }> = [
          { label: 'intro-header', frame: Math.min(totalFrames - 1, Math.round(1.2 * FPS)) },
        ];
        const step = Math.max(1, Math.floor(lyrics.length / 5));
        for (let i = 0; i < lyrics.length && list.length < 6; i += step) {
          const l = lyrics[i];
          const midSec = l.start + (l.end - l.start) * 0.65;
          list.push({
            label: `line-${i + 1}`,
            frame: Math.min(totalFrames - 1, Math.max(0, Math.round(midSec * FPS))),
          });
        }
        return list;
      })()
    : plan.map((item) => {
        const startFrame = Math.round(item.startSec * FPS);
        const endFrame = Math.min(
          totalFrames - 1,
          Math.max(startFrame, Math.round(item.endSec * FPS) - 1)
        );
        const midFrame = Math.min(
          totalFrames - 1,
          Math.max(0, Math.round((startFrame + endFrame) / 2))
        );
        return { label: item.sceneId, frame: midFrame };
      });

  console.log(
    `[check] Rendering ${targets.length} preview stills (mode=${isCodeFlow ? 'codeFlow' : 'multiScene'}, duration=${song.durationSec}s)...\n`
  );

  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    const num = String(i + 1).padStart(2, '0');
    const outFile = path.join(CHECK_DIR, `${num}-${t.label}.png`);
    const relOut = path.relative(ROOT_DIR, outFile).replace(/\\/g, '/');

    console.log(
      `  [${num}/${String(targets.length).padStart(2, '0')}] ${t.label.padEnd(14)} frame=${String(
        t.frame
      ).padStart(3)} (${(t.frame / FPS).toFixed(2)}s) -> ${relOut}`
    );

    execFileSync(
      npxCmd,
      [
        'remotion',
        'still',
        'src/index.ts',
        'SongVideo',
        outFile,
        `--frame=${t.frame}`,
        '--width=1080',
        '--height=1920',
        '--image-format=png',
      ],
      { stdio: 'pipe', cwd: ROOT_DIR, shell: process.platform === 'win32' }
    );
  }

  console.log(`\n[OK] Rendered ${targets.length} verification stills to out/check/`);
}

main();
