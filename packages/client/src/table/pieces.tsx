import { useTexture } from '@react-three/drei';
import { useLayoutEffect, useRef } from 'react';
import type { Group } from 'three';
import { SRGBColorSpace, type Texture } from 'three';
import type { Era, LinkId, MerchantId, PlacedTile, SellableIndustry, SlotId } from '@brass/engine';
import type { PlayerColor } from '@brass/server/src/protocol';
import { useAppear, useChangeAnimation } from '../anim/hooks';
import { MERCHANT_BEER, linkArt, merchantArt, tileArt } from '../art/art';
import { linkPos, merchantPos, slotPos } from '../layout/layout';
import { marketCellPos, occupiedCells, type MarketKind } from '../layout/markets';

// 3D-фишки на игровом поле: жетоны предприятий (TilePiece), связи
// (LinkPiece) и кучки ресурсов на них/у торговцев (ResourceStack).
// Все координаты берутся из layout.ts (мировые координаты поля), сами
// компоненты — чистый рендер по данным `PlayerView`, без побочных эффектов.

const TILE_WIDTH = 0.42;
const TILE_HEIGHT = 0.05;
const TILE_DEPTH = 0.42;
const TILE_FLIPPED_SIDE = '#1b140c';

/** Анимации фишек (мс) и высота, с которой опускается новый жетон. */
const TILE_DROP_MS = 350;
const TILE_DROP_HEIGHT = 0.6;
const TILE_FLIP_MS = 400;
const LINK_GROW_MS = 300;

/** Текстура арта в sRGB (иначе цвета жетонов выглядят выцветшими). */
export function useArt(url: string): Texture {
  const texture = useTexture(url);
  useLayoutEffect(() => {
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    texture.needsUpdate = true;
  }, [texture]);
  return texture;
}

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
  /** Hex-цвет владельца (см. theme/colors.ts) — борта плашки. */
  color: string;
  /** Цвет владельца как id набора арта (tiles/<color>/...). */
  playerColor: PlayerColor;
  /** Анимировать появление (жетон построен после входа в партию). */
  animate?: boolean;
}

/**
 * Жетон предприятия: тонкая плашка, сверху — оригинальный арт жетона (лицо;
 * после переворота — оборот с ОП и доходом), борта — цвет владельца (у
 * перевёрнутого — тёмные). Ресурсы (кубы/бочки) лежат поверх лица.
 */
