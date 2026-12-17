import { BufferTarget, CanvasSource, Output, WebMOutputFormat, canEncodeVideo } from "mediabunny";
import type { Run } from "./records";
import { ReplayBoard } from "./replay-board";
import { replayFrames } from "./replay-video";

export async function encodeReplay(run: Run, signal: AbortSignal, progress: (n: number) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext("2d", { alpha: false });
  const options = { width: canvas.width, height: canvas.height, bitrate: 3_500_000 };
  const codec = await canEncodeVideo("vp8", options) ? "vp8"
    : await canEncodeVideo("vp9", options) ? "vp9" : undefined;
  if (!ctx || !codec) throw Error("This browser cannot encode WebM. Try a recent Opera GX on desktop over HTTPS.");
  await Promise.all([document.fonts.load("700 24px Bar"), document.fonts.load("italic 800 32px Bar")]);
  signal.throwIfAborted();
  const board = new ReplayBoard(ctx);
  const target = new BufferTarget();
  const output = new Output({ format: new WebMOutputFormat(), target });
  // Even a single frame can represent a full decision or the result.
  const source = new CanvasSource(canvas, { codec, bitrate: options.bitrate, latencyMode: "quality" });
  output.addVideoTrack(source);
  let time = 0;
  try {
    await output.start();
    for (const frame of replayFrames(run)) {
      signal.throwIfAborted();
      await board.prepare(frame);
      const fraction = frame.index / Math.max(1, run.events.length);
      // Variable frame durations preserve readable holds without encoding idle frames.
      const steps = frame.rows.some(e => e.slot !== undefined || e.combat) ? 5 : 1;
      for (let i = 0; i < steps; i++) {
        signal.throwIfAborted();
        const duration = i === steps-1 ? frame.seconds - i/20 : 1/20;
        board.draw(frame, fraction, 1-i/4);
        await source.add(time, duration);
        time += duration;
      }
      progress(fraction);
      if (frame.index % 4 === 0) await new Promise(resolve => setTimeout(resolve, 0));
    }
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
