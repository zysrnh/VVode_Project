import { SCENE_LIBRARY, SCENE_MAP } from '../../src/scene-library';
import type {
  AudioAnalysis,
  LyricLine,
  PlanItem,
  SceneId,
  SongOverrides,
} from '../../src/types/song';

function findNearestBeat(targetSec: number, beats: number[], maxDelta = 0.4): number | null {
  if (!beats || beats.length === 0) return null;
  let best: number | null = null;
  let bestDist = maxDelta;
  for (const beat of beats) {
    const dist = Math.abs(beat - targetSec);
    if (dist <= bestDist) {
      bestDist = dist;
      best = beat;
    }
  }
  return best;
}

function findNearestLyricIndex(centerSec: number, lyrics: LyricLine[]): number | null {
  if (lyrics.length === 0) return null;
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < lyrics.length; i++) {
    const lMid = (lyrics[i].start + lyrics[i].end) / 2;
    const dist = Math.abs(lMid - centerSec);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function getActiveSceneSequence(overrides: SongOverrides): SceneId[] {
  const dropped = new Set<SceneId>(overrides.dropScenes ?? []);

  let ordered: SceneId[];
  if (Array.isArray(overrides.sceneOrder) && overrides.sceneOrder.length > 0) {
    ordered = overrides.sceneOrder.filter(
      (id): id is SceneId => Boolean(SCENE_MAP[id]) && !dropped.has(id)
    );
  } else {
    ordered = SCENE_LIBRARY.map((s) => s.id).filter((id) => !dropped.has(id));
  }

  if (ordered.length === 0) {
    ordered = SCENE_LIBRARY.map((s) => s.id);
  }
  return ordered;
}

export function buildScenePlan(
  durationSec: number,
  lyrics: LyricLine[],
  analysis: AudioAnalysis,
  overrides: SongOverrides
): PlanItem[] {
  const totalDuration = Math.max(2, Number(durationSec.toFixed(3)));
  const activeScenes = getActiveSceneSequence(overrides);
  const count = activeScenes.length;

  // 1. Compute base durations from fixed weights, renormalized to remaining scenes
  const weights = activeScenes.map((id) => SCENE_MAP[id]?.weight ?? 1 / count);
  const weightSum = weights.reduce((a, b) => a + b, 0) || 1;
  let durations = weights.map((w) => (w / weightSum) * totalDuration);

  // 2. Enforce min scene length = 1.2s (or equal share if totalDuration < 1.2 * count) and renormalize
  const effectiveMin = Math.min(1.2, totalDuration / count);
  for (let iter = 0; iter < 8; iter++) {
    let deficit = 0;
    let slackSum = 0;
    for (let i = 0; i < durations.length; i++) {
      if (durations[i] < effectiveMin) {
        deficit += effectiveMin - durations[i];
        durations[i] = effectiveMin;
      } else {
        slackSum += durations[i] - effectiveMin;
      }
    }
    if (deficit <= 1e-6 || slackSum <= 1e-6) break;
    for (let i = 0; i < durations.length; i++) {
      if (durations[i] > effectiveMin) {
        const slack = durations[i] - effectiveMin;
        durations[i] -= (slack / slackSum) * deficit;
      }
    }
  }

  // Build cumulative boundaries [0, b1, b2, ..., totalDuration]
  const boundaries: number[] = [0];
  let acc = 0;
  for (let i = 0; i < count; i++) {
    acc += durations[i];
    boundaries.push(i === count - 1 ? totalDuration : Number(acc.toFixed(3)));
  }

  // 3. Snap each internal boundary to the nearest beat within +-0.4s without changing order or violating effectiveMin
  const beats = analysis.beats ?? [];
  for (let i = 1; i < boundaries.length - 1; i++) {
    const raw = boundaries[i];
    const snapped = findNearestBeat(raw, beats, 0.4);
    if (snapped === null) continue;

    const minAllowed = boundaries[i - 1] + effectiveMin;
    const maxAllowed = boundaries[i + 1] - effectiveMin;
    if (snapped >= minAllowed && snapped <= maxAllowed) {
      boundaries[i] = Number(snapped.toFixed(3));
    }
  }

  // 3b. Avoid slicing right through the middle of a sung lyric phrase when possible
  if (lyrics.length > 0) {
    for (let i = 1; i < boundaries.length - 1; i++) {
      const b = boundaries[i];
      const minAllowed = boundaries[i - 1] + effectiveMin;
      const maxAllowed = boundaries[i + 1] - effectiveMin;
      const sliced = lyrics.find((l) => b > l.start + 0.35 && b < l.end - 0.35);
      if (!sliced) continue;

      const candStart = Number(Math.max(0, sliced.start - 0.05).toFixed(3));
      const candEnd = Number(Math.min(totalDuration, sliced.end + 0.05).toFixed(3));
      const startOk = candStart >= minAllowed && candStart <= maxAllowed;
      const endOk = candEnd >= minAllowed && candEnd <= maxAllowed;

      if (startOk && endOk) {
        boundaries[i] = Math.abs(candStart - b) <= Math.abs(candEnd - b) ? candStart : candEnd;
      } else if (startOk) {
        boundaries[i] = candStart;
      } else if (endOk) {
        boundaries[i] = candEnd;
      }
    }
  }

  // 4. Construct PlanItems
  const plan: PlanItem[] = activeScenes.map((sceneId, i) => ({
    sceneId,
    startSec: Number(boundaries[i].toFixed(3)),
    endSec: Number(boundaries[i + 1].toFixed(3)),
    lyricIndexes: [],
    echoLyricIndex: null,
  }));

  const findNearestLyricBearingIdx = (fromIdx: number, lyricStart: number): number => {
    let bestIdx = -1;
    let bestDist = Infinity;
    for (let i = 0; i < plan.length; i++) {
      if (!SCENE_MAP[plan[i].sceneId]?.lyricBearing) continue;
      const mid = (plan[i].startSec + plan[i].endSec) / 2;
      const dist = Math.abs(mid - lyricStart);
      // Slight preference for next scene when moving forward out of intro/whoosh
      const adjusted = i > fromIdx ? dist * 0.92 : dist;
      if (adjusted < bestDist) {
        bestDist = adjusted;
        bestIdx = i;
      }
    }
    return bestIdx === -1 ? fromIdx : bestIdx;
  };

  // 5. Assign each lyric to its scene window (pinLyricToScene overrides)
  const pins = overrides.pinLyricToScene ?? {};
  for (let lIdx = 0; lIdx < lyrics.length; lIdx++) {
    const lyric = lyrics[lIdx];
    const pinnedSceneId = pins[String(lIdx)] ?? pins[lyric.id];

    if (pinnedSceneId) {
      const target = plan.find((p) => p.sceneId === pinnedSceneId);
      if (target) {
        target.lyricIndexes.push(lIdx);
        continue;
      }
    }

    // Find scene whose window contains lyric.start
    let assignedIdx = plan.findIndex(
      (p, idx) =>
        lyric.start >= p.startSec &&
        (idx === plan.length - 1 ? lyric.start <= p.endSec : lyric.start < p.endSec)
    );

    if (assignedIdx === -1) {
      assignedIdx = lyric.start <= plan[0].startSec ? 0 : plan.length - 1;
    }

    // Never assign lyrics to non-lyric-bearing scenes (intro, whoosh) so zero lyrics are swallowed
    if (!SCENE_MAP[plan[assignedIdx].sceneId]?.lyricBearing && plan.length > 1) {
      assignedIdx = findNearestLyricBearingIdx(assignedIdx, lyric.start);
    }

    plan[assignedIdx].lyricIndexes.push(lIdx);
  }

  // 6. Compute echoLyricIndex (nearest lyric phrase) for every scene so no scene is ever blank
  for (const item of plan) {
    if (item.lyricIndexes.length > 0) {
      item.echoLyricIndex = item.lyricIndexes[0];
    } else {
      const mid = (item.startSec + item.endSec) / 2;
      item.echoLyricIndex = findNearestLyricIndex(mid, lyrics);
    }
  }

  return plan;
}
