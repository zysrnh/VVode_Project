import type { LyricLine, PlanItem } from '../types/song';
import type { SongHookValue } from '../hooks/useSong';

export interface SceneProps {
  sceneIndex: number;
}

export function getSceneContext(song: SongHookValue, sceneIndex: number): {
  planItem: PlanItem;
  assignedLyrics: LyricLine[];
  displayLyrics: LyricLine[];
  isEcho: boolean;
  startFrame: number;
  durationFrames: number;
} {
  const planItem = song.scenes[sceneIndex] ?? {
    sceneId: 'intro',
    startSec: 0,
    endSec: 3,
    lyricIndexes: [],
    echoLyricIndex: null,
  };

  const assignedLyrics = planItem.lyricIndexes
    .map((i) => song.lyrics[i])
    .filter((l): l is LyricLine => Boolean(l));

  let displayLyrics = assignedLyrics;
  let isEcho = false;

  if (displayLyrics.length === 0 && planItem.echoLyricIndex !== null) {
    const echo = song.lyrics[planItem.echoLyricIndex];
    if (echo) {
      displayLyrics = [echo];
      isEcho = true;
    }
  }

  if (displayLyrics.length === 0 && song.lyrics.length > 0) {
    displayLyrics = [song.lyrics[0]];
    isEcho = true;
  }

  const startFrame = Math.round(planItem.startSec * song.fps);
  const endFrame = Math.max(startFrame + 1, Math.round(planItem.endSec * song.fps));
  const durationFrames = Math.max(1, endFrame - startFrame);

  return {
    planItem,
    assignedLyrics,
    displayLyrics,
    isEcho,
    startFrame,
    durationFrames,
  };
}

export function getActivePhraseForLocalFrame(
  displayLyrics: LyricLine[],
  localFrame: number,
  durationFrames: number
): { phrase: LyricLine | null; phraseIndex: number; phraseLocalFrame: number; phraseWindowFrames: number } {
  if (displayLyrics.length === 0) {
    return { phrase: null, phraseIndex: 0, phraseLocalFrame: localFrame, phraseWindowFrames: durationFrames };
  }
  if (displayLyrics.length === 1) {
    return {
      phrase: displayLyrics[0],
      phraseIndex: 0,
      phraseLocalFrame: localFrame,
      phraseWindowFrames: durationFrames,
    };
  }
  const slot = Math.max(1, Math.floor(durationFrames / displayLyrics.length));
  const phraseIndex = Math.min(displayLyrics.length - 1, Math.floor(localFrame / slot));
  const phraseStart = phraseIndex * slot;
  const phraseWindowFrames =
    phraseIndex === displayLyrics.length - 1 ? Math.max(1, durationFrames - phraseStart) : slot;
  return {
    phrase: displayLyrics[phraseIndex],
    phraseIndex,
    phraseLocalFrame: Math.max(0, localFrame - phraseStart),
    phraseWindowFrames,
  };
}
