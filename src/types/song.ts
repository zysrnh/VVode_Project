export type SceneId =
  | 'intro'
  | 'code'
  | 'imessage'
  | 'word'
  | 'player'
  | 'calendar'
  | 'whoosh'
  | 'controlCenter'
  | 'heartbreak'
  | 'notes'
  | 'lockscreen';

export type SceneKind = 'title' | 'lyricsText' | 'transition' | 'outro';

export type TransitionKind =
  | 'glitchSlice'
  | 'whiteFlash'
  | 'zoomThrough'
  | 'speedBlur'
  | 'shakeCut';

export interface SceneDefinition {
  id: SceneId;
  label: string;
  kind: SceneKind;
  weight: number;
  minDuration: number;
  lyricBearing: boolean;
}

export interface LyricWord {
  text: string;
  start: number;
  end: number;
}

export type VideoStyle = 'codeFlow' | 'multiScene';
export type CodeLanguage = 'js' | 'ts' | 'php' | 'py' | 'tsx';

export interface CodeLineMeta {
  /** Poetic TypeScript/JS code representing this lyric line, e.g. `i.shouldveTold(you,` */
  code: string;
  /** Visual indentation level (0..3) */
  indent: number;
  /** Optional inline VS Code Error Lens message (e.g. "terlalu dalam") */
  errorHint?: string;
  /** Optional VS Code IntelliSense autocomplete popup suggestions (2-3 short strings) */
  autocomplete?: string[];
}

export interface LyricLine {
  id: string;
  parentId?: string;
  fullLineText?: string;
  text: string;
  start: number;
  end: number;
  isVocalise: boolean;
  words: LyricWord[];
  codeLine?: CodeLineMeta;
}

export interface AudioAnalysis {
  bpm: number;
  beats: number[];
  perSecondEnergy: number[];
  perFrameEnergy: number[];
  fps: number;
  sampleRate?: number;
  synthetic?: boolean;
}

export interface PlanItem {
  sceneId: SceneId;
  startSec: number;
  endSec: number;
  lyricIndexes: number[];
  echoLyricIndex: number | null;
}

export interface FakeUiMetadata {
  chatTimestamp: string;
  chatContact: string;
  notesTime: string;
  calendarMonthYear: string;
  calendarMonthIndex: number;
  calendarYear: number;
  calendarDay: number;
  lockscreenDate: string;
  lockscreenTime: string;
}

export interface SongConfig {
  title: string;
  artist: string;
  album?: string;
  durationSec: number;
  audioSrc: string;
  coverSrc: string;
  hasCover: boolean;
  preparedAt: string;
  fakeUi: FakeUiMetadata;
}

export interface ThemeOverrides {
  bg?: string;
  text?: string;
  blue?: string;
  red?: string;
  yellow?: string;
  accentColor?: string;
  backgroundColor?: string;
  surfaceColor?: string;
  textColor?: string;
  playerAccentColor?: string;
}

export interface ResolvedTheme {
  bg: string;
  text: string;
  blue: string;
  red: string;
  yellow: string;
}

export interface SongOverrides {
  title?: string | null;
  artist?: string | null;
  language?: string;
  videoStyle?: VideoStyle;
  codeLang?: CodeLanguage;
  clipStartSec?: number;
  coverPath?: string | null;
  theme?: ThemeOverrides;
  fakeUi?: Partial<FakeUiMetadata>;
  sceneOrder?: SceneId[] | null;
  dropScenes?: SceneId[];
  pinLyricToScene?: Record<string, SceneId>;
}
