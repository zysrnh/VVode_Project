import React from 'react';
import { AbsoluteFill, interpolate, random, Sequence, useCurrentFrame } from 'remotion';
import { getTransitionForBoundary } from '../scene-library';
import type { PlanItem, TransitionKind } from '../types/song';

const TRANSITION_DURATION = 10;

const GlitchSliceOverlay: React.FC<{ seed: number }> = ({ seed }) => {
  const frame = useCurrentFrame();
  const peak = Math.sin((frame / (TRANSITION_DURATION - 1)) * Math.PI);
  const slashX = interpolate(frame, [0, TRANSITION_DURATION - 1], [-400, 1480]);

  const slices = Array.from({ length: 7 }, (_, i) => {
    const top = Math.round(random(`gs-y-${seed}-${i}`) * 1750);
    const height = Math.round(60 + random(`gs-h-${seed}-${i}`) * 180);
    const shift = (random(`gs-x-${seed}-${i}-${frame}`) - 0.5) * 140 * peak;
    const isRed = i % 2 === 0;
    return { top, height, shift, isRed };
  });

  return (
    <AbsoluteFill style={{ pointerEvents: 'none', overflow: 'hidden' }}>
      {slices.map((s, idx) => (
        <div
          key={idx}
          style={{
            position: 'absolute',
            left: -120,
            right: -120,
            top: s.top,
            height: s.height,
            transform: `translateX(${s.shift}px) skewY(-18deg)`,
            background: s.isRed
              ? `rgba(229, 72, 77, ${(0.34 * peak).toFixed(3)})`
              : `rgba(10, 132, 255, ${(0.34 * peak).toFixed(3)})`,
            mixBlendMode: 'screen',
          }}
        />
      ))}
      {/* Diagonal bright light slash matching ref.mp4 */}
      <div
        style={{
          position: 'absolute',
          left: slashX,
          top: -300,
          width: 48,
          height: 2600,
          transform: 'rotate(28deg)',
          background:
            'linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,0.95), rgba(10,132,255,0.6), rgba(255,255,255,0))',
          boxShadow: '0 0 80px 24px rgba(255,255,255,0.75)',
          opacity: peak,
        }}
      />
    </AbsoluteFill>
  );
};

const WhiteFlashOverlay: React.FC = () => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 4, 5, 9], [0, 0.92, 0.92, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  return (
    <AbsoluteFill
      style={{
        pointerEvents: 'none',
        backgroundColor: '#ffffff',
        opacity,
      }}
    />
  );
};

const ZoomThroughOverlay: React.FC = () => {
  const frame = useCurrentFrame();
  const peak = Math.sin((frame / (TRANSITION_DURATION - 1)) * Math.PI);
  const scale = interpolate(frame, [0, 9], [0.4, 2.8]);

  return (
    <AbsoluteFill
      style={{
        pointerEvents: 'none',
        justifyContent: 'center',
        alignItems: 'center',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          width: 900,
          height: 900,
          borderRadius: '50%',
          border: '28px solid rgba(10, 132, 255, 0.55)',
          boxShadow:
            '0 0 120px 40px rgba(238, 243, 251, 0.8), inset 0 0 120px rgba(10, 132, 255, 0.45)',
          transform: `scale(${scale})`,
          opacity: peak * 0.9,
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: `radial-gradient(circle at 50% 50%, rgba(238,243,251,${(
            peak * 0.72
          ).toFixed(3)}) 0%, rgba(10,132,255,${(peak * 0.28).toFixed(3)}) 60%, transparent 100%)`,
        }}
      />
    </AbsoluteFill>
  );
};

const SpeedBlurOverlay: React.FC<{ seed: number }> = ({ seed }) => {
  const frame = useCurrentFrame();
  const peak = Math.sin((frame / (TRANSITION_DURATION - 1)) * Math.PI);
  const sweep = interpolate(frame, [0, 9], [-900, 1100]);

  return (
    <AbsoluteFill style={{ pointerEvents: 'none', overflow: 'hidden' }}>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundColor: `rgba(10, 132, 255, ${(peak * 0.22).toFixed(3)})`,
        }}
      />
      {Array.from({ length: 14 }, (_, i) => {
        const y = Math.round(random(`sb-y-${seed}-${i}`) * 1880);
        const h = Math.round(14 + random(`sb-h-${seed}-${i}`) * 36);
        const w = Math.round(550 + random(`sb-w-${seed}-${i}`) * 850);
        const offset = (random(`sb-o-${seed}-${i}`) - 0.5) * 500;
        const isLight = i % 3 !== 0;
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              top: y,
              left: sweep + offset,
              width: w,
              height: h,
              borderRadius: h,
              background: isLight
                ? `rgba(255,255,255,${(peak * 0.7).toFixed(3)})`
                : `rgba(10,132,255,${(peak * 0.75).toFixed(3)})`,
              filter: 'blur(8px)',
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};

const ShakeCutOverlay: React.FC<{ seed: number }> = ({ seed }) => {
  const frame = useCurrentFrame();
  const peak = Math.sin((frame / (TRANSITION_DURATION - 1)) * Math.PI);
  const dx = (random(`sc-x-${seed}-${frame}`) - 0.5) * 60 * peak;
  const dy = (random(`sc-y-${seed}-${frame}`) - 0.5) * 40 * peak;

  return (
    <AbsoluteFill
      style={{
        pointerEvents: 'none',
        transform: `translate(${dx}px, ${dy}px)`,
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: `linear-gradient(180deg, rgba(229,72,77,${(peak * 0.28).toFixed(
            3
          )}) 0%, rgba(255,255,255,${(peak * 0.45).toFixed(3)}) 50%, rgba(10,132,255,${(
            peak * 0.28
          ).toFixed(3)}) 100%)`,
          mixBlendMode: 'screen',
        }}
      />
      {Array.from({ length: 6 }, (_, i) => (
        <div
          key={i}
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: i * 320 + ((frame * 47) % 160),
            height: 8,
            backgroundColor: `rgba(255,255,255,${(peak * 0.6).toFixed(3)})`,
          }}
        />
      ))}
    </AbsoluteFill>
  );
};

const SingleTransition: React.FC<{ kind: TransitionKind; seed: number }> = ({ kind, seed }) => {
  switch (kind) {
    case 'glitchSlice':
      return <GlitchSliceOverlay seed={seed} />;
    case 'whiteFlash':
      return <WhiteFlashOverlay />;
    case 'zoomThrough':
      return <ZoomThroughOverlay />;
    case 'speedBlur':
      return <SpeedBlurOverlay seed={seed} />;
    case 'shakeCut':
      return <ShakeCutOverlay seed={seed} />;
  }
};

export const TransitionLayer: React.FC<{ scenes: PlanItem[]; fps: number }> = ({
  scenes,
  fps,
}) => {
  if (scenes.length < 2) return null;

  return (
    <AbsoluteFill style={{ pointerEvents: 'none', zIndex: 60 }}>
      {scenes.slice(0, -1).map((scene, idx) => {
        const nextScene = scenes[idx + 1];
        const boundaryFrame = Math.round(scene.endSec * fps);
        const startFrame = Math.max(0, boundaryFrame - Math.floor(TRANSITION_DURATION / 2));
        const kind = getTransitionForBoundary(scene.sceneId, nextScene.sceneId, idx);

        return (
          <Sequence
            key={`trans-${idx}-${scene.sceneId}-${nextScene.sceneId}`}
            from={startFrame}
            durationInFrames={TRANSITION_DURATION}
          >
            <SingleTransition kind={kind} seed={idx + 1} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
