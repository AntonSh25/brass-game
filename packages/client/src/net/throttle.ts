/**
 * Троттлинг с гарантированным финальным (trailing) вызовом: первый вызов
 * проходит немедленно (leading), последующие вызовы внутри окна `ms`
 * подавляются, но последний набор аргументов запоминается и функция
 * вызывается им ровно один раз по истечении окна — так курсор соперника
 * никогда не «залипает» на устаревшей точке (см. task-7-brief.md, Step 1:
 * `presence` не чаще ~20 раз/с, но последняя позиция всегда доходит).
 *
 * Чистая обёртка без побочных эффектов, кроме собственно вызовов `fn` и
 * `setTimeout`/`clearTimeout` — тестируется через `vi.useFakeTimers()`.
 */
export function throttle<Args extends unknown[]>(
  fn: (...args: Args) => void,
  ms: number,
): (...args: Args) => void {
  let lastCallAt = -Infinity;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pendingArgs: Args | null = null;

  function invoke(args: Args): void {
    lastCallAt = Date.now();
    fn(...args);
  }

  return (...args: Args) => {
    const now = Date.now();
    const elapsed = now - lastCallAt;

    if (elapsed >= ms) {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      pendingArgs = null;
      invoke(args);
      return;
    }

    pendingArgs = args;
    if (timer === null) {
      timer = setTimeout(() => {
        timer = null;
        const args2 = pendingArgs;
        pendingArgs = null;
        if (args2 !== null) {
          invoke(args2);
        }
      }, ms - elapsed);
    }
  };
}
