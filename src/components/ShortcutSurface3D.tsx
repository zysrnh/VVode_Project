import React from 'react';
import { AbsoluteFill, Easing, interpolate } from 'remotion';
import { FONT_INTER, FONT_MONO } from '../fonts';
import type { LyricLine } from '../types/song';

export type ShortcutSurfaceKind = 'commandPalette' | 'findWidget' | 'terminal';

export interface ShortcutSurfacePalette {
  bg: string;
  bandBgRgb: string;
  bandTopEdgeRgb: string;
  bandLeftAccentRgb: string;
  stringColor: string;
  stringGlowRgb: string;
  emotionalWordColor: string;
  emotionalWordGlowRgb: string;
  climaxCommentColor: string;
  climaxGlowRgb: string;
  caretColor: string;
  caretGlowRgb: string;
  rimPrimaryRgb: string;
}

export interface ShortcutSurfaceProps {
  kind: ShortcutSurfaceKind;
  line: LyricLine;
  lineIndex: number;
  timeSec: number;
  nextLineStart: number | null;
  fileName: string;
  isEnglish: boolean;
  palette: ShortcutSurfacePalette;
  outroGlowFade: number;
  caretBreathOpacity: number;
}

export function getShortcutSurfaceKind(
  idx: number,
  totalLines: number
): ShortcutSurfaceKind | null {
  if (totalLines < 6) return null;
  const cmdIdx = Math.min(totalLines - 3, Math.max(2, Math.round(totalLines * 0.36)));
  const findIdx = Math.min(totalLines - 2, Math.max(cmdIdx + 2, Math.round(totalLines * 0.6)));
  const termIdx = totalLines >= 7 ? totalLines - 2 : -1;

  if (idx === cmdIdx) return 'commandPalette';
  if (idx === findIdx) return 'findWidget';
  if (idx === termIdx && termIdx > findIdx) return 'terminal';
  return null;
}

function getSurfaceWindow(line: LyricLine, nextLineStart: number | null) {
  const enterStart = Math.max(0, line.start - 0.56);
  const enterEnd = line.start + 0.14;
  const rawEnd = Math.max(line.start + 0.65, line.end);
  const exitEnd =
    nextLineStart !== null
      ? Math.min(rawEnd + 0.72, nextLineStart - 0.04)
      : rawEnd + 0.72;
  const exitStart = Math.max(enterEnd + 0.25, exitEnd - 0.62);
  return { enterStart, enterEnd, exitStart, exitEnd };
}

export function computeShortcutOverlayStrength(
  line: LyricLine,
  timeSec: number,
  nextLineStart: number | null
): number {
  const { enterStart, enterEnd, exitStart, exitEnd } = getSurfaceWindow(line, nextLineStart);

  if (timeSec <= enterStart || timeSec >= exitEnd) return 0;
  if (timeSec < enterEnd) {
    return interpolate(timeSec, [enterStart, enterEnd], [0, 1], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.bezier(0.22, 1, 0.36, 1),
    });
  }
  if (timeSec > exitStart) {
    return interpolate(timeSec, [exitStart, exitEnd], [1, 0], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
      easing: Easing.bezier(0.4, 0, 0.2, 1),
    });
  }
  return 1;
}

