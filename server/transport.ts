import { createServer, type IncomingMessage } from "node:http";
import { Server } from "socket.io";
import { handle } from "./store";

function allowed(req: IncomingMessage) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}
export function createTransport(handler: typeof handle = handle) {
  const hits = new Map<string, number[]>();
  async function perform(req: IncomingMessage, input: unknown) {
    const ip = String(
      req.headers["x-vercel-forwarded-for"] ||
        req.socket.remoteAddress ||
        "guest",
    );
    const now = Date.now();
    if (hits.size > 5000) hits.clear();
    const times = (hits.get(ip) ?? []).filter((x) => now - x < 10000);
    if (times.length >= 120)
      return { status: "error", message: "Please slow down." };
    times.push(now);
    hits.set(ip, times);
    try {
      return await handler(input);
    } catch (error) {
      console.warn(
        "Match request rejected",
        error instanceof Error ? error.name : "unknown",
      );
      return {
        status: "error",
        message: "Move unavailable. Refreshing match…",
      };
    }
  }

  const server = createServer((req, res) => {
    void httpRequest(req, res);
  });
  async function httpRequest(
    req: IncomingMessage,
    res: import("node:http").ServerResponse,
  ) {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json");
    if (
      !allowed(req) ||
      req.method !== "POST" ||
      req.headers["content-type"] !== "application/json"
    ) {
      res.writeHead(403).end("{}");
      return;
    }
    try {
      if ("body" in req && req.body && typeof req.body === "object") {
        if (Buffer.byteLength(JSON.stringify(req.body)) > 16384)
          throw Error("Size");
        res.end(JSON.stringify(await perform(req, req.body)));
        return;
      }
      let data = "";
      req.setEncoding("utf8");
      for await (const part of req) {
        data += part;
        if (data.length > 16384) throw Error("Size");
      }
      res.end(JSON.stringify(await perform(req, JSON.parse(data))));
    } catch {
      res.writeHead(400).end("{}");
    }
  }
  const io = new Server(server, {
    path: "/api/fight",
    addTrailingSlash: false,
    transports: ["websocket"],
    maxHttpBufferSize: 16384,
    serveClient: false,
    allowRequest: (req, cb) => cb(null, allowed(req)),
  });
  io.on("connection", (socket) => {
    socket.on("play", async (input, ack) => {
      if (typeof ack !== "function") return;
      const reply = await perform(socket.request, input);
      // Only the validated table id can subscribe a client. Never broadcast a board.
      if ("match" in reply && typeof reply.match === "string") {
        if (socket.data.match !== reply.match) {
          if (socket.data.match) socket.leave(socket.data.match);
          socket.data.match = reply.match;
          socket.data.rev = undefined;
          socket.join(reply.match);
        }
        if (
          "rev" in reply &&
          typeof reply.rev === "number" &&
          socket.data.rev !== reply.rev
        ) {
          socket.data.rev = reply.rev;
          socket.to(reply.match).emit("changed", reply.rev);
        }
      }
      ack(reply);
    });
  });
  return { server, httpRequest, io };
}
const { server, httpRequest } = createTransport();
export { httpRequest };
export default server;
