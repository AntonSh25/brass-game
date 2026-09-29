import type { UseConnection } from '../net/useConnection';

/** Заглушка стола — 3D-сцена появится в Task 3. */
export function Table({ conn }: { conn: UseConnection }): JSX.Element {
  return (
    <div className="lobby">
      <h1>Стол</h1>
      <p>
        Игра в комнате {conn.room} началась. Здесь будет игровой стол (Task 3).
      </p>
    </div>
  );
}
