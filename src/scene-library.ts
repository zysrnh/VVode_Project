import type { SceneDefinition, SceneId, TransitionKind } from './types/song';

export const SCENE_LIBRARY: SceneDefinition[] = [
  {
    id: 'intro',
    label: 'Editorial Title Intro',
    kind: 'title',
    weight: 0.08,
    minDuration: 1.2,
    lyricBearing: false,
  },
  {
    id: 'code',
    label: 'VS Code Editor',
    kind: 'lyricsText',
    weight: 0.08,
    minDuration: 1.2,
    lyricBearing: true,
  },
  {
    id: 'imessage',
    label: 'iMessage Dark Chat',
    kind: 'lyricsText',
    weight: 0.08,
    minDuration: 1.2,
    lyricBearing: true,
  },
  {
    id: 'word',
    label: 'Word Document + Petals',
    kind: 'lyricsText',
    weight: 0.09,
    minDuration: 1.2,
    lyricBearing: true,
  },
  {
    id: 'player',
    label: 'Vinyl Music Player',
    kind: 'lyricsText',
    weight: 0.13,
    minDuration: 1.2,
    lyricBearing: true,
  },
  {
    id: 'calendar',
    label: 'Google Calendar Popup',
    kind: 'lyricsText',
    weight: 0.1,
    minDuration: 1.2,
    lyricBearing: true,
  },
  {
    id: 'whoosh',
    label: 'Airplane Speed Whoosh',
    kind: 'transition',
    weight: 0.04,
    minDuration: 1.2,
    lyricBearing: false,
  },
  {
    id: 'controlCenter',
    label: 'iOS Control Center',
    kind: 'lyricsText',
    weight: 0.09,
    minDuration: 1.2,
    lyricBearing: true,
  },
  {
    id: 'heartbreak',
    label: 'Heartbreak Rain',
    kind: 'lyricsText',
    weight: 0.1,
    minDuration: 1.2,
    lyricBearing: true,
  },
  {
    id: 'notes',
    label: 'iOS Dark Notes',
    kind: 'lyricsText',
    weight: 0.09,
    minDuration: 1.2,
    lyricBearing: true,
  },
  {
    id: 'lockscreen',
    label: 'Lock Screen Outro',
    kind: 'outro',
    weight: 0.12,
    minDuration: 1.2,
    lyricBearing: true,
  },
];

export const SCENE_MAP = Object.fromEntries(
  SCENE_LIBRARY.map((scene) => [scene.id, scene])
) as Record<SceneId, SceneDefinition>;

export const TRANSITION_ROTATION: TransitionKind[] = [
  'glitchSlice',
  'whiteFlash',
  'zoomThrough',
  'speedBlur',
  'shakeCut',
];

export function getTransitionForBoundary(
  fromScene: SceneId,
  toScene: SceneId,
  boundaryIndex: number
): TransitionKind {
  if (fromScene === 'code' && toScene === 'imessage') return 'glitchSlice';
  if (fromScene === 'calendar' && toScene === 'whoosh') return 'zoomThrough';
  if (fromScene === 'whoosh' && toScene === 'controlCenter') return 'speedBlur';
  return TRANSITION_ROTATION[boundaryIndex % TRANSITION_ROTATION.length];
}
