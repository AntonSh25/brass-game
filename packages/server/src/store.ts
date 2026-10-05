import { mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Room, type RoomJSON } from './room';

/**
 * Хранение комнат на диске: по файлу `<код>.json` на комнату. Запись
 * атомарная (временный файл + rename), чтобы при падении процесса посреди
 * записи на диске оставалась прежняя целая версия.
 */
export class RoomStore {
  constructor(private readonly dir: string) {
    mkdirSync(dir, { recursive: true });
  }

  save(room: Room): void {
    const file = join(this.dir, `${room.code}.json`);
    const tmp = `${file}.tmp`;
    writeFileSync(tmp, JSON.stringify(room.toJSON()));
    renameSync(tmp, file);
  }

  /** Все сохранённые комнаты; повреждённые файлы пропускаются с предупреждением. */
  loadAll(): Room[] {
    const rooms: Room[] = [];
    for (const name of readdirSync(this.dir)) {
      if (!name.endsWith('.json')) continue;
      try {
        const json = JSON.parse(readFileSync(join(this.dir, name), 'utf8')) as RoomJSON;
        rooms.push(Room.fromJSON(json));
      } catch (err) {
        console.warn(`RoomStore: не удалось загрузить ${name} — пропускаю`, err);
      }
    }
    return rooms;
  }
}
