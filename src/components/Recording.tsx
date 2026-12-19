import { createContext, useContext, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { useI18n } from "../i18n";
import { recordingText } from "../i18n/recording";
import { fileAt, gameAt, parseGameTime, type SyncPoint } from "../logic/recording";
import { formatClock } from "../logic/scenes";

interface Recording { file: File; anchor: SyncPoint | null; position: number }
type Library = Map<string, Recording>;
const Recordings = createContext<{ library: Library; update: (key: string, file: File | null) => void } | null>(null);

/** A page-lifetime library of handles. No filenames, media or calibration data enter the memo store. */
export function RecordingProvider({ children }: { children: ReactNode }) {
  const [library, setLibrary] = useState<Library>(() => new Map());
  const linked = library.size > 0;
  useEffect(() => {
    if (!linked) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [linked]);
  function update(key: string, file: File | null) {
    setLibrary(previous => {
      const next = new Map(previous);
      if (file) next.set(key, { file, anchor: null, position: 0 });
      else next.delete(key);
      return next;
    });
  }
  return <Recordings.Provider value={{ library, update }}>{children}</Recordings.Provider>;
}

export function useRecording(key: string) {
  const context = useContext(Recordings);
  return {
    recording: context?.library.get(key),
    assign: (file: File | null) => context?.update(key, file),
  };
}

/** Only the currently mounted player and a pending format check own temporary browser URLs. */
function attach(video: HTMLVideoElement, file: File) {
  const url = URL.createObjectURL(file);
  video.src = url;
  return () => {
    video.pause();
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  };
}

function MediaCheck({ file, done }: { file: File; done: (valid: boolean) => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  useLayoutEffect(() => attach(ref.current!, file), [file]);
  return <video hidden muted playsInline ref={ref} preload="auto" onError={() => done(false)}
    onLoadedData={({ currentTarget: v }) => done(v.videoWidth > 0 && Number.isFinite(v.duration) && v.duration > 0)} />;
}

export function ConnectRecording({ label, attached, assign, pause }: {
  label: string; attached: boolean; assign: (file: File | null) => void; pause: () => void;
}) {
  const text = recordingText[useI18n().locale];
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<File | null>(null);
  const [error, setError] = useState(false);
  const title = attached ? text.manage : text.connect;
  const close = () => {
    setPending(null);
    setError(false);
    dialog.current?.close();
  };
  return <>
    <button type="button" className="link-recording" data-testid="link-recording" aria-haspopup="dialog" onClick={() => {
      pause();
      dialog.current?.showModal();
    }}><span aria-hidden="true">▷</span> {title}</button>
    <dialog ref={dialog} className="series-dialog recording-dialog" aria-label={title} onCancel={close}>
      <h3>{title}</h3>
      <p><strong>{label}</strong></p>
      <p>{text.verify}</p><p>{text.limits}</p><p>{text.privacy}</p>
      <input type="file" accept="video/mp4,video/webm,.mp4,.webm" hidden ref={input} data-testid="recording-input" aria-label={text.choose}
        onChange={({ currentTarget }) => {
          const file = currentTarget.files?.[0];
          currentTarget.value = "";
          if (!file) return;
          if (!/\.(mp4|webm)$/i.test(file.name) || (file.type && !/^video\/(webm|mp4)$/i.test(file.type))) {
            setError(true);
            return;
          }
          setError(false);
          setPending(file);
        }} />
      {pending && <>
        <MediaCheck file={pending} done={valid => {
          if (!dialog.current?.open) return;
          if (valid) {
            assign(pending);
            close();
          } else {
            setPending(null);
            setError(true);
          }
        }} />
        <p role="status">{text.checking}</p>
      </>}
      {error && <p className="notice" role="alert">{text.invalid} {text.limits}</p>}
      <div className="clip-tools">
        <button type="button" className="primary" disabled={!!pending} data-testid="choose-recording" onClick={() => input.current?.click()}>{text.choose}</button>
        {attached && <button type="button" className="secondary danger" data-testid="unlink" onClick={() => { assign(null); close(); }}>{text.disconnect}</button>}
        <button type="button" className="secondary" data-testid="cancel-recording" onClick={close}>{text.cancel}</button>
      </div>
    </dialog>
  </>;
}

export interface PlayerActions { pause: () => void; jump: (time: number, lead?: boolean) => void }

export function RecordingPlayer({ recording, sceneTime, label, controls, mapMode }: {
  recording: Recording; sceneTime: number | undefined; label: string; controls: Ref<PlayerActions>; mapMode: boolean;
}) {
  const text = recordingText[useI18n().locale];
  const media = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(true);
  const [input, setInput] = useState("");
  const [status, setStatus] = useState<"invalid" | "short" | "outside" | "unknown" | "paused" | "timeError" | null>(null);
  const [fileTime, setFileTime] = useState(recording.position);
  const [anchor, setAnchor] = useState(recording.anchor);
  const lastRecord = useRef(sceneTime);
  const game = anchor && gameAt(anchor, fileTime);
  const clock = (time: number) => formatClock(Math.floor(time));
  const unavailable = status === "outside" || status === "short";
  const blocked = unavailable || status === "invalid";

  useLayoutEffect(() => {
    const video = media.current!;
    const release = attach(video, recording.file);
    setReady(false);
    setStatus(null);
    setInput("");
    setAnchor(recording.anchor);
    setFileTime(recording.position);
    setPaused(true);
    return () => {
      if (video.readyState >= 1) recording.position = video.currentTime;
      release();
    };
  }, [recording]);

  function jump(time: number, lead = false) {
    const video = media.current!;
    video.pause();
    lastRecord.current = time;
    if (!anchor || !ready) {
      if (status !== "invalid") setStatus("unknown");
      return;
    }
    const target = fileAt(anchor, time - (lead ? 10 : 0), video.duration);
    if (target === null) {
      setStatus(lead && fileAt(anchor, time, video.duration) !== null ? "short" : "outside");
      return;
    }
    video.currentTime = target;
    setFileTime(target);
    setStatus(null);
  }

  // Only a coach's explicit jump can reveal the player. Wait for the new frame or
  // out-of-range message to be laid out. Clock updates and memo restores never scroll.
  const [reveal, setReveal] = useState(0);
  function chooseTime(time: number, lead = false) {
    jump(time, lead);
    if (!mapMode) setReveal(n => n + 1);
  }
  useLayoutEffect(() => {
    if (!reveal || !window.matchMedia("(max-width: 960px)").matches) return;
    const mediaBox = media.current?.parentElement?.getBoundingClientRect();
    if (!mediaBox || !mediaBox.height) return;
    const delta = mediaBox.top < 0 || mediaBox.height > window.innerHeight
      ? Math.floor(mediaBox.top) : Math.max(0, Math.ceil(mediaBox.bottom - window.innerHeight));
    if (delta) window.scrollBy({ top: delta, behavior: "instant" });
  }, [reveal]);
  useImperativeHandle(controls, () => ({ pause: () => media.current?.pause(), jump: chooseTime }));
  // Restoring a memo can change the selected record without pressing a scene button.
  useLayoutEffect(() => {
    if (ready && sceneTime !== undefined && sceneTime !== lastRecord.current) jump(sceneTime);
  }, [sceneTime, ready]);

  function calibrate() {
    const video = media.current!;
    const game = parseGameTime(input);
    if (!video.paused || !ready) return;
    if (game === null) { setStatus("timeError"); return; }
    const point = { file: video.currentTime, game };
    recording.anchor = point;
    setAnchor(point);
    setFileTime(point.file);
    setInput("");
    setStatus("paused");
  }

  return <section className="recording-player" hidden={mapMode} aria-label={text.video}>
    <video ref={media} controls playsInline preload="auto" disablePictureInPicture disableRemotePlayback controlsList="nodownload noremoteplayback"
      data-testid="recording" aria-label={label} hidden={blocked}
      onLoadedMetadata={({ currentTarget: video }) => {
        if (!Number.isFinite(video.duration) || video.duration <= 0) { setStatus("invalid"); return; }
        setReady(true);
        if (recording.anchor && sceneTime !== undefined) {
          const target = fileAt(recording.anchor, sceneTime, video.duration);
          lastRecord.current = sceneTime;
          if (target === null) { setStatus("outside"); return; }
          video.currentTime = target;
        } else if (recording.position > 0) video.currentTime = recording.position;
      }}
      onTimeUpdate={({ currentTarget: v }) => setFileTime(v.currentTime)}
      onPlay={({ currentTarget: v }) => {
        if (mapMode || blocked) { v.pause(); return; }
        setStatus(null);
        setPaused(false);
      }}
      onPause={() => setPaused(true)}
      onError={() => { setReady(false); setStatus("invalid"); }} />
    {blocked ? <div className="video-missing" role="status">
      <strong>{text[status]}</strong>
      {unavailable && <button type="button" className="secondary" data-testid="inspect-file" onClick={() => setStatus(null)}>{text.inspect}</button>}
    </div> : <>
      <div className="clip-clocks">
        <strong data-testid="file-time">{text.file} {clock(fileTime)}</strong>
        <strong data-testid="game-time">{text.game} {game === null ? (anchor ? text.before : "—") : clock(game)}</strong>
        {anchor && <span data-testid="sync-anchor">{text.anchor} · {text.file} {clock(anchor.file)} = {text.game} {formatClock(anchor.game)}</span>}
      </div>
      <div className="clip-tools sync-tools">
        <label>{text.clock} <input aria-label={text.clock} value={input} data-testid="sync-clock" placeholder="3:42" maxLength={7}
          onKeyDown={event => { if (event.key === "Enter") calibrate(); }}
          onChange={event => setInput(event.currentTarget.value)} /></label>
        <button type="button" className="secondary" data-testid="sync" disabled={!ready || !paused} onClick={calibrate}>{anchor ? text.resync : text.sync}</button>
        {anchor && sceneTime !== undefined && <button type="button" className="secondary" data-testid="jump-record" onClick={() => chooseTime(sceneTime)}>{text.jump}</button>}
      </div>
      <p className="clip-note" role="status" data-caution={status === "unknown" || status === "timeError"}>
        {status ? text[status] : !anchor || !paused ? text.pause : text.edit}
      </p>
    </>}
  </section>;
}

