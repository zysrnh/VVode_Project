import React, { useEffect, useState } from 'react';
import {
  AbsoluteFill,
  Audio,
  continueRender,
  delayRender,
  Sequence,
  useVideoConfig,
} from 'remotion';
import { BrandLogoIntro, getBrandIntroDurationSec } from './components/BrandLogoIntro';
import { BrandLogoOutro } from './components/BrandLogoOutro';
import { BrandWatermark } from './components/BrandWatermark';
import { TransitionLayer } from './components/TransitionLayer';
import { FONT_MONO, waitForFonts } from './fonts';
import { useSong } from './hooks/useSong';
import { SCENE_COMPONENTS } from './scenes';
import { CodeFlowScene } from './scenes/CodeFlowScene';

export const SongComposition: React.FC = () => {
  const song = useSong();
  const { fps, durationInFrames } = useVideoConfig();
  const [fontsHandle] = useState(() => delayRender('Loading Google Fonts'));

  useEffect(() => {
    let active = true;
    waitForFonts()
      .catch(() => undefined)
      .finally(() => {
        if (active) continueRender(fontsHandle);
      });
    return () => {
      active = false;
    };
  }, [fontsHandle]);

  if (!song.ready || song.scenes.length === 0) {
    return (
      <AbsoluteFill
        style={{
          backgroundColor: song.theme.bg,
          color: song.theme.text,
          justifyContent: 'center',
          alignItems: 'center',
          padding: 72,
          fontFamily: FONT_MONO,
          textAlign: 'center',
        }}
      >
        <div
          style={{
            border: '2px solid rgba(255,255,255,0.18)',
            backgroundColor: '#12121a',
            padding: '56px 64px',
            borderRadius: 24,
          }}
        >
          <div style={{ fontSize: 40, color: song.theme.red, marginBottom: 24 }}>
            NO SONG PREPARED YET
          </div>
          <div style={{ fontSize: 48, fontWeight: 700, marginBottom: 20 }}>
            Run npm run prepare
          </div>
          <div style={{ fontSize: 40, color: 'rgba(255,255,255,0.6)' }}>
            Drop audio into public/audio/
          </div>
        </div>
      </AbsoluteFill>
    );
  }

  const firstLyricStart = song.lyrics.length > 0 ? song.lyrics[0].start : 4.0;
  const lastLyricEnd =
    song.lyrics.length > 0
      ? song.lyrics[song.lyrics.length - 1].end
      : Math.max(2, song.durationSec - 1.2);

  const introDurSec = getBrandIntroDurationSec(firstLyricStart);
  const introFrames = Math.min(durationInFrames, Math.max(1, Math.round(introDurSec * fps)));

  const totalCompSec = durationInFrames / fps;
  const outroStartSec = Math.min(
    Math.max(lastLyricEnd + 0.85, song.durationSec - 0.35),
    Math.max(0.5, totalCompSec - 2.35)
  );
  const outroFrom = Math.min(durationInFrames - 1, Math.max(0, Math.round(outroStartSec * fps)));
  const outroFrames = Math.max(1, durationInFrames - outroFrom);
  const outroDurSec = outroFrames / fps;

  // Watermark appears right after intro finishes dissolving and fades out just before outro starts
  const wmFrom = Math.min(outroFrom, Math.max(0, introFrames - Math.round(0.15 * fps)));
  const wmFrames = Math.max(0, outroFrom - wmFrom);
  const wmDurSec = wmFrames / fps;

  if (song.videoStyle === 'codeFlow') {
    return (
      <AbsoluteFill style={{ backgroundColor: '#04050a' }}>
        {song.audioUrl && <Audio src={song.audioUrl} />}
        <CodeFlowScene />
        {wmFrames > 15 && (
          <Sequence from={wmFrom} durationInFrames={wmFrames}>
            <BrandWatermark durationSec={wmDurSec} />
          </Sequence>
        )}
        <Sequence from={0} durationInFrames={introFrames}>
          <BrandLogoIntro durationSec={introDurSec} />
        </Sequence>
        <Sequence from={outroFrom} durationInFrames={outroFrames}>
          <BrandLogoOutro durationSec={outroDurSec} />
        </Sequence>
      </AbsoluteFill>
    );
  }

  return (
    <AbsoluteFill style={{ backgroundColor: song.theme.bg }}>
      {song.audioUrl && <Audio src={song.audioUrl} />}

      {song.scenes.map((item, idx) => {
        const from = Math.max(0, Math.round(item.startSec * fps));
        const endFrame = Math.max(from + 1, Math.round(item.endSec * fps));
        const sceneDuration = Math.max(1, endFrame - from);

        const SceneComponent = SCENE_COMPONENTS[item.sceneId];
        if (!SceneComponent) return null;

        return (
          <Sequence
            key={`${item.sceneId}-${idx}-${from}`}
            from={from}
            durationInFrames={sceneDuration}
          >
            <SceneComponent sceneIndex={idx} />
          </Sequence>
        );
      })}

      {/* 10-frame boundary transitions layered above scenes */}
      <TransitionLayer scenes={song.scenes} fps={fps} />

      {wmFrames > 15 && (
        <Sequence from={wmFrom} durationInFrames={wmFrames}>
          <BrandWatermark durationSec={wmDurSec} />
        </Sequence>
      )}
      <Sequence from={0} durationInFrames={introFrames}>
        <BrandLogoIntro durationSec={introDurSec} />
      </Sequence>
      <Sequence from={outroFrom} durationInFrames={outroFrames}>
        <BrandLogoOutro durationSec={outroDurSec} />
      </Sequence>
    </AbsoluteFill>
  );
};
