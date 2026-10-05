import { randomInt } from 'node:crypto';
import { Room } from './room';

// Без O/0/I/1 — чтобы код комнаты нельзя было спутать при озвучивании/наборе.
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 5;

// Комнаты живут в памяти процесса вечно — нет вытеснения по таймауту или
// завершению игры (комнат мало). Чтобы партии переживали перезапуск
// сервера, server.ts сохраняет их через RoomStore и поднимает при старте (`add`).
/** Реестр активных комнат — по коду из 5 символов [A-Z2-9]. */
export class RoomRegistry {
  private rooms = new Map<string, Room>();

  create(): Room {
    let code: string;
    do {
      code = Array.from({ length: CODE_LENGTH }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');
    } while (this.rooms.has(code));
    const seed = randomInt(2 ** 31);
    const room = new Room(code, seed);
    this.rooms.set(code, room);
    return room;
  }

  /** Добавить уже существующую комнату (загруженную с диска). */
  add(room: Room): void {
    this.rooms.set(room.code, room);
  }

  all(): Room[] {
    return [...this.rooms.values()];
  }

  get(code: string): Room | undefined {
    return this.rooms.get(code);
  }
}