function revealLyricPlain(
  line: LyricLine,
  timeSec: number,
  nextLineStart: number | null
): { visibleText: string; isTyping: boolean; smoothTextProgress: number } {
  const text = line.text;
  const start = line.start;
  const rawEnd = Math.max(start + 0.5, line.end);
  const maxSafeEnd =
    nextLineStart !== null ? Math.max(rawEnd, nextLineStart - 0.32) : rawEnd + 0.42;
  const end = Math.min(maxSafeEnd, rawEnd + 0.35);

  if (timeSec < start) return { visibleText: '', isTyping: false, smoothTextProgress: 0 };
  if (timeSec >= end) return { visibleText: text, isTyping: false, smoothTextProgress: 1 };

  const words = line.words;
  if (words && words.length > 0) {
    const wFirst = words[0].start;
    const wLast = Math.max(wFirst + 0.2, words[words.length - 1].end);
    const wSpan = wLast - wFirst;
    const dur = end - start;

    let searchPos = 0;
    const spans = words.map((w) => {
      const found = text.toLowerCase().indexOf(w.text.toLowerCase(), searchPos);
      const cStart = found >= 0 ? found : searchPos;
      const cEnd = Math.min(text.length, cStart + w.text.length);
      searchPos = Math.min(text.length, cEnd + 1);
      const tStart = start + ((w.start - wFirst) / wSpan) * dur;
      const tEnd = start + ((w.end - wFirst) / wSpan) * dur;
      return { cStart, cEnd, tStart, tEnd };
    });

    let charPos = 0;
    for (let i = 0; i < spans.length; i++) {
      const sp = spans[i];
      if (timeSec >= sp.tEnd) {
        charPos = sp.cEnd;
        if (i < spans.length - 1 && charPos < text.length) {
          charPos = Math.min(text.length, sp.cEnd + 1);
        }
      } else if (timeSec >= sp.tStart) {
        const u = (timeSec - sp.tStart) / Math.max(0.06, sp.tEnd - sp.tStart);
        const eased = Easing.bezier(0.36, 0.26, 0.64, 0.74)(Math.max(0, Math.min(1, u)));
        charPos = sp.cStart + eased * Math.max(1, sp.cEnd - sp.cStart);
        break;
      } else {
        break;
      }
    }
    const count = Math.max(1, Math.min(text.length, Math.ceil(charPos)));
    return {
      visibleText: text.slice(0, count),
      isTyping: true,
      smoothTextProgress: Math.min(1, Math.max(0, charPos / Math.max(1, text.length))),
    };
  }

  const u = (timeSec - start) / Math.max(0.2, end - start);
  const eased = Easing.bezier(0.36, 0.26, 0.64, 0.74)(Math.max(0, Math.min(1, u)));
  const count = Math.max(1, Math.min(text.length, Math.ceil(eased * text.length)));
  return {
    visibleText: text.slice(0, count),
    isTyping: true,
    smoothTextProgress: eased,
  };
}

/**
 * Floating 3D Antigravity IDE Surfaces (Command Palette, Find Bar, Integrated Terminal).
 * Authentic real-IDE chrome with zero keycap overlays & continuous 60fps Steadicam glide.
 */
