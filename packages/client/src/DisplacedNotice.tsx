/** Полноэкранное уведомление: эта вкладка вытеснена другой сессией того же места. */
export function DisplacedNotice({ onTakeOver }: { onTakeOver: () => void }): JSX.Element {
  return (
    <div className="lobby">
      <h1>Игра открыта в другой вкладке</h1>
      <p>Это место сейчас управляется из другой вкладки или устройства.</p>
      <button onClick={onTakeOver}>Играть здесь</button>
    </div>
  );
}
