import type { KeyboardEvent } from "react";
import { useI18n } from "../i18n";
import { axisPosition, nearestScene, type TimeAxis } from "../logic/sceneFocus";
import { formatClock, type Scene } from "../logic/scenes";

/** Scenes closer than this share of the rail put their labels on two rows, so no label covers another. */
const CROWDED = 0.12;

/**
 * The time rail under the map. Its spacing is the game clock: a scene twenty seconds later is drawn twenty seconds
 * later, and only the stretch of the window that has scenes is drawn (the note says which). A slider moves between the
 * scenes (arrows step one scene, a drag goes to the nearest one); each scene is also a stop on the rail that can be
 * pressed, and the stop of the jungler's first involvement carries a star. A hatched band marks the time before the feed
 * tracks movement.
 */
export function SceneRail({
  scenes,
  index,
  axis,
  first,
  trackedFrom,
  windowSeconds,
  valueText,
  titleOf,
  onPick,
}: {
  scenes: readonly Scene[];
  index: number;
  axis: TimeAxis;
  /** The second of the first involvement, when there is one. */
  first: number | null;
  trackedFrom: number;
  windowSeconds: number;
  valueText: string;
  titleOf: (scene: Scene) => string;
  onPick: (index: number) => void;
}) {
  const { t } = useI18n();
  const current = scenes[Math.max(index, 0)];
  const position = (seconds: number) => `calc(var(--thumb) / 2 + ${axisPosition(axis, seconds)} * (100% - var(--thumb)))`;

  // Alternate rows for labels that would touch.
  const rows: number[] = [];
  scenes.forEach((scene, i) => {
    const here = axisPosition(axis, scene.event.t);
    const previous = i > 0 ? axisPosition(axis, scenes[i - 1]!.event.t) : -1;
    rows.push(i > 0 && here - previous < CROWDED ? 1 - rows[i - 1]! : 0);
  });

  function onKey(event: KeyboardEvent<HTMLInputElement>) {
    const step = event.key === "ArrowLeft" || event.key === "ArrowDown" || event.key === "PageDown" ? -1 : event.key === "ArrowRight" || event.key === "ArrowUp" || event.key === "PageUp" ? 1 : 0;
    if (step !== 0) {
      event.preventDefault();
      onPick(Math.min(scenes.length - 1, Math.max(0, index + step)));
    } else if (event.key === "Home") {
      event.preventDefault();
      onPick(0);
    } else if (event.key === "End") {
      event.preventDefault();
      onPick(scenes.length - 1);
    }
  }

  const gapTo = trackedFrom > axis.start ? Math.min(trackedFrom, axis.end) : null;
  return (
    <div className="rail" role="group" aria-label={t.focus.rail.label} data-testid="rail">
      <div className="rail-track">
        {gapTo !== null && (
          <span
            className="rail-gap"
            title={t.focus.rail.gap(formatClock(trackedFrom))}
            style={{ left: position(axis.start), width: `calc(${axisPosition(axis, gapTo) - axisPosition(axis, axis.start)} * (100% - var(--thumb)))` }}
          />
        )}
        <input
          type="range"
          min={axis.start}
          max={axis.end}
          step={1}
          value={current ? current.event.t : axis.start}
          aria-label={t.playback.slider}
          aria-valuetext={valueText}
          onKeyDown={onKey}
          onChange={(event) => onPick(nearestScene(scenes, Number(event.target.value)))}
        />
      </div>
      <ol className="rail-stops">
        {scenes.map((scene, i) => {
          const isFirst = first !== null && scene.engages && Math.round(scene.event.t) === Math.round(first);
          return (
            <li key={scene.eventIndex} className={`${scene.engages ? "engage" : ""}${i === index ? " current" : ""}${isFirst ? " first" : ""}`.trim()} data-row={rows[i]} style={{ left: position(scene.event.t) }}>
              <button type="button" className="stop" tabIndex={-1} data-time={scene.event.t} aria-label={`${formatClock(scene.event.t)} ${titleOf(scene)}`} aria-pressed={i === index} onClick={() => onPick(i)}>
                <span className="stop-tick" aria-hidden="true" />
                <span className="stop-time">
                  {isFirst ? "★ " : ""}
                  {formatClock(scene.event.t)}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="rail-note" data-testid="rail-note">
        {axis.partial ? t.focus.rail.partial(formatClock(axis.start), formatClock(axis.end), formatClock(windowSeconds)) : t.focus.rail.axis(formatClock(axis.start), formatClock(axis.end))}
      </p>
    </div>
  );
}
