import type { Run } from "./records";
import { videoName } from "./replay-video";

interface ReplayTrack extends MediaStreamTrack {
  restrictTo(target: unknown): Promise<void>;
}
const targetApi = (
  globalThis as typeof globalThis & {
    RestrictionTarget?: { fromElement(el: HTMLElement): Promise<unknown> };
  }
).RestrictionTarget;

type Recorder = (
  stream: MediaStream,
  run: Run,
  speed: number,
  signal: AbortSignal,
  progress: (fraction: number) => void,
) => Promise<Blob>;

// Only the same-origin parent that created this isolated replay player receives it.
export function connectRecorder(record: Recorder) {
  window.frameElement!.dispatchEvent(
    new CustomEvent("replayReady", { detail: record }),
  );
}

export function downloadReplay(run: Run, speed = 1) {
  if (document.querySelector(".videoExport")) return;
  const dialog = document.createElement("dialog");
  dialog.className = "videoExport";
  dialog.setAttribute("aria-labelledby", "videoHeading");
  dialog.innerHTML = `<h2 id="videoHeading">Download full replay</h2>
    <p>Select this VanOnline tab when prompted. Only the replay area is saved, including your name and visible hand.</p>
    <p role="status">Silent WebM · ${speed}× · Keep this tab visible until the fight ends.</p>
    <progress hidden aria-label="Recording" max="100" value="0"></progress>
    <button type="button" class="startVideo">Start recording</button>
    <button type="button" class="cancelVideo">Cancel</button>`;
  const status = dialog.querySelector<HTMLElement>('[role="status"]')!;
  const bar = dialog.querySelector("progress")!;
  const start = dialog.querySelector<HTMLButtonElement>(".startVideo")!;
  const cancel = dialog.querySelector<HTMLButtonElement>(".cancelVideo")!;
  const frame = document.createElement("iframe");
  const stage = document.createElement("div");
  stage.className = "recordingStage";
  let capture: MediaStream | undefined;
  const job = new AbortController();
  let timeout: number;
  const release = () => {
    clearTimeout(timeout);
    job.abort();
    capture?.getTracks().forEach((track) => track.stop());
    stage.remove();
    document.removeEventListener("visibilitychange", hidden);
    window.removeEventListener("pagehide", close);
  };
  const close = () => {
    release();
    dialog.close();
    dialog.remove();
  };
  const fail = (message: string) => {
    if (job.signal.aborted) return;
    release();
    dialog.querySelector("h2")!.textContent = "Recording stopped";
    bar.remove();
    status.textContent = message;
    cancel.textContent = "Close";
  };
  const hidden = () => {
    if (document.hidden)
      fail("The tab was hidden. Restart recording and keep it visible.");
  };
  cancel.onclick = close;
  dialog.oncancel = close;
  dialog.onkeydown = (e) => e.stopPropagation();
  document.body.append(dialog);
  dialog.showModal();
  window.addEventListener("pagehide", close, { once: true });
  start.onclick = async () => {
    start.remove();
    cancel.focus();
    dialog.querySelector("h2")!.textContent = "Recording replay";
    if (
      !targetApi ||
      !navigator.mediaDevices?.getDisplayMedia ||
      !window.VideoEncoder
    )
      return fail(
        "Recording requires tab capture and WebM encoding. Try a current desktop version of Opera GX or Chrome.",
      );
    status.textContent = "Choose this VanOnline tab…";
    try {
      const options = {
        video: { displaySurface: "browser", frameRate: 30, cursor: "never" },
        audio: false,
        preferCurrentTab: true,
        selfBrowserSurface: "include",
        surfaceSwitching: "exclude",
        monitorTypeSurfaces: "exclude",
      };
      capture = await navigator.mediaDevices.getDisplayMedia(options);
      if (job.signal.aborted) return release();
      const track = capture.getVideoTracks()[0] as ReplayTrack | undefined;
      if (
        !track?.restrictTo ||
        track.getSettings().displaySurface !== "browser"
      )
        return fail(
          "Please choose this VanOnline tab. Windows and entire screens cannot be recorded.",
        );
      track.addEventListener(
        "ended",
        () => fail("Sharing stopped before the replay finished."),
        { once: true },
      );
      timeout = window.setTimeout(
        () =>
          fail("The replay did not start. Please retry with the tab visible."),
        30000,
      );
      dialog.insertBefore(stage, status);
      // Element Capture only succeeds for the same tab. Do not feed unrestricted video to the encoder.
      await track.restrictTo(await targetApi.fromElement(stage));
    } catch (error) {
      if ((error as Error)?.name === "NotAllowedError") return close();
      return fail(
        "Select this VanOnline tab to record the battlefield. No video was saved.",
      );
    }
    if (job.signal.aborted) return;
    const stream = capture;
    stream
      .getVideoTracks()[0]
      .addEventListener(
        "mute",
        () =>
          fail(
            "The browser interrupted tab capture. Please retry with the replay visible.",
          ),
        { once: true },
      );
    status.textContent = "Loading the battlefield…";
    bar.hidden = false;
    document.addEventListener("visibilitychange", hidden);
    frame.title = "Replay recording preview";
    frame.dataset.videoPlayer = "";
    frame.inert = true;
    frame.addEventListener(
      "replayReady",
      async (event) => {
        const record = (event as CustomEvent<Recorder>).detail;
        try {
          const blob = await record(
            stream,
            structuredClone(run),
            speed,
            job.signal,
            (fraction) => {
              clearTimeout(timeout);
              bar.value = Math.floor(fraction * 100);
              status.textContent =
                fraction >= 1
                  ? "Finishing video…"
                  : "Keep this tab visible · " + bar.value + "%";
            },
          );
          if (job.signal.aborted) return;
          const link = document.createElement("a");
          link.download = videoName(run);
          link.href = URL.createObjectURL(blob);
          document.body.append(link);
          link.click();
          link.remove();
          setTimeout(() => URL.revokeObjectURL(link.href), 60000);
          close();
        } catch (error) {
          fail((error as Error)?.message || "Please reload and try again.");
        }
      },
      { once: true },
    );

    frame.src = location.pathname;
    stage.append(frame);
  };
}
