import { createReadStream, readFileSync, lstatSync } from "node:fs";
import { pipeline } from "node:stream";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin } from "vite-plus";
import { decodeChatRequest } from "../assistant/chat.ts";
import { answerChat, InvalidImage } from "./chat.ts";
import { ChatGPTLoginRequired, CodexEnvironmentOverride, ModelUnavailable } from "./chatCodex.ts";

const loopback = ["::1", "127.0.0.1", "::ffff:127.0.0.1"];
// One data URL plus 34,000 UTF-16 code units even if each needs a JSON escape.
const limit = 1_710_000;

function localRequest({ headers, socket }: IncomingMessage) {
  const { host, origin } = headers;
  return (
    socket.remoteAddress &&
    loopback.includes(socket.remoteAddress) &&
    host &&
    ["localhost", "127.0.0.1", "[::1]"].some((name) => host === `${name}:${socket.localPort}`) &&
    origin === `http://${host}` &&
    headers["x-strata-consent"] === "yes"
  );
}

export function chatMiddleware(provider: typeof answerChat) {
  let busy = false;
  return async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (req.url === "/api/chat/ready" && req.method === "HEAD") {
      res.writeHead(204, { "Cache-Control": "no-store", "X-Strata-Chat": "1" }).end();
      return;
    }
    if (req.url !== "/api/chat") return next();
    res.setHeader("Cache-Control", "no-store");
    const fail = (status: number) => {
      res.writeHead(status).end();
    };
    if (req.method !== "POST") return fail(405);
    if (!localRequest(req)) return fail(403);
    if (req.headers["content-type"] !== "application/json") return fail(415);
    if (Number(req.headers["content-length"]) > limit) return fail(413);
    if (busy) return fail(429);
    busy = true;
    const controller = new AbortController();
    res.once("close", () => controller.abort());
    const deadline = setTimeout(() => req.destroy(), 5000);
    try {
      let body = "";
      let bytes = 0;
      req.setEncoding("utf8");
      for await (const chunk of req) {
        bytes += Buffer.byteLength(chunk);
        if (bytes > limit) return fail(413);
        body += chunk;
      }
      clearTimeout(deadline);
      const input = decodeChatRequest(JSON.parse(body), { onExcessProperty: "error" });
      const timeout = AbortSignal.timeout(60_000);
      const signal = AbortSignal.any([controller.signal, timeout]);
      try {
        const reply = await provider(input, signal);
        signal.throwIfAborted();
        res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(reply));
      } catch (error) {
        if (controller.signal.aborted) return;
        if (timeout.aborted) return fail(504);
        if (error instanceof InvalidImage) return fail(400);
        if (error instanceof ChatGPTLoginRequired) return fail(401);
        if (error instanceof ModelUnavailable) return fail(422);
        if (error instanceof CodexEnvironmentOverride) return fail(409);
        fail(503);
      }
    } catch {
      if (!res.destroyed) fail(400);
    } finally {
      clearTimeout(deadline);
      busy = false;
    }
  };
}

// Serve only pinned examples, never paths supplied by the client or the user's recent files.
function exampleModels() {
  const catalog = new Map<string, number>();
  for (const line of readFileSync("fixtures/ifc-bench/files.tsv", "utf8").trim().split("\n")) {
    const [path, bytes] = line.split("\t");
    if (path?.endsWith(".ifc")) catalog.set(path, Number(bytes));
  }
  function available(path: string) {
    const file = `fixtures/ifc-bench/models/${path}`;
    const stat = lstatSync(file, { throwIfNoEntry: false });
    return stat?.isFile() && stat.size === catalog.get(path) ? file : undefined;
  }
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = req.url;
    if (url !== "/api/models" && !url?.startsWith("/api/models/")) return next();
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    if (req.method !== "GET") return res.writeHead(405).end();
    if (url === "/api/models") {
      const paths = [...catalog.keys()].filter(available);
      return res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(paths));
    }
    const path = url.slice("/api/models/".length);
    const file = catalog.has(path) && available(path);
    if (!file) return res.writeHead(404).end();
    res.setHeader("Content-Type", "application/octet-stream");
    pipeline(createReadStream(file), res, (err) => {
      if (err) res.destroy(err);
    });
  };
}

export function providerPlugin(): Plugin {
  const middleware = chatMiddleware(answerChat);
  return {
    name: "strata-local-assistant",
    configureServer(server) {
      server.middlewares.use(exampleModels());
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(exampleModels());
      server.middlewares.use(middleware);
    },
  };
}
