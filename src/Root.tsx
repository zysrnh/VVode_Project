import React from 'react';
import { Composition } from 'remotion';
import { BRAND_OUTRO_TAIL_SEC } from './components/BrandLogoOutro';
import { SongComposition } from './Composition';
import { waitForFonts } from './fonts';
import { getSongDataSync } from './hooks/useSong';

const FPS = 30;

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="SongVideo"
      component={SongComposition}
      durationInFrames={30 * FPS}
      fps={FPS}
      width={1080}
      height={1920}
      calculateMetadata={async () => {
        await waitForFonts().catch(() => undefined);
        const data = getSongDataSync();
        const durationSec = data.ready
          ? Math.max(2, data.durationSec) + BRAND_OUTRO_TAIL_SEC
          : 10;
        return {
          durationInFrames: Math.max(1, Math.ceil(durationSec * FPS)),
          fps: FPS,
          width: 1080,
          height: 1920,
        };
      }}
    />
  );
};
