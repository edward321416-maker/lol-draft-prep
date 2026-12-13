import { Component, type ErrorInfo, type ReactNode } from "react";
import { useI18n } from "../i18n";
import type { Messages } from "../i18n/en";

interface Props {
  t: Messages;
  children: ReactNode;
}

interface State {
  failed: boolean;
}

class Boundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("Draft Prep screen failed", error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const { t } = this.props;
    return (
      <div className="status-line error" role="alert">
        <p>{t.error.body}</p>
        <button type="button" className="chip" onClick={() => window.location.reload()}>
          {t.error.reload}
        </button>
      </div>
    );
  }
}

/** A failure while drawing the screen shows a message and a reload button instead of a blank page. */
export function ErrorBoundary({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  return <Boundary t={t}>{children}</Boundary>;
}
