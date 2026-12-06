import React from 'react';
import {
  AbsoluteFill,
  Img,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { FilmGrain } from '../components/FilmGrain';
import { FONT_INTER } from '../fonts';
import { useSong } from '../hooks/useSong';
import { getSceneContext, type SceneProps } from './types';

function splitIntoThreeFragments(texts: string[]): [string, string, string] {
  const combined = texts.join(' ').trim();
  const words = combined.split(/\s+/).filter(Boolean);
  if (words.length <= 2) {
    return [combined || 'Feel it', words[0] || 'now', words[1] || 'more'];
  }
  if (words.length <= 5) {
    const a = words.slice(0, 2).join(' ');
    const b = words.slice(2, 4).join(' ');
    const c = words.slice(4).join(' ') || words[words.length - 1];
    return [a, b, c];
  }
  const c1 = Math.ceil(words.length * 0.45);
  const c2 = Math.ceil(words.length * 0.72);
  return [
    words.slice(0, c1).join(' '),
    words.slice(c1, c2).join(' '),
    words.slice(c2).join(' '),
  ];
}

export const ControlCenterScene: React.FC<SceneProps> = ({ sceneIndex }) => {
  const song = useSong();
  const localFrame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { startFrame, durationFrames, displayLyrics } = getSceneContext(song, sceneIndex);
  const globalFrame = startFrame + localFrame;
  const energy = song.energy(globalFrame);
  const beatPulse = song.beatPulse(globalFrame);

  const [connLyric, slider1Text, slider2Text] = splitIntoThreeFragments(
    displayLyrics.length > 0 ? displayLyrics.map((l) => l.text) : [song.title]
  );

  // Subtle 3D entry tilt (max 5deg <= 8deg, perspective 2000px)
  const entrySpring = spring({
    frame: localFrame,
    fps,
    config: { damping: 16, stiffness: 120 },
  });
  const tiltY = interpolate(localFrame, [0, durationFrames], [4, -4], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Two tall sliders filling with spring + subtle audio bounce
  const slider1Spring = spring({
    frame: Math.max(0, localFrame - 6),
    fps,
    config: { damping: 14, stiffness: 110 },
  });
  const slider2Spring = spring({
    frame: Math.max(0, localFrame - 14),
    fps,
    config: { damping: 14, stiffness: 110 },
  });

  const slider1Pct = Math.round(
    Math.min(96, Math.max(18, slider1Spring * 74 + energy * 12))
  );
  const slider2Pct = Math.round(
    Math.min(98, Math.max(22, slider2Spring * 82 + energy * 12))
  );

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#0b0b10',
        fontFamily: FONT_INTER,
        perspective: 2000,
        overflow: 'hidden',
      }}
    >
      {/* Blurred Color Blobs in Background */}
      <div
        style={{
          position: 'absolute',
          left: -120,
          top: 180,
          width: 680,
          height: 680,
          borderRadius: '50%',
          backgroundColor: song.theme.blue,
          opacity: 0.24 + energy * 0.1,
          filter: 'blur(140px)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          right: -140,
          bottom: 240,
          width: 720,
          height: 720,
          borderRadius: '50%',
          backgroundColor: song.theme.red,
          opacity: 0.2 + energy * 0.12,
          filter: 'blur(150px)',
        }}
      />

      {/* 2-Column Widget Grid Filling Canvas (inside safe zone x 72..1008, y 210..1560) */}
      <div
        style={{
          position: 'absolute',
          top: 220,
          left: 72,
          right: 72,
          bottom: 350,
          display: 'flex',
          flexDirection: 'column',
          gap: 36,
          transform: `rotateY(${tiltY}deg) scale(${0.94 + entrySpring * 0.06})`,
          transformOrigin: 'center center',
        }}
      >
        {/* TOP ROW: 2-Column Glass Tiles */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 32,
            height: 640,
          }}
        >
          {/* Left 2x2 Connectivity Tile holding lyric phrase 56px bold */}
          <div
            style={{
              backgroundColor: 'rgba(28, 28, 34, 0.86)',
              borderRadius: 64,
              border: '2px solid rgba(255,255,255,0.12)',
              padding: 36,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              boxShadow: '0 24px 60px rgba(0,0,0,0.45)',
            }}
          >
            {/* Toggle Icons Row */}
            <div style={{ display: 'flex', gap: 18, alignItems: 'center' }}>
              {/* Airplane in blue circle */}
              <div
                style={{
                  width: 112,
                  height: 112,
                  borderRadius: '50%',
                  backgroundColor: song.theme.blue,
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                  boxShadow: `0 0 ${Math.round(28 + beatPulse * 24)}px rgba(10,132,255,0.65)`,
                }}
              >
                <svg width={58} height={58} viewBox="0 0 24 24" fill="#ffffff">
                  <path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" />
                </svg>
              </div>
              {/* Cellular Green Toggle */}
              <div
                style={{
                  width: 92,
                  height: 92,
                  borderRadius: '50%',
                  backgroundColor: '#30d158',
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                }}
              >
                <svg width={46} height={46} viewBox="0 0 24 24" fill="none">
                  <path
                    d="M5 17v-3M9.5 17v-6M14 17V8M18.5 17V5"
                    stroke="#ffffff"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
              {/* Wi-Fi Blue Toggle */}
              <div
                style={{
                  width: 92,
                  height: 92,
                  borderRadius: '50%',
                  backgroundColor: song.theme.blue,
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                }}
              >
                <svg width={46} height={46} viewBox="0 0 24 24" fill="none">
                  <path
                    d="M4 9.5a12.5 12.5 0 0 1 16 0M7.5 13a7.5 7.5 0 0 1 9 0M11 16.5a2 2 0 0 1 2 0"
                    stroke="#ffffff"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
            </div>

            {/* Lyric Phrase (56px bold) */}
            <div
              style={{
                fontSize: 56,
                fontWeight: 800,
                lineHeight: 1.15,
                color: '#ffffff',
                letterSpacing: '-0.02em',
              }}
            >
              {connLyric}
            </div>

            <div
              style={{
                fontSize: 40,
                fontWeight: 500,
                color: 'rgba(255,255,255,0.52)',
              }}
            >
              AirDrop
            </div>
          </div>

          {/* Right Column: Now-Playing Tile + Focus Tile */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>
            {/* Now-Playing Tile */}
            <div
              style={{
                flex: 1.35,
                backgroundColor: 'rgba(28, 28, 34, 0.86)',
                borderRadius: 64,
                border: '2px solid rgba(255,255,255,0.12)',
                padding: 34,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                boxShadow: '0 24px 60px rgba(0,0,0,0.45)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
                <div
                  style={{
                    width: 110,
                    height: 110,
                    borderRadius: 24,
                    overflow: 'hidden',
                    flexShrink: 0,
                  }}
                >
                  <Img src={song.cover} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontSize: 42,
                      fontWeight: 700,
                      color: '#ffffff',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {song.title}
                  </div>
                  <div
                    style={{
                      fontSize: 40,
                      fontWeight: 500,
                      color: 'rgba(255,255,255,0.56)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {song.artist}
                  </div>
                </div>
              </div>

              {/* Play Controls */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-around',
                  alignItems: 'center',
                  paddingTop: 8,
                }}
              >
                <svg width={44} height={44} viewBox="0 0 24 24" fill="rgba(255,255,255,0.6)">
                  <path d="M11 18V6l-8.5 6 8.5 6zm.5-6l8.5 6V6l-8.5 6z" />
                </svg>
                <div
                  style={{
                    width: 82,
                    height: 82,
                    borderRadius: '50%',
                    backgroundColor: '#ffffff',
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'center',
                    transform: `scale(${1 + beatPulse * 0.08})`,
                  }}
                >
                  <svg width={42} height={42} viewBox="0 0 24 24" fill="#111116">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                </div>
                <svg width={44} height={44} viewBox="0 0 24 24" fill="rgba(255,255,255,0.6)">
                  <path d="M4 18l8.5-6L4 6v12zm9-12v12l8.5-6L13 6z" />
                </svg>
              </div>
            </div>

            {/* Focus Tile */}
            <div
              style={{
                flex: 0.72,
                backgroundColor: 'rgba(28, 28, 34, 0.86)',
                borderRadius: 64,
                border: '2px solid rgba(255,255,255,0.12)',
                padding: '24px 36px',
                display: 'flex',
                alignItems: 'center',
                gap: 24,
                boxShadow: '0 20px 50px rgba(0,0,0,0.45)',
              }}
            >
              <div
                style={{
                  width: 96,
                  height: 96,
                  borderRadius: '50%',
                  backgroundColor: '#5e5ce6',
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                  flexShrink: 0,
                }}
              >
                <svg width={50} height={50} viewBox="0 0 24 24" fill="#ffffff">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 44, fontWeight: 700, color: '#ffffff' }}>Focus</div>
                <div style={{ fontSize: 40, color: 'rgba(255,255,255,0.55)' }}>On</div>
              </div>
            </div>
          </div>
        </div>

        {/* BOTTOM ROW: Two Tall Sliders (filling with spring, one white, one blue) */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-around',
            alignItems: 'center',
            gap: 48,
            flex: 1,
          }}
        >
          {/* Slider 1: White Fill */}
          <div
            style={{
              width: 380,
              height: 640,
              borderRadius: 64,
              backgroundColor: 'rgba(28, 28, 34, 0.88)',
              border: '2px solid rgba(255,255,255,0.14)',
              position: 'relative',
              overflow: 'hidden',
              boxShadow: '0 24px 70px rgba(0,0,0,0.5)',
            }}
          >
            {/* White Animated Fill */}
            <div
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 0,
                height: `${slider1Pct}%`,
                backgroundColor: '#ffffff',
                borderRadius: '0 0 64px 64px',
              }}
            />
            {/* Foreground Content */}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                padding: '44px 32px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                alignItems: 'center',
                textAlign: 'center',
              }}
            >
              <div
                style={{
                  fontSize: 40,
                  fontWeight: 700,
                  color: slider1Pct > 84 ? '#111116' : 'rgba(255,255,255,0.85)',
                }}
              >
                {`${slider1Pct}%`}
              </div>
              <div
                style={{
                  fontSize: 64,
                  fontWeight: 800,
                  lineHeight: 1.12,
                  color: '#111116',
                  wordBreak: 'break-word',
                }}
              >
                {slider1Text}
              </div>
              <svg width={56} height={56} viewBox="0 0 24 24" fill="#111116">
                <circle cx="12" cy="12" r="5" />
                <path
                  d="M12 1v3M12 20v3M4.22 4.22l2.12 2.12M17.66 17.66l2.12 2.12M1 12h3M20 12h3M4.22 19.78l2.12-2.12M17.66 6.34l2.12-2.12"
                  stroke="#111116"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>

          {/* Slider 2: iOS Blue Fill */}
          <div
            style={{
              width: 380,
              height: 640,
              borderRadius: 64,
              backgroundColor: 'rgba(28, 28, 34, 0.88)',
              border: '2px solid rgba(255,255,255,0.14)',
              position: 'relative',
              overflow: 'hidden',
              boxShadow: `0 24px 70px rgba(10, 132, 255, ${(0.25 + energy * 0.25).toFixed(3)})`,
            }}
          >
            {/* Blue Animated Fill */}
            <div
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 0,
                height: `${slider2Pct}%`,
                backgroundColor: song.theme.blue,
                borderRadius: '0 0 64px 64px',
              }}
            />
            {/* Foreground Content */}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                padding: '44px 32px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                alignItems: 'center',
                textAlign: 'center',
              }}
            >
              <div
                style={{
                  fontSize: 40,
                  fontWeight: 700,
                  color: '#ffffff',
                }}
              >
                {`${slider2Pct}%`}
              </div>
              <div
                style={{
                  fontSize: 64,
                  fontWeight: 800,
                  lineHeight: 1.12,
                  color: '#ffffff',
                  wordBreak: 'break-word',
                }}
              >
                {slider2Text}
              </div>
              <svg width={56} height={56} viewBox="0 0 24 24" fill="#ffffff">
                <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z" />
              </svg>
            </div>
          </div>
        </div>
      </div>

      <FilmGrain energy={energy} dark />
    </AbsoluteFill>
  );
};
