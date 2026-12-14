import type { Dispatch } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "../i18n";
import type { Action, Screen } from "../state/app";

const SCREENS: readonly Screen[] = ["lanes", "board", "scene"];

/**
 * The three screens as tabs. Moving between them keeps every choice made on the others. The tabs sit in the masthead's bar
 * (the element with id "mast-nav") when it is on the page, so one bar holds the brand, the screens and the language.
 */
export function ScreenNav({ screen, dispatch }: { screen: Screen; dispatch: Dispatch<Action> }) {
  const { t } = useI18n();
  const slot = document.getElementById("mast-nav");
  const nav = (
    <nav className="screen-nav" aria-label={t.nav.label}>
      <div className="screen-nav-inner">
        {SCREENS.map((id) => (
          <button
            key={id}
            type="button"
            className="tab"
            data-screen={id}
            aria-current={screen === id ? "page" : undefined}
            onClick={() => dispatch({ type: "goto", screen: id })}
          >
            {t.nav[id]}
          </button>
        ))}
      </div>
    </nav>
  );
  return slot ? createPortal(nav, slot) : nav;
}
