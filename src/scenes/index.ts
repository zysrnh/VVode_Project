import type React from 'react';
import type { SceneId } from '../types/song';
import { CalendarScene } from './CalendarScene';
import { CodeScene } from './CodeScene';
import { ControlCenterScene } from './ControlCenterScene';
import { HeartbreakScene } from './HeartbreakScene';
import { ImessageScene } from './ImessageScene';
import { IntroScene } from './IntroScene';
import { LockscreenScene } from './LockscreenScene';
import { NotesScene } from './NotesScene';
import { PlayerScene } from './PlayerScene';
import type { SceneProps } from './types';
import { WhooshScene } from './WhooshScene';
import { WordScene } from './WordScene';

export const SCENE_COMPONENTS: Record<SceneId, React.FC<SceneProps>> = {
  intro: IntroScene,
  code: CodeScene,
  imessage: ImessageScene,
  word: WordScene,
  player: PlayerScene,
  calendar: CalendarScene,
  whoosh: WhooshScene,
  controlCenter: ControlCenterScene,
  heartbreak: HeartbreakScene,
  notes: NotesScene,
  lockscreen: LockscreenScene,
};
