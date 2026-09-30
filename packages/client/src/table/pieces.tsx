import { RoundedBox, Text } from '@react-three/drei';
import type { Era, LinkId, PlacedTile, SlotId } from '@brass/engine';
import { linkPos, slotPos } from '../layout/layout';
import { industryShortLabel, romanNumeral } from '../hud/format';
import { TILE_FLIPPED_COLOR } from '../theme/colors';

// 3D-фишки на игровом поле: жетоны предприятий (TilePiece), связи
// (LinkPiece) и кучки ресурсов на них/у торговцев (ResourceStack).
// Все координаты берутся из layout.ts (мировые координаты поля), сами
// компоненты — чистый рендер по данным `PlayerView`, без побочных эффектов.

const TILE_WIDTH = 0.42;
const TILE_HEIGHT = 0.06;
const TILE_DEPTH = 0.42;
const TILE_TEXT_COLOR = '#f5ecd8';
const TILE_BORDER_COLOR = '#d4af37';
const FONT_BOLD = '/fonts/PT_Serif-Web-Bold.ttf';

/** Вид ресурса, который может лежать на жетоне предприятия (кубы угля/железа, бочки пива). */
export type ResourceKind = 'coal' | 'iron' | 'beer';

const RESOURCE_MESH: Record<ResourceKind, { color: string }> = {
  coal: { color: '#1a1a1a' },
  iron: { color: '#c9662b' },
  beer: { color: '#6b4423' },
};

/** Отрасль, добывающая ресурс, изображаемый на жетоне (остальные отрасли — cotton/manufacturer/pottery — ничего не хранят). */
function resourceKindFor(industry: PlacedTile['industry']): ResourceKind | null {
  if (industry === 'coal') return 'coal';
  if (industry === 'iron') return 'iron';
  if (industry === 'brewery') return 'beer';
  return null;
}

export interface ResourceStackProps {
  kind: ResourceKind;
  count: number;
  /** Позиция центра кучки — либо мировая (для торговцев), либо локальная относительно родительской `<group>` (на жетоне). */
  at: readonly [number, number, number];
}

/**
 * Раскладывает до `count` мелких мешей (кубы угля/железа, цилиндры-бочки
 * пива) сеткой вокруг точки `at`. Используется и на жетонах предприятий
 * (кубы добычи), и у торговцев (`view.merchants[m][i].beer`).
 */
export function ResourceStack({ kind, count, at }: ResourceStackProps): JSX.Element | null {
  if (count <= 0) return null;
  const { color } = RESOURCE_MESH[kind];
  const spacing = 0.1;
  const cols = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / cols);

  const items = [];
  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = at[0] + (col - (cols - 1) / 2) * spacing;
    const z = at[2] + (row - (rows - 1) / 2) * spacing;
    const y = at[1];
    items.push(
      kind === 'beer' ? (
        <mesh key={i} position={[x, y, z]} castShadow>
          <cylinderGeometry args={[0.025, 0.025, 0.05, 10]} />
          <meshStandardMaterial color={color} roughness={0.7} />
        </mesh>
      ) : (
        <mesh key={i} position={[x, y, z]} castShadow>
          <boxGeometry args={[0.07, 0.07, 0.07]} />
          <meshStandardMaterial color={color} roughness={0.5} />
        </mesh>
      ),
    );
  }
  return <group>{items}</group>;
}

export interface TilePieceProps {
  slot: SlotId;
  tile: PlacedTile;
  /** Hex-цвет владельца (см. theme/colors.ts) — используется для лицевой стороны, не флиппнутой. */
  color: string;
}

/**
 * Жетон предприятия: скруглённая плашка цвета владельца с надписью
 * (сокращение отрасли + римский уровень) и ресурсами (кубы/бочки) сверху.
 * Перевёрнутый (`flipped`) жетон — тёмная сторона на золотой окантовке,
 * без надписи и ресурсов (к моменту переворота ресурсов на жетоне не остаётся).
 */
