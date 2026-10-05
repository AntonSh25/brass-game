import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, test, vi } from 'vitest';
import { Room } from '../src/room';
import { RoomStore } from '../src/store';

const dirs: string[] = [];
function tempDir(): string {
  const d = mkdtempSync(join(tmpdir(), 'brass-store-'));
  dirs.push(d);
  return d;
}
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function startedRoom(code: string): Room {
  const r = new Room(code, 7);
  const a = r.addPlayer('Алиса');
  r.addBot(a.id);
  r.start(a.id);
  return r;
}

test('save + loadAll: комната восстанавливается с тем же состоянием', () => {
  const dir = tempDir();
  const store = new RoomStore(dir);
  const room = startedRoom('ABCDE');
  store.save(room);
  const [loaded] = new RoomStore(dir).loadAll();
  expect(loaded!.code).toBe('ABCDE');
  expect(loaded!.viewFor('p0')).toEqual(room.viewFor('p0'));
  expect(loaded!.isBot('p1')).toBe(true);
});

test('после записи во временный файл не остаётся мусора (атомарная запись)', () => {
  const dir = tempDir();
  new RoomStore(dir).save(startedRoom('FGHJK'));
  expect(readdirSync(dir)).toEqual(['FGHJK.json']);
});

test('битый файл пропускается с предупреждением, остальные загружаются (Review Focus 1)', () => {
  const dir = tempDir();
  const store = new RoomStore(dir);
  store.save(startedRoom('KLMNP'));
  writeFileSync(join(dir, 'QRSTU.json'), '{ сломано');
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const loaded = new RoomStore(dir).loadAll();
  expect(loaded.map((r) => r.code)).toEqual(['KLMNP']);
  expect(warn).toHaveBeenCalled();
  warn.mockRestore();
});

test('несуществующий каталог создаётся', () => {
  const dir = join(tempDir(), 'nested', 'rooms');
  const store = new RoomStore(dir);
  expect(store.loadAll()).toEqual([]);
  store.save(startedRoom('VWXYZ'));
  expect(readdirSync(dir)).toEqual(['VWXYZ.json']);
});
