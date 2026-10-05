import type { PlayerView } from '@brass/engine';
import { useCallback, useEffect, useRef, useState } from 'react';
import { playSound, setSoundEnabled, soundEnabled } from './player';
import { soundsFor } from './sounds';

/** Озвучка смены `view` + переключатель звука (запоминается в браузере). */
export function useGameSounds(view: PlayerView): { on: boolean; toggle: () => void } {
  const [on, setOn] = useState(soundEnabled);
  const prev = useRef<PlayerView | null>(null);

  useEffect(() => {
    const sounds = soundsFor(prev.current, view);
    prev.current = view;
    if (!on) return;
    sounds.forEach((id, i) => setTimeout(() => playSound(id), i * 250));
  }, [view, on]);

  const toggle = useCallback(() => {
    setOn((cur) => {
      setSoundEnabled(!cur);
      return !cur;
    });
  }, []);

  return { on, toggle };
}
