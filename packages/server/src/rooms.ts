import { randomInt } from 'node:crypto';
import { Room } from './room';

// Без O/0/I/1 — чтобы код комнаты нельзя было спутать при озвучивании/наборе.
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 5;

// MVP: комнаты живут в памяти процесса вечно — нет вытеснения (eviction) по
// таймауту/неактивности/завершению игры. Это осознанный компромисс для
// прототипа (процесс перезапускается редко, комнат мало); вытеснение —
// будущая работа, если понадобится долгоживущий сервер.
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

  get(code: string): Room | undefined {
    return this.rooms.get(code);
  }
}
