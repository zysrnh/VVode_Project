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

export const ImessageScene: React.FC<SceneProps> = ({ sceneIndex }) => {
  const song = useSong();
  const localFrame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { startFrame, durationFrames, displayLyrics } = getSceneContext(song, sceneIndex);
  const globalFrame = startFrame + localFrame;
  const energy = song.energy(globalFrame);

  // Build up to 3 alternating bubbles (if only 1 phrase, split or echo with artist/next lyric for rich chat feel)
  const phrases =
    displayLyrics.length >= 2
      ? displayLyrics.slice(0, 3)
      : displayLyrics.length === 1
        ? (() => {
            const p = displayLyrics[0];
            const words = p.text.split(/\s+/).filter(Boolean);
            if (words.length >= 4) {
              const mid = Math.ceil(words.length / 2);
              return [
                { text: words.slice(0, mid).join(' '), isVocalise: p.isVocalise },
                { text: words.slice(mid).join(' '), isVocalise: p.isVocalise },
              ];
            }
            return [{ text: p.text, isVocalise: p.isVocalise }];
          })()
        : [{ text: song.title, isVocalise: false }];

  const slotFrames = Math.max(20, Math.floor((durationFrames - 12) / phrases.length));

  // Older bubbles gently slide up as new bubbles appear
  const activeCount = phrases.filter((_, i) => localFrame >= i * slotFrames + 12).length;
  const stackLift = spring({
    frame: Math.max(0, localFrame - slotFrames),
    fps,
    config: { damping: 16, stiffness: 120 },
  });
  const translateStackY = activeCount > 1 ? -stackLift * 36 : 0;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#000000',
        fontFamily: FONT_INTER,
        overflow: 'hidden',
      }}
    >
      {/* Top iOS Messages Header (inside safe zone y >= 200) */}
      <div
        style={{
          position: 'absolute',
          top: 200,
          left: 72,
          right: 72,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 18,
          paddingBottom: 32,
          borderBottom: '2px solid rgba(255,255,255,0.1)',
        }}
      >
        <div
          style={{
            width: 112,
            height: 112,
            borderRadius: '50%',
            overflow: 'hidden',
            border: '3px solid rgba(255,255,255,0.2)',
            backgroundColor: '#26252a',
          }}
        >
          <Img src={song.cover} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        </div>
        <div
          style={{
            fontSize: 44,
            fontWeight: 600,
            color: '#ffffff',
          }}
        >
          {song.fakeUi.chatContact || song.artist}
        </div>
        <div
          style={{
            fontSize: 40,
            fontWeight: 500,
            color: '#8e8e93',
          }}
        >
          {song.fakeUi.chatTimestamp}
        </div>
      </div>

      {/* Chat Thread Area */}
      <div
        style={{
          position: 'absolute',
          top: 560,
          left: 72,
          right: 72,
          bottom: 360,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          gap: 44,
          transform: `translateY(${translateStackY}px)`,
        }}
      >
        {phrases.map((item, idx) => {
          const isSent = idx % 2 === 1;
          const typingStart = idx * slotFrames;
          const bubbleStart = typingStart + 12;

          const showTyping = localFrame >= typingStart && localFrame < bubbleStart;
          const showBubble = localFrame >= bubbleStart;

          const pop = spring({
            frame: Math.max(0, localFrame - bubbleStart),
            fps,
            config: { damping: 13, stiffness: 170 },
          });

          const bubbleOpacity = showBubble
            ? interpolate(pop, [0, 1], [0, item.isVocalise ? 0.7 : 1])
            : 0;
          const bubbleScale = showBubble ? interpolate(pop, [0, 1], [0.78, 1]) : 0.78;
          const bubbleSlideY = showBubble ? interpolate(pop, [0, 1], [34, 0]) : 34;

          return (
            <div
              key={idx}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: isSent ? 'flex-end' : 'flex-start',
                width: '100%',
              }}
            >
              {showTyping && (
                <div
                  style={{
                    backgroundColor: isSent ? song.theme.blue : '#26252a',
                    borderRadius: 56,
                    padding: '32px 44px',
                    display: 'flex',
                    gap: 16,
                    alignItems: 'center',
                    boxShadow: isSent ? '0 0 50px rgba(10,132,255,0.45)' : 'none',
                  }}
                >
                  {[0, 1, 2].map((dotIdx) => {
                    const pulse =
                      0.45 + 0.55 * Math.abs(Math.sin((localFrame + dotIdx * 4) * 0.45));
                    return (
                      <div
                        key={dotIdx}
                        style={{
                          width: 22,
                          height: 22,
                          borderRadius: '50%',
                          backgroundColor: '#ffffff',
                          opacity: pulse,
                          transform: `translateY(${-pulse * 6}px)`,
                        }}
                      />
                    );
                  })}
                </div>
              )}

              {showBubble && (
                <div
                  style={{
                    maxWidth: 800,
                    backgroundColor: isSent ? song.theme.blue : '#26252a',
                    color: '#ffffff',
                    fontSize: item.isVocalise ? 48 : 64,
                    fontWeight: 500,
                    lineHeight: 1.24,
                    borderRadius: 56,
                    padding: '36px 52px',
                    boxShadow: isSent
                      ? `0 0 ${Math.round(60 + energy * 30)}px rgba(10,132,255,0.58)`
                      : '0 12px 36px rgba(0,0,0,0.45)',
                    opacity: bubbleOpacity,
                    transform: `translateY(${bubbleSlideY}px) scale(${bubbleScale})`,
                    transformOrigin: isSent ? 'right center' : 'left center',
                  }}
                >
                  {item.text}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom Fake iMessage Input Pill */}
      <div
        style={{
          position: 'absolute',
          bottom: 220,
          left: 72,
          right: 72,
          height: 96,
          borderRadius: 48,
          border: '2px solid rgba(255,255,255,0.22)',
          backgroundColor: '#121216',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingLeft: 44,
          paddingRight: 20,
        }}
      >
        <span style={{ fontSize: 40, color: '#636366' }}>iMessage</span>
        <div
          style={{
            width: 66,
            height: 66,
            borderRadius: '50%',
            backgroundColor: song.theme.blue,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          <svg width={34} height={34} viewBox="0 0 24 24" fill="none">
            <path
              d="M12 19V5M12 5L6 11M12 5L18 11"
              stroke="#ffffff"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>

      <FilmGrain energy={energy} dark grainOpacity={0.04} />
    </AbsoluteFill>
  );
};