export function TilePiece({
  slot,
  tile,
  color,
  playerColor,
  animate = false,
}: TilePieceProps): JSX.Element | null {
  const texture = useArt(
    tileArt(playerColor, tile.industry, tile.level, tile.flipped ? 'back' : 'front'),
  );
  const dropRef = useRef<Group>(null);
  const flipRef = useRef<Group>(null);
  // Новый жетон опускается на слот; перевёрнутый — проворачивается вокруг
  // своей длинной оси (сначала виден тёмный низ, затем оборот с артом).
  useAppear(animate, TILE_DROP_MS, (k) => {
    if (dropRef.current) dropRef.current.position.y = (1 - k) * TILE_DROP_HEIGHT;
  });
  useChangeAnimation(tile.flipped, TILE_FLIP_MS, (k) => {
    if (flipRef.current) flipRef.current.rotation.z = Math.PI * (1 - k);
  });
  // I6 (final-fix-brief.md): `slotPos` бросает исключение, если для `slot`
  // нет координат в разметке поля — пропускаем ЭТОТ жетон и логируем,
  // остальное поле продолжает рисоваться.
  let pos: [number, number, number];
  try {
    pos = slotPos(slot);
  } catch (err) {
    console.warn(`TilePiece: нет координат слота «${slot}» в разметке поля`, err);
    return null;
  }
  const resourceKind = resourceKindFor(tile.industry);
  const side = tile.flipped ? TILE_FLIPPED_SIDE : color;
  const topY = TILE_HEIGHT;

  return (
    <group position={pos}>
      <group ref={dropRef}>
        <group ref={flipRef} position={[0, TILE_HEIGHT / 2, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[TILE_WIDTH, TILE_HEIGHT, TILE_DEPTH]} />
            {/* Порядок граней box: +x, −x, +y (верх — арт), −y, +z, −z. */}
            <meshStandardMaterial attach="material-0" color={side} roughness={0.7} />
            <meshStandardMaterial attach="material-1" color={side} roughness={0.7} />
            <meshStandardMaterial attach="material-2" map={texture} roughness={0.55} />
            <meshStandardMaterial attach="material-3" color={side} roughness={0.7} />
            <meshStandardMaterial attach="material-4" color={side} roughness={0.7} />
            <meshStandardMaterial attach="material-5" color={side} roughness={0.7} />
          </mesh>
        </group>

        {!tile.flipped && resourceKind && tile.resources > 0 && (
          <ResourceStack
            kind={resourceKind}
            count={tile.resources}
            at={[0.06, topY + 0.035, 0.08]}
          />
        )}
      </group>
    </group>
  );
}

export interface LinkPieceProps {
  link: LinkId;
  /** Hex-цвет владельца связи — борта плашки. */
  color: string;
  /** Цвет владельца как id набора арта. */
  playerColor: PlayerColor;
  /** Анимировать появление (связь проложена после входа в партию). */
  animate?: boolean;
  /** Текущая эпоха партии: связи предыдущей эпохи снимаются с поля при её
   * окончании (см. era.ts startRailEra), поэтому все связи во `view.links`
   * построены в текущую эпоху — era одна на все LinkPiece. */
  era: Era;
}

const LINK_WIDTH = 0.52;
const LINK_HEIGHT = 0.04;
const LINK_DEPTH = 0.24;

/** Жетон связи: плашка, повёрнутая по направлению связи, сверху — арт баржи (каналы) или паровоза (ж/д). */
export function LinkPiece({
  link,
  color,
  playerColor,
  era,
  animate = false,
}: LinkPieceProps): JSX.Element | null {
  const texture = useArt(linkArt(playerColor, era));
  const growRef = useRef<Group>(null);
  useAppear(animate, LINK_GROW_MS, (k) => {
    growRef.current?.scale.setScalar(Math.max(0.001, k));
  });
  // I6: тот же guard, что и в TilePiece — не рушить рендер всей доски.
  let pos: [number, number, number];
  let angle: number;
  try {
    ({ pos, angle } = linkPos(link));
  } catch (err) {
    console.warn(`LinkPiece: нет координат связи «${link}» в разметке поля`, err);
    return null;
  }

  return (
    <group position={pos} rotation={[0, angle, 0]}>
      <group ref={growRef}>
        <mesh position={[0, LINK_HEIGHT / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[LINK_WIDTH, LINK_HEIGHT, LINK_DEPTH]} />
          <meshStandardMaterial attach="material-0" color={color} roughness={0.7} />
          <meshStandardMaterial attach="material-1" color={color} roughness={0.7} />
          <meshStandardMaterial attach="material-2" map={texture} roughness={0.55} />
          <meshStandardMaterial attach="material-3" color={color} roughness={0.7} />
          <meshStandardMaterial attach="material-4" color={color} roughness={0.7} />
          <meshStandardMaterial attach="material-5" color={color} roughness={0.7} />
        </mesh>
      </group>
    </group>
  );
}

/** Плитка торговца: размер под напечатанное место на поле и шаг между двумя местами одного торговца. */
const MERCHANT_TILE = 0.44;
const MERCHANT_STEP = 0.47;
const MERCHANT_Y = 0.03;
const BEER_W = 0.13;
const BEER_H = 0.16;

export interface MerchantPieceProps {
  merchant: MerchantId;
  /** Номер места у торговца (0 или 1) и сколько всего мест — для смещения от центра блока. */
  index: number;
  count: number;
  accepts: readonly SellableIndustry[];
  /** На месте лежит бочка пива торговца (бонус при продаже с ней). */
  beer: boolean;
}

/**
 * Плитка торговца на поле: арт показывает, какие товары он покупает
 * (хлопок / мануфактура / гончарная / любой / никакие); бочка пива, пока она
 * есть, лежит в углу плитки.
 */
export function MerchantPiece({
  merchant,
  index,
  count,
  accepts,
  beer,
}: MerchantPieceProps): JSX.Element | null {
  const tileTexture = useArt(merchantArt(accepts));
  const beerTexture = useArt(MERCHANT_BEER);
  let base: [number, number, number];
  try {
    base = merchantPos(merchant);
  } catch (err) {
    console.warn(`MerchantPiece: нет координат торговца «${merchant}» в разметке поля`, err);
    return null;
  }
  const x = base[0] + (index - (count - 1) / 2) * MERCHANT_STEP;

  return (
    <group position={[x, MERCHANT_Y, base[2]]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[MERCHANT_TILE, MERCHANT_TILE]} />
        <meshStandardMaterial map={tileTexture} roughness={0.6} />
      </mesh>
      {beer && (
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[
            MERCHANT_TILE / 2 - BEER_W / 2 - 0.02,
            0.004,
            -MERCHANT_TILE / 2 + BEER_H / 2 + 0.05,
          ]}
        >
          <planeGeometry args={[BEER_W, BEER_H]} />
          <meshStandardMaterial map={beerTexture} roughness={0.6} />
        </mesh>
      )}
    </group>
  );
}

const MARKET_CUBE = 0.12;
const MARKET_CUBE_COLOR: Record<MarketKind, string> = { coal: '#4a4744', iron: '#d9732f' };

/** Кубики на рыночной шкале угля или железа: по одному в каждой занятой клетке поля. */
export function MarketCubes({ kind, count }: { kind: MarketKind; count: number }): JSX.Element {
  return (
    <group>
      {occupiedCells(kind, count).map((i) => {
        const [x, y, z] = marketCellPos(kind, i);
        return (
          <mesh key={i} position={[x, y + MARKET_CUBE / 2, z]} castShadow>
            <boxGeometry args={[MARKET_CUBE, MARKET_CUBE, MARKET_CUBE]} />
            <meshStandardMaterial
              color={MARKET_CUBE_COLOR[kind]}
              roughness={kind === 'coal' ? 0.8 : 0.45}
            />
          </mesh>
        );
      })}
    </group>
  );
}
