import { Html } from '@react-three/drei';
import type { Action } from '@brass/engine';
import type { ReactNode } from 'react';
import { linkPos, slotPos } from '../layout/layout';
import type { Vec3 } from './hover';

const POPUP_LIFT = 0.25;

/** Точка на поле, у которой показывать подтверждение хода; `null` — у хода нет цели на поле (заём, пас, развитие, разведка). */
export function draftAnchor(draft: Action): Vec3 | null {
  try {
    switch (draft.type) {
      case 'build':
        return slotPos(draft.slot);
      case 'network':
        return linkPos(draft.links[draft.links.length - 1]!).pos;
      case 'sell': {
        const last = draft.sales[draft.sales.length - 1];
        return last ? slotPos(last.slot) : null;
      }
      default:
        return null;
    }
  } catch {
    return null;
  }
}

/** HTML-окно, привязанное к точке на 3D-поле (drei `Html`) — для подтверждения хода у его цели. */
export function MovePopup({ at, children }: { at: Vec3; children: ReactNode }): JSX.Element {
  return (
    <Html position={[at[0], at[1] + POPUP_LIFT, at[2]]} zIndexRange={[20, 10]} style={{ transform: 'translate(-50%, -100%)' }}>
      {children}
    </Html>
  );
}
