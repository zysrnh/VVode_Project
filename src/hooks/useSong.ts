import { useMemo } from 'react';
import { staticFile } from 'remotion';
import overridesJson from '../overrides.json';
import type {
  AudioAnalysis,
  CodeLanguage,
  FakeUiMetadata,
  LyricLine,
  PlanItem,
  ResolvedTheme,
  SongConfig,
  SongOverrides,
  VideoStyle,
} from '../types/song';

export interface SongHookValue {
  ready: boolean;
  title: string;
  artist: string;
  cover: string;
  durationSec: number;
  lyrics: LyricLine[];
  scenes: PlanItem[];
  energy: (frame: number) => number;
  beats: number[];
  beatPulse: (frame: number) => number;
  audioUrl: string | null;
  bpm: number;
  fps: number;
  theme: ResolvedTheme;
  fakeUi: FakeUiMetadata;
  overrides: SongOverrides;
  videoStyle: VideoStyle;
  codeLang: CodeLanguage;
}

const DEFAULT_THEME: ResolvedTheme = {
  bg: '#07070b',
  text: '#ffffff',
  blue: '#0a84ff',
  red: '#e5484d',
  yellow: '#ffd60a',
};

const EMPTY_FAKE_UI: FakeUiMetadata = {
  chatTimestamp: 'Today 2:46 AM',
  chatContact: 'You',
  notesTime: '02:46',
  calendarMonthYear: 'December 2026',
  calendarMonthIndex: 11,
  calendarYear: 2026,
  calendarDay: 5,
  lockscreenDate: 'Saturday, December 5',
  lockscreenTime: '12:00',
};

const EMPTY_SONG: SongConfig = {
  title: 'Untitled',
  artist: 'Unknown Artist',
  durationSec: 30,
  audioSrc: '',
  coverSrc: 'img/cover.jpg',
  hasCover: false,
  preparedAt: '',
  fakeUi: EMPTY_FAKE_UI,
};

const EMPTY_ANALYSIS: AudioAnalysis = {
  bpm: 120,
  beats: [],
  perSecondEnergy: [],
  perFrameEnergy: [],
  fps: 30,
};

function loadGeneratedJsonFiles(): {
  song: SongConfig | null;
  lyrics: LyricLine[] | null;
  audio: AudioAnalysis | null;
  plan: PlanItem[] | null;
} {
  try {
    const ctx = require.context('../generated', false, /\.json$/);
    const keys = ctx.keys();
    const read = <T,>(name: string): T | null => {
      const match = keys.find((k: string) => k === `./${name}` || k.endsWith(`/${name}`));
      return match ? ctx<T>(match) : null;
    };

    return {
      song: read<SongConfig>('song.json'),
      lyrics: read<LyricLine[]>('lyrics.json'),
      audio: read<AudioAnalysis>('audio.json') ?? read<AudioAnalysis>('audio-analysis.json'),
      plan: read<PlanItem[]>('plan.json'),
    };
  } catch {
    return { song: null, lyrics: null, audio: null, plan: null };
  }
}

export function getSongDataSync(): SongHookValue {
  const { song, lyrics, audio, plan } = loadGeneratedJsonFiles();
  const overrides = (overridesJson ?? {}) as SongOverrides;
  const baseSong = song ?? EMPTY_SONG;
  const analysis = audio ?? EMPTY_ANALYSIS;
  const resolvedLyrics = lyrics ?? [];
  const resolvedScenes = plan ?? [];
  const fps = analysis.fps || 30;

  // Overrides always win over everything else
  const title = overrides.title?.trim() || baseSong.title || 'Untitled';
  const artist = overrides.artist?.trim() || baseSong.artist || 'Unknown Artist';

  const t = overrides.theme ?? {};
  const theme: ResolvedTheme = {
    bg: t.bg ?? t.backgroundColor ?? DEFAULT_THEME.bg,
    text: t.text ?? t.textColor ?? DEFAULT_THEME.text,
    blue: t.blue ?? DEFAULT_THEME.blue,
    red: t.red ?? t.accentColor ?? t.playerAccentColor ?? DEFAULT_THEME.red,
    yellow: t.yellow ?? DEFAULT_THEME.yellow,
  };

  const fakeUi: FakeUiMetadata = {
    ...EMPTY_FAKE_UI,
    ...(baseSong.fakeUi ?? {}),
    ...(overrides.fakeUi ?? {}),
  };

  const perFrameEnergy = analysis.perFrameEnergy ?? [];
  const perSecondEnergy = analysis.perSecondEnergy ?? [];
  const beats = analysis.beats ?? [];

  const energy = (frame: number): number => {
    const clampedFrame = Math.max(0, Math.round(frame));
    if (perFrameEnergy.length > 0) {
      const idx = Math.min(perFrameEnergy.length - 1, clampedFrame);
      return perFrameEnergy[idx] ?? 0.35;
    }
    if (perSecondEnergy.length > 0) {
      const secIdx = Math.min(perSecondEnergy.length - 1, Math.floor(clampedFrame / fps));
      return perSecondEnergy[secIdx] ?? 0.35;
    }
    // Gentle deterministic fallback sine wave
    const timeSec = clampedFrame / fps;
    return 0.4 + 0.25 * Math.sin(timeSec * Math.PI * 2);
  };

  const beatPulse = (frame: number): number => {
    if (beats.length === 0) return 0;
    const timeSec = frame / fps;
    let minDist = Infinity;
    for (let i = 0; i < beats.length; i++) {
      const d = timeSec - beats[i];
      if (d >= 0 && d < 0.22 && d < minDist) {
        minDist = d;
      }
    }
    if (minDist === Infinity) return 0;
    return Math.max(0, 1 - minDist / 0.22);
  };

  const ready = Boolean(song && resolvedScenes.length > 0);
  const audioUrl = baseSong.audioSrc ? staticFile(baseSong.audioSrc) : null;
  const cover = baseSong.coverSrc ? staticFile(baseSong.coverSrc) : staticFile('img/cover.jpg');

  const videoStyle: VideoStyle = overrides.videoStyle === 'multiScene' ? 'multiScene' : 'codeFlow';
  const codeLang: CodeLanguage =
    overrides.codeLang === 'ts' ||
    overrides.codeLang === 'php' ||
    overrides.codeLang === 'py' ||
    overrides.codeLang === 'tsx'
      ? overrides.codeLang
      : 'js';

  return {
    ready,
    title,
    artist,
    cover,
    durationSec: Math.max(2, baseSong.durationSec || 30),
    lyrics: resolvedLyrics,
    scenes: resolvedScenes,
    energy,
    beats,
    beatPulse,
    audioUrl,
    bpm: analysis.bpm || 120,
    fps,
    theme,
    fakeUi,
    overrides,
    videoStyle,
    codeLang,
  };
}

export function useSong(): SongHookValue {
  return useMemo(() => getSongDataSync(), []);
}
