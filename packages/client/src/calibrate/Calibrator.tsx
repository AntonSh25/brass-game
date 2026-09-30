import { LINKS, MERCHANTS, SLOTS } from '@brass/engine';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BoardLayout } from '../layout/layout';
import initialLayout from '../layout/board-layout.json';

/**
 * Калибратор координат доски (`#calibrate`). Плоская 2D-страница (SVG поверх
 * картинки поля), НЕ связана с 3D-сценой стола. Позволяет визуально сверить
 * и поправить `board-layout.json`: перетаскивание точек мышью, вращение угла
 * связи (Shift+колесо), масштабирование колесом, список ещё не размеченных
 * id, выгрузка результата в JSON-файл.
 */

const NATURAL_SIZE = 2048; // px, размер /board.webp (квадратное изображение)
const MIN_ZOOM = 0.3;
const MAX_ZOOM = 6;

type DragKind = 'slot' | 'merchant' | 'link';
interface DragState {
  kind: DragKind;
  id: string;
}

function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x));
}

export function Calibrator(): JSX.Element {
  const [layout, setLayout] = useState<BoardLayout>(
    () => structuredClone(initialLayout) as unknown as BoardLayout,
  );
  const [zoom, setZoom] = useState(1);
  const [selected, setSelected] = useState<{ kind: DragKind; id: string } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<DragState | null>(null);

  const unplacedSlots = useMemo(
    () => Object.keys(SLOTS).filter((id) => !layout.slots[id]),
    [layout.slots],
  );
  const unplacedLinks = useMemo(
    () => LINKS.map((l) => l.id).filter((id) => !layout.links[id]),
    [layout.links],
  );
  const unplacedMerchants = useMemo(
    () => MERCHANTS.map((m) => m.id).filter((id) => !layout.merchants[id]),
    [layout.merchants],
  );

  const imageToUv = useCallback((clientX: number, clientY: number): [number, number] => {
    const svg = svgRef.current;
    if (!svg) return [0, 0];
    const rect = svg.getBoundingClientRect();
    const u = clamp01((clientX - rect.left) / rect.width);
    const v = clamp01((clientY - rect.top) / rect.height);
    return [u, v];
  }, []);

  useEffect(() => {
    function onMove(e: PointerEvent): void {
      const drag = dragRef.current;
      if (!drag) return;
      const [u, v] = imageToUv(e.clientX, e.clientY);
      setLayout((prev) => {
        const next = { ...prev };
        if (drag.kind === 'slot') {
          next.slots = { ...prev.slots, [drag.id]: [u, v] };
        } else if (drag.kind === 'merchant') {
          next.merchants = { ...prev.merchants, [drag.id]: [u, v] };
        } else {
          const existing = prev.links[drag.id];
          const angle = existing ? existing[2] : 0;
          next.links = { ...prev.links, [drag.id]: [u, v, angle] };
        }
        return next;
      });
    }
    function onUp(): void {
      dragRef.current = null;
    }
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [imageToUv]);

  function startDrag(kind: DragKind, id: string): (e: React.PointerEvent) => void {
    return (e) => {
      e.stopPropagation();
      dragRef.current = { kind, id };
      setSelected({ kind, id });
    };
  }

  function onLinkWheel(id: string): (e: React.WheelEvent) => void {
    return (e) => {
      if (!e.shiftKey) return;
      e.preventDefault();
      e.stopPropagation();
      setLayout((prev) => {
        const existing = prev.links[id];
        if (!existing) return prev;
        const [u, v, angle] = existing;
        const step = (Math.PI / 36) * (e.deltaY > 0 ? 1 : -1); // 5° за «щелчок» колеса
        return { ...prev, links: { ...prev.links, [id]: [u, v, angle + step] } };
      });
    };
  }

  function onContainerWheel(e: React.WheelEvent): void {
    if (e.shiftKey) return; // обработано на конкретной связи
    e.preventDefault();
    const factor = e.deltaY > 0 ? 0.9 : 1.1;
    setZoom((z) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z * factor)));
  }

  function download(): void {
    const blob = new Blob([JSON.stringify(layout, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'board-layout.json';
    a.click();
    URL.revokeObjectURL(url);
  }

  const size = NATURAL_SIZE * zoom;
  const linkLen = 24; // px в координатах картинки (натуральный масштаб, не /zoom — см. viewBox)

  return (
    <div style={{ display: 'flex', height: '100vh', background: '#111', color: '#eee', fontFamily: 'sans-serif' }}>
      <div style={{ flex: '0 0 260px', overflowY: 'auto', padding: 12, borderRight: '1px solid #444' }}>
        <h2 style={{ marginTop: 0 }}>Калибратор поля</h2>
        <p style={{ fontSize: 12, opacity: 0.8 }}>
          Перетаскивание точки — меняет координаты. Для связи: перетаскивание двигает центр,
          Shift+колесо над связью — вращает угол дорожки. Колесо над полем — масштаб.
        </p>
        {selected && (
          <p style={{ fontSize: 12 }}>
            Выбрано: <code>{selected.kind}</code> <code>{selected.id}</code>
          </p>
        )}
        <button onClick={download} style={{ width: '100%', padding: 8, marginBottom: 16 }}>
          Скачать board-layout.json
        </button>
        <h3>Не размечено</h3>
        <UnplacedList title="Слоты" ids={unplacedSlots} />
        <UnplacedList title="Связи" ids={unplacedLinks} />
        <UnplacedList title="Торговцы" ids={unplacedMerchants} />
        {unplacedSlots.length === 0 && unplacedLinks.length === 0 && unplacedMerchants.length === 0 && (
          <p style={{ fontSize: 12, opacity: 0.7 }}>Всё размечено.</p>
        )}
      </div>
      <div style={{ flex: 1, overflow: 'auto' }} onWheel={onContainerWheel}>
        <svg
          ref={svgRef}
          width={size}
          height={size}
          viewBox={`0 0 ${NATURAL_SIZE} ${NATURAL_SIZE}`}
          style={{ display: 'block' }}
        >
          <image href="/board.webp" x={0} y={0} width={NATURAL_SIZE} height={NATURAL_SIZE} />
          {Object.entries(layout.slots).map(([id, [u, v]]) => {
            const x = u * NATURAL_SIZE;
            const y = v * NATURAL_SIZE;
            const isSel = selected?.kind === 'slot' && selected.id === id;
            return (
              <g key={id} onPointerDown={startDrag('slot', id)} style={{ cursor: 'grab' }}>
                <rect
                  x={x - 9}
                  y={y - 9}
                  width={18}
                  height={18}
                  fill="rgba(255,0,0,0.15)"
                  stroke={isSel ? '#fff' : '#ff3030'}
                  strokeWidth={isSel ? 3 : 1.5}
                />
                <text x={x + 11} y={y - 8} fontSize={10} fill="#ff6060">
                  {id}
                </text>
              </g>
            );
          })}
          {Object.entries(layout.links).map(([id, [u, v, angle]]) => {
            const x = u * NATURAL_SIZE;
            const y = v * NATURAL_SIZE;
            const dx = Math.cos(angle) * linkLen;
            const dy = Math.sin(angle) * linkLen;
            const isSel = selected?.kind === 'link' && selected.id === id;
            return (
              <g key={id} onPointerDown={startDrag('link', id)} onWheel={onLinkWheel(id)} style={{ cursor: 'grab' }}>
                <line
                  x1={x - dx}
                  y1={y - dy}
                  x2={x + dx}
                  y2={y + dy}
                  stroke={isSel ? '#fff' : '#30d030'}
                  strokeWidth={isSel ? 4 : 2.5}
                />
                <circle cx={x} cy={y} r={4} fill={isSel ? '#fff' : '#30d030'} />
                <text x={x + 6} y={y + 12} fontSize={10} fill="#60e060">
                  {id}
                </text>
              </g>
            );
          })}
          {Object.entries(layout.merchants).map(([id, [u, v]]) => {
            const x = u * NATURAL_SIZE;
            const y = v * NATURAL_SIZE;
            const isSel = selected?.kind === 'merchant' && selected.id === id;
            return (
              <g key={id} onPointerDown={startDrag('merchant', id)} style={{ cursor: 'grab' }}>
                <circle
                  cx={x}
                  cy={y}
                  r={11}
                  fill="rgba(0,120,255,0.15)"
                  stroke={isSel ? '#fff' : '#3090ff'}
                  strokeWidth={isSel ? 3 : 1.5}
                />
                <text x={x + 13} y={y - 9} fontSize={10} fill="#70b0ff">
                  {id}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

function UnplacedList({ title, ids }: { title: string; ids: string[] }): JSX.Element | null {
  if (ids.length === 0) return null;
  return (
    <div style={{ marginBottom: 12 }}>
      <h4 style={{ marginBottom: 4 }}>{title}</h4>
      <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12 }}>
        {ids.map((id) => (
          <li key={id}>{id}</li>
        ))}
      </ul>
    </div>
  );
}
