import fs from 'node:fs';
import type { AudioAnalysis } from '../../src/types/song';

interface WavData {
  sampleRate: number;
  samples: Float32Array;
}

function readMono16BitWav(wavPath: string): WavData {
  const buf = fs.readFileSync(wavPath);
  let offset = 12;
  let sampleRate = 16000;
  let dataOffset = 44;
  let dataSize = buf.length - 44;

  while (offset + 8 <= buf.length) {
    const chunkId = buf.toString('ascii', offset, offset + 4);
    const chunkSize = buf.readUInt32LE(offset + 4);
    if (chunkId === 'fmt ') {
      sampleRate = buf.readUInt32LE(offset + 12);
    } else if (chunkId === 'data') {
      dataOffset = offset + 8;
      dataSize = Math.min(chunkSize, buf.length - dataOffset);
      break;
    }
    offset += 8 + chunkSize;
  }

  const sampleCount = Math.floor(dataSize / 2);
  const samples = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    samples[i] = buf.readInt16LE(dataOffset + i * 2) / 32768;
  }

  return { sampleRate, samples };
}

export function synthesizeFallbackAudioAnalysis(
  durationSec: number,
  fps = 30
): AudioAnalysis {
  const safeDur = Math.max(2, durationSec);
  const totalFrames = Math.ceil(safeDur * fps);
  const perFrameEnergy: number[] = [];

  for (let f = 0; f < totalFrames; f++) {
    const t = f / fps;
    const val = 0.42 + 0.28 * Math.sin(t * Math.PI * 2 * 1.0) + 0.14 * Math.sin(t * Math.PI * 2 * 2.13);
    perFrameEnergy.push(Number(Math.min(1, Math.max(0.08, val)).toFixed(4)));
  }

  const totalSeconds = Math.max(1, Math.ceil(safeDur));
  const perSecondEnergy: number[] = [];
  for (let s = 0; s < totalSeconds; s++) {
    const startF = s * fps;
    const endF = Math.min(perFrameEnergy.length, (s + 1) * fps);
    let sum = 0;
    for (let f = startF; f < endF; f++) sum += perFrameEnergy[f];
    perSecondEnergy.push(Number((endF > startF ? sum / (endF - startF) : 0.4).toFixed(4)));
  }

  const beats: number[] = [];
  for (let t = 0.5; t < safeDur; t += 0.5) {
    beats.push(Number(t.toFixed(3)));
  }

  return {
    bpm: 120,
    beats,
    perSecondEnergy,
    perFrameEnergy,
    fps,
    synthetic: true,
  };
}

export function analyzeWavAudio(wavPath: string, fps = 30): AudioAnalysis {
  const { sampleRate, samples } = readMono16BitWav(wavPath);
  const durationSec = samples.length / sampleRate;

  const samplesPerFrame = Math.max(1, Math.floor(sampleRate / fps));
  const totalFrames = Math.ceil(durationSec * fps);
  const rawFrameEnergy: number[] = [];

  for (let f = 0; f < totalFrames; f++) {
    const start = f * samplesPerFrame;
    const end = Math.min(samples.length, start + samplesPerFrame);
    let sumSq = 0;
    for (let i = start; i < end; i++) {
      sumSq += samples[i] * samples[i];
    }
    const rms = end > start ? Math.sqrt(sumSq / (end - start)) : 0;
    rawFrameEnergy.push(rms);
  }

  const maxFrameEnergy = Math.max(0.0001, ...rawFrameEnergy);
  const perFrameEnergy = rawFrameEnergy.map((e) =>
    Number(Math.min(1, e / maxFrameEnergy).toFixed(4))
  );

  const totalSeconds = Math.max(1, Math.ceil(durationSec));
  const perSecondEnergy: number[] = [];
  for (let s = 0; s < totalSeconds; s++) {
    const startF = s * fps;
    const endF = Math.min(perFrameEnergy.length, (s + 1) * fps);
    if (endF <= startF) {
      perSecondEnergy.push(0);
      continue;
    }
    let sum = 0;
    for (let f = startF; f < endF; f++) sum += perFrameEnergy[f];
    perSecondEnergy.push(Number((sum / (endF - startF)).toFixed(4)));
  }

  // Energy-flux peak picker (~20ms windows = 50Hz)
  const fluxWindowSec = 0.02;
  const winSamples = Math.max(1, Math.floor(sampleRate * fluxWindowSec));
  const numWindows = Math.floor(samples.length / winSamples);
  const energies = new Float32Array(numWindows);

  for (let w = 0; w < numWindows; w++) {
    const start = w * winSamples;
    let sumSq = 0;
    for (let i = 0; i < winSamples; i++) {
      const v = samples[start + i];
      sumSq += v * v;
    }
    energies[w] = Math.sqrt(sumSq / winSamples);
  }

  const flux = new Float32Array(numWindows);
  for (let w = 1; w < numWindows; w++) {
    flux[w] = Math.max(0, energies[w] - energies[w - 1]);
  }

  const halfAvg = 15;
  const minBeatGapSec = 0.28;
  const beats: number[] = [];
  let lastBeatTime = -minBeatGapSec;

  for (let w = 2; w < numWindows - 2; w++) {
    const start = Math.max(0, w - halfAvg);
    const end = Math.min(numWindows, w + halfAvg + 1);
    let localMean = 0;
    for (let i = start; i < end; i++) localMean += flux[i];
    localMean /= end - start;

    const threshold = localMean * 1.75 + 0.003;
    const isPeak =
      flux[w] > threshold &&
      flux[w] >= flux[w - 1] &&
      flux[w] >= flux[w + 1];

    if (isPeak) {
      const timeSec = Number((w * fluxWindowSec).toFixed(3));
      if (timeSec - lastBeatTime >= minBeatGapSec) {
        beats.push(timeSec);
        lastBeatTime = timeSec;
      }
    }
  }

  let bpm = 120;
  if (beats.length >= 4) {
    const intervals: number[] = [];
    for (let i = 1; i < beats.length; i++) {
      const diff = beats[i] - beats[i - 1];
      if (diff >= 0.3 && diff <= 1.5) intervals.push(diff);
    }
    if (intervals.length > 0) {
      intervals.sort((a, b) => a - b);
      const medianIbi = intervals[Math.floor(intervals.length / 2)];
      let est = 60 / medianIbi;
      while (est < 70) est *= 2;
      while (est > 180) est /= 2;
      bpm = Math.round(est);
    }
  }

  return {
    bpm,
    beats,
    perSecondEnergy,
    perFrameEnergy,
    fps,
    sampleRate,
  };
}