export function TilePiece({ slot, tile, color }: TilePieceProps): JSX.Element | null {
  // I6 (final-fix-brief.md): `slotPos` бросает исключение, если для `slot`
  // нет координат в разметке поля (см. layout.ts `requireEntry`) — раньше
  // это падало прямо в рендер и валило всё дерево `Board`/`Table` (спасал бы
  // только ErrorBoundary целиком поверх стола). Пропускаем ЭТОТ жетон и
  // логируем — остальное поле продолжает рисоваться.
  let pos: [number, number, number];
  try {
    pos = slotPos(slot);
  } catch (err) {
    console.warn(`TilePiece: нет координат слота «${slot}» в разметке поля`, err);
    return null;
  }
  const resourceKind = resourceKindFor(tile.industry);

  // Перевёрнутый жетон приподнят на золотой «окантовке» — более широкой и
  // низкой плашке под основной, видимой снаружи как тонкая рамка сверху.
  const borderHeight = tile.flipped ? TILE_HEIGHT * 0.5 : 0;
  const mainY = borderHeight + TILE_HEIGHT / 2;
  const topY = mainY + TILE_HEIGHT / 2;

  return (
    <group position={pos}>
      {tile.flipped && (
        <RoundedBox
          args={[TILE_WIDTH + 0.04, borderHeight, TILE_DEPTH + 0.04]}
          radius={0.03}
          smoothness={2}
          position={[0, borderHeight / 2, 0]}
        >
          <meshStandardMaterial color={TILE_BORDER_COLOR} roughness={0.3} metalness={0.6} />
        </RoundedBox>
      )}

      <RoundedBox
        args={[TILE_WIDTH, TILE_HEIGHT, TILE_DEPTH]}
        radius={0.04}
        smoothness={4}
        position={[0, mainY, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color={tile.flipped ? TILE_FLIPPED_COLOR : color} roughness={0.6} />
      </RoundedBox>

      {!tile.flipped && (
        <Text
          position={[0, topY + 0.001, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          fontSize={0.075}
          lineHeight={1.1}
          color={TILE_TEXT_COLOR}
          anchorX="center"
          anchorY="middle"
          textAlign="center"
          font={FONT_BOLD}
          maxWidth={TILE_WIDTH}
        >
          {`${industryShortLabel(tile.industry)}\n${romanNumeral(tile.level)}`}
        </Text>
      )}

      {!tile.flipped && resourceKind && tile.resources > 0 && (
        <ResourceStack kind={resourceKind} count={tile.resources} at={[0, topY + 0.025, 0]} />
      )}
    </group>
  );
}

export interface LinkPieceProps {
  link: LinkId;
  /** Hex-цвет владельца связи. */
  color: string;
  /** Текущая эпоха партии: связи предыдущей эпохи полностью снимаются с поля
   * при её окончании (см. era.ts startRailEra), поэтому все связи,
   * присутствующие в `view.links`, всегда построены в ТЕКУЩУЮ эпоху — era
   * одна на все LinkPiece, не нужно хранить её на каждой связи отдельно. */
  era: Era;
}

const LINK_WIDTH = 0.55;
const LINK_HEIGHT = 0.05;
const LINK_DEPTH = 0.16;
const CANAL_STRIPE_COLOR = '#2f5d8a';
const RAIL_STRIPE_COLOR = '#2a2a2a';

/**
 * Жетон связи: плашка цвета владельца, повёрнутая по направлению связи, с
 * полосой-эпохой сверху (синяя — канал, тёмная «шпальная» — ж/д).
 */
export function LinkPiece({ link, color, era }: LinkPieceProps): JSX.Element | null {
  // I6: тот же guard, что и в TilePiece выше — не рушить рендер всей доски
  // из-за одной отсутствующей записи в разметке.
  let pos: [number, number, number];
  let angle: number;
  try {
    ({ pos, angle } = linkPos(link));
  } catch (err) {
    console.warn(`LinkPiece: нет координат связи «${link}» в разметке поля`, err);
    return null;
  }
  const stripeColor = era === 'canal' ? CANAL_STRIPE_COLOR : RAIL_STRIPE_COLOR;

  return (
    <group position={pos} rotation={[0, angle, 0]}>
      <mesh position={[0, LINK_HEIGHT / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[LINK_WIDTH, LINK_HEIGHT, LINK_DEPTH]} />
        <meshStandardMaterial color={color} roughness={0.6} />
      </mesh>
      <mesh position={[0, LINK_HEIGHT + 0.003, 0]}>
        <boxGeometry args={[LINK_WIDTH * 0.9, 0.006, LINK_DEPTH * 0.3]} />
        <meshStandardMaterial color={stripeColor} roughness={0.5} />
      </mesh>
    </group>
  );
}
