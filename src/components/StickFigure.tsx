import React from 'react';
import { interpolate, spring, useVideoConfig } from 'remotion';

export type StickFigurePose = 'walk' | 'collapse' | 'sit';

interface PoseAngles {
  rootX: number;
  rootY: number;
  bodyTilt: number; // degrees, 0 = upright, 90 = lying right
  headOffsetDeg: number;
  leftUpperArm: number;
  leftLowerArm: number;
  rightUpperArm: number;
  rightLowerArm: number;
  leftThigh: number;
  leftShin: number;
  rightThigh: number;
  rightShin: number;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpPose(a: PoseAngles, b: PoseAngles, t: number): PoseAngles {
  return {
    rootX: lerp(a.rootX, b.rootX, t),
    rootY: lerp(a.rootY, b.rootY, t),
    bodyTilt: lerp(a.bodyTilt, b.bodyTilt, t),
    headOffsetDeg: lerp(a.headOffsetDeg, b.headOffsetDeg, t),
    leftUpperArm: lerp(a.leftUpperArm, b.leftUpperArm, t),
    leftLowerArm: lerp(a.leftLowerArm, b.leftLowerArm, t),
    rightUpperArm: lerp(a.rightUpperArm, b.rightUpperArm, t),
    rightLowerArm: lerp(a.rightLowerArm, b.rightLowerArm, t),
    leftThigh: lerp(a.leftThigh, b.leftThigh, t),
    leftShin: lerp(a.leftShin, b.leftShin, t),
    rightThigh: lerp(a.rightThigh, b.rightThigh, t),
    rightShin: lerp(a.rightShin, b.rightShin, t),
  };
}

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function segmentEnd(x: number, y: number, length: number, angleDeg: number): [number, number] {
  // 0 deg = straight down (+y), positive = forward (+x)
  const rad = degToRad(angleDeg);
  return [x + Math.sin(rad) * length, y + Math.cos(rad) * length];
}

interface StickFigureProps {
  pose: StickFigurePose;
  frame: number;
  color?: string;
  strokeWidth?: number;
  scale?: number;
  walkDistance?: number;
  entryFrames?: number;
  style?: React.CSSProperties;
}

const STAND_POSE: PoseAngles = {
  rootX: 160,
  rootY: 160,
  bodyTilt: 4,
  headOffsetDeg: 6,
  leftUpperArm: -18,
  leftLowerArm: -8,
  rightUpperArm: 20,
  rightLowerArm: 14,
  leftThigh: -14,
  leftShin: -18,
  rightThigh: 16,
  rightShin: 8,
};

const KNEES_BEND_POSE: PoseAngles = {
  rootX: 160,
  rootY: 205,
  bodyTilt: 24,
  headOffsetDeg: 28,
  leftUpperArm: -35,
  leftLowerArm: -15,
  rightUpperArm: 42,
  rightLowerArm: 58,
  leftThigh: 38,
  leftShin: -58,
  rightThigh: 52,
  rightShin: -44,
};

const FALL_SIDE_POSE: PoseAngles = {
  rootX: 175,
  rootY: 245,
  bodyTilt: 68,
  headOffsetDeg: 18,
  leftUpperArm: 50,
  leftLowerArm: 75,
  rightUpperArm: 95,
  rightLowerArm: 120,
  leftThigh: 72,
  leftShin: 40,
  rightThigh: 86,
  rightShin: 60,
};

const LIE_POSE: PoseAngles = {
  rootX: 190,
  rootY: 274,
  bodyTilt: 90,
  headOffsetDeg: 0,
  leftUpperArm: 88,
  leftLowerArm: 105,
  rightUpperArm: 102,
  rightLowerArm: 90,
  leftThigh: 92,
  leftShin: 94,
  rightThigh: 86,
  rightShin: 82,
};

const SIT_POSE: PoseAngles = {
  rootX: 140,
  rootY: 210,
  bodyTilt: 16,
  headOffsetDeg: 38,
  leftUpperArm: 34,
  leftLowerArm: 72,
  rightUpperArm: 46,
  rightLowerArm: 84,
  leftThigh: 76,
  leftShin: -14,
  rightThigh: 64,
  rightShin: -8,
};

export const StickFigure: React.FC<StickFigureProps> = ({
  pose,
  frame,
  color = '#ffffff',
  strokeWidth = 8,
  scale = 1,
  walkDistance = 260,
  entryFrames = 14,
  style,
}) => {
  const { fps } = useVideoConfig();

  // Draw-on via stroke-dashoffset on entry
  const drawProgress = interpolate(frame, [0, Math.max(1, entryFrames)], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  let angles: PoseAngles = STAND_POSE;
  let translateX = 0;

  if (pose === 'walk') {
    const phase = frame * 0.24;
    const legSwing = Math.sin(phase) * 30;
    const armSwing = Math.sin(phase + Math.PI) * 28;
    const bob = Math.abs(Math.sin(phase)) * 8;
    translateX = interpolate(frame, [0, 95], [0, walkDistance], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    });

    angles = {
      rootX: 140,
      rootY: 162 - bob,
      bodyTilt: 10,
      headOffsetDeg: 8,
      leftUpperArm: armSwing,
      leftLowerArm: armSwing + 18,
      rightUpperArm: -armSwing,
      rightLowerArm: -armSwing + 16,
      leftThigh: legSwing,
      leftShin: legSwing - Math.max(0, -Math.cos(phase) * 26),
      rightThigh: -legSwing,
      rightShin: -legSwing - Math.max(0, Math.cos(phase) * 26),
    };
  } else if (pose === 'collapse') {
    const p1 = spring({
      frame: Math.max(0, frame - 8),
      fps,
      config: { damping: 14, stiffness: 120 },
    });
    const p2 = spring({
      frame: Math.max(0, frame - 22),
      fps,
      config: { damping: 13, stiffness: 110 },
    });
    const p3 = spring({
      frame: Math.max(0, frame - 34),
      fps,
      config: { damping: 15, stiffness: 140 },
    });

    const step1 = lerpPose(STAND_POSE, KNEES_BEND_POSE, p1);
    const step2 = lerpPose(step1, FALL_SIDE_POSE, p2);
    angles = lerpPose(step2, LIE_POSE, p3);
  } else {
    // 'sit': subtle breathing / head nod
    const breathe = Math.sin(frame * 0.08) * 3;
    angles = {
      ...SIT_POSE,
      headOffsetDeg: SIT_POSE.headOffsetDeg + breathe,
    };
  }

  // Build skeleton geometry from hip (rootX, rootY)
  const torsoLen = 74;
  const upperArmLen = 42;
  const lowerArmLen = 38;
  const thighLen = 52;
  const shinLen = 52;
  const headRadius = 26;

  // Torso goes UP from hip (-180 + bodyTilt)
  const torsoAngle = 180 - angles.bodyTilt;
  const [shoulderX, shoulderY] = segmentEnd(angles.rootX, angles.rootY, torsoLen, torsoAngle);

  // Head center sits above shoulders
  const neckAngle = torsoAngle - angles.headOffsetDeg * 0.4;
  const [headX, headY] = segmentEnd(shoulderX, shoulderY, headRadius + 10, neckAngle);

  // Arms from shoulder
  const [lElbowX, lElbowY] = segmentEnd(
    shoulderX,
    shoulderY,
    upperArmLen,
    angles.leftUpperArm
  );
  const [lHandX, lHandY] = segmentEnd(lElbowX, lElbowY, lowerArmLen, angles.leftLowerArm);

  const [rElbowX, rElbowY] = segmentEnd(
    shoulderX,
    shoulderY,
    upperArmLen,
    angles.rightUpperArm
  );
  const [rHandX, rHandY] = segmentEnd(rElbowX, rElbowY, lowerArmLen, angles.rightLowerArm);

  // Legs from hip
  const [lKneeX, lKneeY] = segmentEnd(angles.rootX, angles.rootY, thighLen, angles.leftThigh);
  const [lFootX, lFootY] = segmentEnd(lKneeX, lKneeY, shinLen, angles.leftShin);

  const [rKneeX, rKneeY] = segmentEnd(angles.rootX, angles.rootY, thighLen, angles.rightThigh);
  const [rFootX, rFootY] = segmentEnd(rKneeX, rKneeY, shinLen, angles.rightShin);

  const dashTotal = 260;
  const dashOffset = dashTotal * (1 - drawProgress);
  const headCircumference = Math.ceil(2 * Math.PI * headRadius);

  return (
    <svg
      width={340}
      height={320}
      viewBox="0 0 340 320"
      style={{
        overflow: 'visible',
        transform: `translateX(${translateX}px) scale(${scale})`,
        transformOrigin: 'center center',
        ...style,
      }}
    >
      {/* Head circle r=26 */}
      <circle
        cx={headX}
        cy={headY}
        r={headRadius}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={headCircumference}
        strokeDashoffset={headCircumference * (1 - drawProgress)}
      />

      {/* Torso */}
      <line
        x1={angles.rootX}
        y1={angles.rootY}
        x2={shoulderX}
        y2={shoulderY}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={dashTotal}
        strokeDashoffset={dashOffset}
      />

      {/* Left Arm */}
      <polyline
        points={`${shoulderX},${shoulderY} ${lElbowX},${lElbowY} ${lHandX},${lHandY}`}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={dashTotal}
        strokeDashoffset={dashOffset}
      />

      {/* Right Arm */}
      <polyline
        points={`${shoulderX},${shoulderY} ${rElbowX},${rElbowY} ${rHandX},${rHandY}`}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={dashTotal}
        strokeDashoffset={dashOffset}
      />

      {/* Left Leg */}
      <polyline
        points={`${angles.rootX},${angles.rootY} ${lKneeX},${lKneeY} ${lFootX},${lFootY}`}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={dashTotal}
        strokeDashoffset={dashOffset}
      />

      {/* Right Leg */}
      <polyline
        points={`${angles.rootX},${angles.rootY} ${rKneeX},${rKneeY} ${rFootX},${rFootY}`}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={dashTotal}
        strokeDashoffset={dashOffset}
      />
    </svg>
  );
};
