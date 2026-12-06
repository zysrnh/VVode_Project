import React, { useEffect, useState } from 'react';
import {
  AbsoluteFill,
  Audio,
  continueRender,
  delayRender,
  Sequence,
  useVideoConfig,
} from 'remotion';
import { TransitionLayer } from './components/TransitionLayer';
import { FONT_MONO, waitForFonts } from './fonts';
import { useSong } from './hooks/useSong';
import { SCENE_COMPONENTS } from './scenes';
import { CodeFlowScene } from './scenes/CodeFlowScene';

export const SongComposition: React.FC = () => {
  const song = useSong();
  const { fps } = useVideoConfig();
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

  if (song.videoStyle === 'codeFlow') {
    return (
      <AbsoluteFill style={{ backgroundColor: '#04050a' }}>
        {song.audioUrl && <Audio src={song.audioUrl} />}
        <CodeFlowScene />
      </AbsoluteFill>
    );
  }

  return (
    <AbsoluteFill style={{ backgroundColor: song.theme.bg }}>
      {song.audioUrl && <Audio src={song.audioUrl} />}

      {song.scenes.map((item, idx) => {
        const from = Math.max(0, Math.round(item.startSec * fps));
        const endFrame = Math.max(from + 1, Math.round(item.endSec * fps));
        const durationInFrames = Math.max(1, endFrame - from);

        const SceneComponent = SCENE_COMPONENTS[item.sceneId];
        if (!SceneComponent) return null;

        return (
          <Sequence
            key={`${item.sceneId}-${idx}-${from}`}
            from={from}
            durationInFrames={durationInFrames}
          >
            <SceneComponent sceneIndex={idx} />
          </Sequence>
        );
      })}

      {/* 10-frame boundary transitions layered above scenes */}
      <TransitionLayer scenes={song.scenes} fps={fps} />
    </AbsoluteFill>
  );
};
