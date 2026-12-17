import type { Run } from "./records";
import { videoName } from "./replay-video";

export async function downloadReplay(run: Run) {
  if (document.querySelector(".videoExport")) return;
  const dialog = document.createElement("dialog");
  dialog.className = "videoExport";
  dialog.setAttribute("aria-labelledby","videoHeading");
  dialog.innerHTML = `<h2 id="videoHeading">Preparing replay</h2>
    <p>720p WebM · Silent match video with public cards only</p>
    <progress aria-label="Video export" max="100" value="0"></progress>
    <p role="status">Loading encoder…</p><button type="button">Cancel</button>`;
  const status = dialog.querySelector<HTMLElement>('[role="status"]')!;
  const bar = dialog.querySelector("progress")!;
  const cancel = dialog.querySelector("button")!;
  const job = new AbortController();
  const close = () => {
    job.abort();
    dialog.close();
    dialog.remove();
  };
  cancel.onclick = close;
  dialog.oncancel = close;
  dialog.onkeydown = e => e.stopPropagation();
  document.body.append(dialog);
  dialog.showModal();
  window.addEventListener("pagehide", close, { once: true });
  try {
    const { encodeReplay } = await import("./replay-encode");
    const blob = await encodeReplay(run, job.signal, fraction => {
      bar.value = Math.floor(fraction*100);
      status.textContent = fraction === 1 ? "Finishing video…" : "Rendering match · " + bar.value + "%";
    });
    if (job.signal.aborted) return;
    const link = document.createElement("a");
    link.download = videoName(run);
    link.href = URL.createObjectURL(blob);
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    close();
  } catch (err) {
    if (job.signal.aborted) return;
    dialog.querySelector("h2")!.textContent = "Video export unavailable";
    bar.remove();
    status.textContent = err instanceof Error ? err.message : "Please reload and try again.";
    cancel.textContent = "Close";
  } finally {
    window.removeEventListener("pagehide", close);
  }
}
