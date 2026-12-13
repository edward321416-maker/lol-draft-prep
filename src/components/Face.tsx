import { useState, type CSSProperties } from "react";
import { portraitUrl } from "../champions/portraits";
import { useChampionName, useI18n } from "../i18n";
import { LANE_POSITIONS, type Lane, type LaneSet, type Position } from "../model/game-record";

const initials = (display: string) => Array.from(display.replace(/[^\p{L}\p{N}]/gu, "")).slice(0, 2).join("");

/**
 * A champion's portrait. When there is no portrait for the champion, or the image fails to load, the face shows the
 * first letters of the name instead, and its label still carries the name and the role, so the champion is never
 * identified by a picture alone. `decorative` hides it from assistive technology where the name is written next to it.
 */
export function Face({
  name,
  position,
  size = 40,
  tone,
  struck = false,
  decorative = false,
  className = "",
}: {
  name: string;
  position?: Position;
  size?: number;
  tone?: "ours" | "theirs" | "reference";
  struck?: boolean;
  decorative?: boolean;
  className?: string;
}) {
  const nameOf = useChampionName();
  const { t } = useI18n();
  const url = portraitUrl(name);
  const [failed, setFailed] = useState<string | null>(null);
  const shown = url !== undefined && failed !== url;
  const display = nameOf(name);
  const label = position ? `${display} (${t.position[position]})` : display;
  return (
    <span
      className={`face${tone ? ` ${tone}` : ""}${struck ? " struck" : ""}${shown ? "" : " no-portrait"} ${className}`.trim()}
      style={{ "--sz": `${size}px` } as CSSProperties}
      data-champion={name}
      data-portrait={shown ? "yes" : "no"}
      {...(decorative ? { "aria-hidden": true } : { role: "img", "aria-label": label })}
      title={decorative ? undefined : label}
    >
      {shown ? (
        <img src={url} alt="" draggable={false} onError={() => setFailed(url)} />
      ) : (
        <span className="face-text" aria-hidden="true">
          {initials(display)}
        </span>
      )}
    </span>
  );
}

/** A face with the champion's name, and the role under it when one is given. */
export function ChampionLine({
  name,
  position,
  size = 40,
  tone,
  note,
  className = "",
}: {
  name: string;
  position?: Position;
  size?: number;
  tone?: "ours" | "theirs" | "reference";
  note?: string;
  className?: string;
}) {
  const nameOf = useChampionName();
  const { t } = useI18n();
  return (
    <span className={`champion-line ${className}`.trim()}>
      <Face name={name} position={position} size={size} tone={tone} decorative />
      <span className="champion-text">
        <b>{nameOf(name)}</b>
        {(position || note) && <small>{[position ? t.position[position] : null, note].filter(Boolean).join(" · ")}</small>}
      </span>
    </span>
  );
}

/** The faces of a lane's set (one champion in top and mid, two in the bot lane) with their names under them. */
export function LaneSetFaces({
  lane,
  set,
  tone,
  size = 56,
}: {
  lane: Lane;
  set: LaneSet;
  tone: "ours" | "theirs" | "reference";
  size?: number;
}) {
  const nameOf = useChampionName();
  const positions = LANE_POSITIONS[lane].filter((position) => set[position]);
  return (
    <span className="set-faces">
      <span className="set-faces-row">
        {positions.map((position) => (
          <Face key={position} name={set[position]!} position={position} size={size} tone={tone} decorative />
        ))}
      </span>
      <b className="set-names">{positions.map((position) => nameOf(set[position]!)).join(" · ")}</b>
    </span>
  );
}
