import { Component, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * Граница отрисовки (I6, final-fix-brief.md): без неё исключение в рендере
 * 3D-стола (например, при повреждённой разметке поля — см. TilePiece/
 * LinkPiece guards в table/pieces.tsx) или в лобби валит всё React-дерево до
 * белого экрана. Оборачивает `<Table>` и лобби по отдельности (см. App.tsx),
 * чтобы сбой одного не требовал показывать этот экран поверх другого.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown, info: unknown): void {
    // eslint-disable-next-line no-console
    console.error('Ошибка отображения:', error, info);
  }

  private reload = (): void => {
    location.reload();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="lobby error-boundary">
          <h1>Ошибка отображения — перезагрузите страницу</h1>
          <button onClick={this.reload}>Перезагрузить</button>
        </div>
      );
    }
    return this.props.children;
  }
}
