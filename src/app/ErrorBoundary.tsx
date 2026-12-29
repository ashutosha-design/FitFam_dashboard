import { Component, type ReactNode } from 'react';

/** Keeps the menu usable if a page fails to draw. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error(error);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="gate card stk">
        <h1>This page could not be shown</h1>
        <p>Your saved data is safe. Reload to try again.</p>
        <div className="act">
          <button type="button" className="pri big" onClick={() => location.reload()}>
            Reload
          </button>
        </div>
      </div>
    );
  }
}
