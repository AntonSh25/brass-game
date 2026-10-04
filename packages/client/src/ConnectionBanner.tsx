import type { ConnState } from './net/reducer';

/**
 * Баннер обрыва связи (I3, final-fix-brief.md): виден и на столе, и в лобби,
 * всегда, пока `status !== 'open'` — включая самое первое подключение
 * (`'connecting'`) и любой обрыв/переподключение (`'closed'`).
 */
export function ConnectionBanner({ status }: { status: ConnState['status'] }): JSX.Element | null {
  if (status === 'open') return null;
  return (
    <div className="connection-banner" role="status">
      Нет связи с сервером — переподключаемся…
    </div>
  );
}
