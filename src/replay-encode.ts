import {
  BufferTarget,
  CanvasSource,
  Output,
  WebMOutputFormat,
  canEncodeVideo,
} from "mediabunny";

export type Playback = {
  prepare: () => void;
  play: (finished: () => void) => void;
  progress: () => number;
};

// The stream is already restricted to the isolated replay player before it reaches the encoder.
export async function encodeReplay(
  stream: MediaStream,
  player: Playback,
  signal: AbortSignal,
  progress: (fraction: number) => void,
) {
  const canvas = document.createElement("canvas");
  canvas.width = 1556;
  canvas.height = 720;
  const ctx = canvas.getContext("2d", { alpha: false });
  const options = {
    width: canvas.width,
    height: canvas.height,
    bitrate: 4_500_000,
  };
  const codec = (await canEncodeVideo("vp8", options))
    ? "vp8"
    : (await canEncodeVideo("vp9", options))
      ? "vp9"
      : undefined;
  if (!ctx || !codec) throw Error("This browser cannot encode WebM video.");
  signal.throwIfAborted();
  document.body.classList.add("recordingReplay");
  player.prepare();
  const video = document.createElement("video");
  video.muted = video.playsInline = true;
  video.srcObject = stream;
  await Promise.all([
    video.play(),
    document.fonts.load("700 24px Bar"),
    document.fonts.load("italic 800 32px Bar"),
  ]);
  signal.throwIfAborted();
  const target = new BufferTarget();
  const output = new Output({ format: new WebMOutputFormat(), target });
  const source = new CanvasSource(canvas, {
    codec,
    bitrate: options.bitrate,
    latencyMode: "quality",
  });
  output.addVideoTrack(source);
  try {
    await output.start();
    await new Promise<void>((resolve, reject) => {
      let start = 0,
        busy = false,
        end = Infinity,
        stopped = false;
      let lastProgress = -1,
        lastChange = performance.now(),
        nextPaint = 0;
      let received = performance.now();
      const onFrame = () => {
        received = performance.now();
        frameHandle = video.requestVideoFrameCallback(onFrame);
      };
      let frameHandle = video.requestVideoFrameCallback(onFrame);
      const stop = (error?: unknown) => {
        if (stopped) return;
        stopped = true;
        clearInterval(nextPaint);
        video.cancelVideoFrameCallback(frameHandle);
        video.srcObject = null;
        signal.removeEventListener("abort", abort);
        clearInterval(watch);
        if (error) reject(error);
        else resolve();
      };
      const abort = () => stop(signal.reason);
      const watch = setInterval(() => {
        if (performance.now() - lastChange > 45000)
          stop(
            Error("Replay stopped advancing. Please retry in a visible tab."),
          );
      }, 1500);
      const paint = () => {
        if (stopped) return;
        try {
          const now = performance.now();
          if (stream.getVideoTracks()[0].muted || now - received > 10000)
            return stop(
              Error("Video capture was interrupted. Please try again."),
            );
          if (busy || video.readyState < 2) return;
          if (Math.abs(video.videoWidth / video.videoHeight - 2.16) > 0.04) {
            if (start)
              stop(
                Error(
                  "Recording size changed. Restart without resizing the tab.",
                ),
              );
            return;
          }
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          if (!start) {
            start = now;
            player.play(() => {
              end = performance.now() + 2200;
            });
          }
          const current = player.progress();
          if (current !== lastProgress) {
            progress(current);
            lastProgress = current;
            lastChange = now;
          }
          busy = true;
          void source.add((now - start) / 1000, 1 / 30).then(() => {
            busy = false;
            if (now >= end) stop();
          }, stop);
        } catch (error) {
          stop(error);
        }
      };
      signal.addEventListener("abort", abort, { once: true });
      if (signal.aborted) return abort();
      nextPaint = window.setInterval(paint, 1000 / 30);
    });
    signal.throwIfAborted();
    source.close();
    await output.finalize();
    if (!target.buffer?.byteLength) throw Error("No video data was produced.");
    return new Blob([target.buffer], { type: "video/webm" });
  } catch (error) {
    await output.cancel();
    throw error;
  }
}
