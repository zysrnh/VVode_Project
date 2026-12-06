import React from 'react';
import { interpolate } from 'remotion';

interface TypewriterProps {
  text: string;
  frame: number;
  startFrame?: number;
  windowFrames: number;
  caretColor?: string;
  caretStyle?: 'line' | 'block';
  caretWidth?: number;
  showCaret?: boolean;
  style?: React.CSSProperties;
  highlightLastWords?: {
    count: number;
    color: string;
    underline?: 'crimson' | 'yellow' | 'none';
  };
}

export const Typewriter: React.FC<TypewriterProps> = ({
  text,
  frame,
  startFrame = 0,
  windowFrames,
  caretColor = '#ffffff',
  caretStyle = 'line',
  caretWidth = 5,
  showCaret = true,
  style,
  highlightLastWords,
}) => {
  const localFrame = Math.max(0, frame - startFrame);
  // Completes by 70% of its window
  const typingFrames = Math.max(6, Math.round(windowFrames * 0.7));
  const progress = interpolate(localFrame, [0, typingFrames], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const charCount = Math.floor(progress * text.length);
  const visibleText = text.slice(0, charCount);
  const caretOn = showCaret && Math.floor(frame / 15) % 2 === 0;

  let normalPart = visibleText;
  let accentPart = '';
  let accentProgress = 0;

  if (highlightLastWords && highlightLastWords.count > 0) {
    const words = text.split(' ');
    const splitWordIdx = Math.max(0, words.length - highlightLastWords.count);
    const prefixFull = words.slice(0, splitWordIdx).join(' ');
    const splitCharIdx = prefixFull.length > 0 ? prefixFull.length + 1 : 0;

    if (charCount > splitCharIdx) {
      normalPart = visibleText.slice(0, splitCharIdx);
      accentPart = visibleText.slice(splitCharIdx);
      const accentTotalChars = Math.max(1, text.length - splitCharIdx);
      accentProgress = Math.min(1, accentPart.length / accentTotalChars);
    }
  }

  const underlineColor =
    highlightLastWords?.underline === 'crimson'
      ? '#b3123a'
      : highlightLastWords?.underline === 'yellow'
        ? '#ffd60a'
        : null;

  const underlineDashLen = 460;
  const underlineOffset = underlineDashLen * (1 - accentProgress);

  return (
    <span style={{ ...style, whiteSpace: 'pre-wrap' }}>
      {normalPart}
      {accentPart && highlightLastWords && (
        <span
          style={{
            color: highlightLastWords.color,
            position: 'relative',
            display: 'inline-block',
          }}
        >
          {accentPart}
          {underlineColor && accentProgress > 0.05 && (
            <svg
              viewBox="0 0 440 28"
              preserveAspectRatio="none"
              style={{
                position: 'absolute',
                left: -4,
                right: -4,
                bottom: -14,
                width: 'calc(100% + 8px)',
                height: 22,
                overflow: 'visible',
              }}
            >
              <path
                d="M 4 16 Q 110 4, 220 14 T 436 12"
                fill="none"
                stroke={underlineColor}
                strokeWidth={highlightLastWords.underline === 'yellow' ? 10 : 7}
                strokeLinecap="round"
                strokeDasharray={underlineDashLen}
                strokeDashoffset={underlineOffset}
              />
            </svg>
          )}
        </span>
      )}
      {showCaret && (
        <span
          style={{
            display: 'inline-block',
            width: caretStyle === 'block' ? '0.52em' : caretWidth,
            height: '0.95em',
            backgroundColor: caretColor,
            marginLeft: 4,
            verticalAlign: '-0.1em',
            opacity: caretOn ? 1 : 0,
          }}
        />
      )}
    </span>
  );
};