export const ShortcutSurface3D: React.FC<ShortcutSurfaceProps> = ({
  kind,
  line,
  timeSec,
  nextLineStart,
  fileName,
  palette,
  outroGlowFade,
  caretBreathOpacity,
}) => {
  const { enterStart, enterEnd, exitStart, exitEnd } = getSurfaceWindow(line, nextLineStart);
  const rawStrength = computeShortcutOverlayStrength(line, timeSec, nextLineStart);
  const strength = rawStrength * outroGlowFade;
  if (strength <= 0.004) return null;

  const { visibleText, isTyping, smoothTextProgress } = revealLyricPlain(
    line,
    timeSec,
    nextLineStart
  );

  // 100% continuous 60fps time progress across the entire surface lifecycle (ZERO per-character jitter!)
  const motionT = interpolate(timeSec, [enterStart, exitEnd], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.sin),
  });

  // Smooth separate enter & exit depth curves so arrival & departure feel cinematic and weightless
  const enterEase = interpolate(timeSec, [enterStart, enterEnd], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });
  const exitEase = interpolate(timeSec, [exitStart, exitEnd], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.4, 0, 0.2, 1),
  });

  // Silky Steadicam micro-drift
  const driftX = Math.sin(timeSec * 0.55) * 1.1;
  const driftY = Math.cos(timeSec * 0.48) * 0.85;

  let rotY = 0;
  let rotX = 0;
  let rotZ = 0;

  if (kind === 'commandPalette') {
    rotY = -12 + motionT * 11 + driftX;
    rotX = 9.5 - motionT * 4.5 + driftY;
    rotZ = -2.0 + motionT * 1.4;
  } else if (kind === 'findWidget') {
    rotY = 13 - motionT * 12 + driftX;
    rotX = 7.5 - motionT * 3.8 + driftY;
    rotZ = 2.1 - motionT * 1.5;
  } else {
    rotY = -9.5 + motionT * 14 + driftX;
    rotX = -8.5 + motionT * 5.2 + driftY;
    rotZ = -1.8 + motionT * 2.1;
  }

  const panelScale =
    0.92 + enterEase * 0.08 - exitEase * 0.045 + motionT * 0.032;
  const enterOffsetY = (1 - enterEase) * (kind === 'terminal' ? 54 : -36);
  const exitOffsetY = exitEase * (kind === 'terminal' ? 40 : -28);
  const panelY = enterOffsetY + exitOffsetY;
  const panelZ = (enterEase - 1) * 48 - exitEase * 36;
  const glareShift = -42 + motionT * 144;
  const lyricFontSize = line.text.length > 36 ? 30 : line.text.length > 26 ? 34 : 38;

  const cmdItems = [
    { label: 'Antigravity: Open Agent Manager', shortcut: 'Ctrl+Shift+A' },
    { label: `Antigravity: Run ${fileName}`, shortcut: 'F5' },
    { label: 'Editor: Format Document', shortcut: 'Shift+Alt+F' },
  ];

  return (
    <AbsoluteFill
      style={{
        pointerEvents: 'none',
        zIndex: 24,
        justifyContent: 'center',
        alignItems: 'center',
        perspective: 820,
        perspectiveOrigin: '50% 50%',
        opacity: strength,
      }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          transformStyle: 'preserve-3d',
          transform: `translate3d(0px, ${panelY.toFixed(2)}px, ${panelZ.toFixed(
            2
          )}px) scale(${panelScale.toFixed(5)}) rotateX(${rotX.toFixed(
            3
          )}deg) rotateY(${rotY.toFixed(3)}deg) rotateZ(${rotZ.toFixed(3)}deg)`,
        }}
      >
        {/* SURFACE 1: Antigravity Command Palette */}
        {kind === 'commandPalette' && (
          <div
            style={{
              position: 'relative',
              width: 876,
              borderRadius: 12,
              overflow: 'hidden',
              backgroundColor: 'rgba(13, 15, 23, 0.96)',
              border: `1px solid rgba(${palette.bandTopEdgeRgb}, 0.28)`,
              boxShadow: `0 42px 96px rgba(0, 0, 0, 0.92), 0 0 56px rgba(${palette.rimPrimaryRgb}, 0.16)`,
            }}
          >
            {/* Smooth sweeping glass reflection */}
            <div
              style={{
                position: 'absolute',
                inset: -40,
                background:
                  'linear-gradient(112deg, transparent 36%, rgba(255,255,255,0.075) 50%, transparent 64%)',
                transform: `translateX(${glareShift.toFixed(2)}%)`,
                pointerEvents: 'none',
              }}
            />

            {/* Antigravity Quick Input Bar */}
            <div
              style={{
                padding: '18px 20px',
                borderBottom: '1px solid rgba(148, 163, 184, 0.14)',
                backgroundColor: 'rgba(17, 20, 31, 0.92)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                  padding: '15px 18px',
                  borderRadius: 8,
                  backgroundColor: 'rgba(8, 10, 16, 0.94)',
                  border: `1.5px solid rgba(${palette.bandLeftAccentRgb}, 0.68)`,
                  boxShadow: `0 0 22px rgba(${palette.stringGlowRgb}, 0.16)`,
                }}
              >
                <span
                  style={{
                    fontFamily: FONT_MONO,
                    fontSize: 30,
                    fontWeight: 700,
                    color: `rgb(${palette.bandLeftAccentRgb})`,
                  }}
                >
                  &gt;
                </span>
                <div
                  style={{
                    fontFamily: FONT_MONO,
                    fontSize: lyricFontSize,
                    fontWeight: 600,
                    lineHeight: 1.25,
                    color: palette.stringColor,
                    textShadow: `0 0 22px rgba(${palette.stringGlowRgb}, 0.7)`,
                    flex: 1,
                    wordBreak: 'break-word',
                  }}
                >
                  <span>{visibleText}</span>
                  <span
                    style={{
                      display: 'inline-block',
                      width: 3.5,
                      height: '1.1em',
                      backgroundColor: palette.caretColor,
                      marginLeft: 3,
                      verticalAlign: '-0.14em',
                      boxShadow: `0 0 16px 2px rgba(${palette.caretGlowRgb}, 0.92)`,
                      opacity: isTyping ? 1 : caretBreathOpacity,
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Authentic Antigravity Command Rows */}
            <div style={{ padding: '10px 12px 12px' }}>
              {cmdItems.map((item, cIdx) => {
                const selected = cIdx === 0;
                return (
                  <div
                    key={cIdx}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '13px 16px',
                      borderRadius: 6,
                      backgroundColor: selected
                        ? `rgba(${palette.bandBgRgb}, 0.62)`
                        : 'transparent',
                      borderLeft: selected
                        ? `2.5px solid rgb(${palette.bandLeftAccentRgb})`
                        : '2.5px solid transparent',
                      marginBottom: 3,
                    }}
                  >
                    <span
                      style={{
                        fontFamily: FONT_INTER,
                        fontSize: 21,
                        fontWeight: selected ? 600 : 400,
                        color: selected ? '#f8fafc' : 'rgba(148, 163, 184, 0.56)',
                      }}
                    >
                      {item.label}
                    </span>
                    <span
                      style={{
                        fontFamily: FONT_MONO,
                        fontSize: 16,
                        color: selected
                          ? 'rgba(226, 232, 240, 0.72)'
                          : 'rgba(148, 163, 184, 0.34)',
                      }}
                    >
                      {item.shortcut}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* SURFACE 2: Antigravity Inline Find Bar (pure real IDE widget, no loud header) */}
        {kind === 'findWidget' && (
          <div
            style={{
              position: 'relative',
              width: 876,
              borderRadius: 12,
              overflow: 'hidden',
              backgroundColor: 'rgba(13, 15, 23, 0.96)',
              border: `1px solid rgba(${palette.bandTopEdgeRgb}, 0.3)`,
              boxShadow: `0 40px 92px rgba(0, 0, 0, 0.92), 0 0 54px rgba(${palette.emotionalWordGlowRgb}, 0.16)`,
              padding: '18px 20px',
            }}
          >
            <div
              style={{
                position: 'absolute',
                inset: -40,
                background:
                  'linear-gradient(112deg, transparent 36%, rgba(255,255,255,0.075) 50%, transparent 64%)',
                transform: `translateX(${glareShift.toFixed(2)}%)`,
                pointerEvents: 'none',
              }}
            />

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 14,
                padding: '15px 18px',
                borderRadius: 8,
                backgroundColor: 'rgba(8, 10, 16, 0.94)',
                border: `1.5px solid rgba(${palette.bandLeftAccentRgb}, 0.68)`,
                boxShadow: `0 0 22px rgba(${palette.stringGlowRgb}, 0.16)`,
              }}
            >
              {/* Crisp minimal search icon */}
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                style={{ flexShrink: 0, opacity: 0.72 }}
              >
                <circle
                  cx="11"
                  cy="11"
                  r="7"
                  stroke={`rgb(${palette.bandLeftAccentRgb})`}
                  strokeWidth="2.2"
                />
                <line
                  x1="16.4"
                  y1="16.4"
                  x2="21"
                  y2="21"
                  stroke={`rgb(${palette.bandLeftAccentRgb})`}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>

              <div
                style={{
                  fontFamily: FONT_MONO,
                  fontSize: lyricFontSize,
                  fontWeight: 600,
                  lineHeight: 1.25,
                  color: palette.stringColor,
                  textShadow: `0 0 22px rgba(${palette.stringGlowRgb}, 0.72)`,
                  flex: 1,
                  wordBreak: 'break-word',
                }}
              >
                <span>{visibleText}</span>
                <span
                  style={{
                    display: 'inline-block',
                    width: 3.5,
                    height: '1.1em',
                    backgroundColor: palette.caretColor,
                    marginLeft: 3,
                    verticalAlign: '-0.14em',
                    boxShadow: `0 0 16px 2px rgba(${palette.caretGlowRgb}, 0.92)`,
                    opacity: isTyping ? 1 : caretBreathOpacity,
                  }}
                />
              </div>

              {/* Subtle IDE match status + Aa / ab / .* */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                <span
                  style={{
                    fontFamily: FONT_MONO,
                    fontSize: 16,
                    color:
                      smoothTextProgress >= 0.8
                        ? 'rgba(226, 232, 240, 0.72)'
                        : 'rgba(148, 163, 184, 0.45)',
                    marginRight: 4,
                  }}
                >
                  {smoothTextProgress >= 0.8 ? '1 of 1' : '0 of 0'}
                </span>
                {['Aa', 'ab', '.*'].map((flag, fIdx) => (
                  <div
                    key={flag}
                    style={{
                      padding: '5px 8px',
                      borderRadius: 5,
                      fontFamily: FONT_MONO,
                      fontSize: 15,
                      fontWeight: 600,
                      color: fIdx === 0 ? '#f8fafc' : 'rgba(148,163,184,0.48)',
                      backgroundColor:
                        fIdx === 0 ? `rgba(${palette.bandBgRgb}, 0.88)` : 'rgba(255,255,255,0.03)',
                      border:
                        fIdx === 0
                          ? `1px solid rgba(${palette.bandLeftAccentRgb}, 0.65)`
                          : '1px solid rgba(148,163,184,0.14)',
                    }}
                  >
                    {flag}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* SURFACE 3: Antigravity Integrated Terminal */}
        {kind === 'terminal' && (
          <div
            style={{
              position: 'relative',
              width: 884,
              borderRadius: 12,
              overflow: 'hidden',
              backgroundColor: 'rgba(10, 12, 19, 0.96)',
              border: `1px solid rgba(${palette.bandTopEdgeRgb}, 0.28)`,
              boxShadow: `0 44px 100px rgba(0, 0, 0, 0.92), 0 0 56px rgba(${palette.climaxGlowRgb}, 0.16)`,
            }}
          >
            <div
              style={{
                position: 'absolute',
                inset: -40,
                background:
                  'linear-gradient(112deg, transparent 36%, rgba(255,255,255,0.07) 50%, transparent 64%)',
                transform: `translateX(${glareShift.toFixed(2)}%)`,
                pointerEvents: 'none',
              }}
            />

            {/* Antigravity Terminal Tab Strip */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '13px 22px',
                borderBottom: '1px solid rgba(148, 163, 184, 0.13)',
                backgroundColor: 'rgba(15, 18, 28, 0.94)',
                fontFamily: FONT_MONO,
                fontSize: 16,
              }}
            >
              <div style={{ display: 'flex', gap: 24 }}>
                <span style={{ color: 'rgba(148, 163, 184, 0.4)' }}>PROBLEMS</span>
                <span style={{ color: 'rgba(148, 163, 184, 0.4)' }}>OUTPUT</span>
                <span
                  style={{
                    color: '#f8fafc',
                    fontWeight: 700,
                    borderBottom: `2px solid rgb(${palette.bandLeftAccentRgb})`,
                    paddingBottom: 4,
                  }}
                >
                  TERMINAL
                </span>
              </div>
              <span style={{ color: 'rgba(148, 163, 184, 0.62)' }}>antigravity · zsh</span>
            </div>

            {/* Clean Shell Prompt & Output */}
            <div style={{ padding: '22px 26px 28px', fontFamily: FONT_MONO }}>
              <div
                style={{
                  fontSize: 20,
                  color: 'rgba(148, 163, 184, 0.62)',
                  marginBottom: 16,
                  display: 'flex',
                  gap: 10,
                }}
              >
                <span style={{ color: `rgb(${palette.bandLeftAccentRgb})` }}>~/src</span>
                <span style={{ color: 'rgba(148, 163, 184, 0.48)' }}>$</span>
                <span>{`node ${fileName}`}</span>
              </div>

              <div
                style={{
                  fontSize: lyricFontSize,
                  fontWeight: 600,
                  lineHeight: 1.32,
                  color: palette.emotionalWordColor,
                  textShadow: `0 0 24px rgba(${palette.emotionalWordGlowRgb}, 0.78)`,
                  minHeight: 88,
                  wordBreak: 'break-word',
                }}
              >
                <span style={{ color: `rgb(${palette.bandLeftAccentRgb})`, marginRight: 12 }}>›</span>
                <span>{visibleText}</span>
                <span
                  style={{
                    display: 'inline-block',
                    width: 14,
                    height: '1.05em',
                    backgroundColor: palette.caretColor,
                    marginLeft: 6,
                    verticalAlign: '-0.14em',
                    boxShadow: `0 0 18px 2px rgba(${palette.caretGlowRgb}, 0.88)`,
                    opacity: isTyping ? 0.92 : caretBreathOpacity,
                  }}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};
