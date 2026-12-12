import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Server } from "node:http";
import { createApiServer } from "../src/server.js";

let server: Server;
let base: string;

beforeAll(async () => {
  server = createApiServer();
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const addr = server.address();
  if (!addr || typeof addr === "string") throw new Error("no address");
  base = `http://127.0.0.1:${addr.port}`;
});
afterAll(() => server.close());

describe("api gateway", () => {
  it("health reports ok and CLATS skeleton size", async () => {
    const res = await fetch(`${base}/health`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; clats: { challenges: number } };
    expect(body.ok).toBe(true);
    expect(body.clats.challenges).toBe(11);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("rejects non-allowlisted symbols (no open proxy)", async () => {
    const res = await fetch(`${base}/api/klines?symbol=DOGEUSDT&interval=5m`);
    expect(res.status).toBe(400);
  });

  it("404s unknown paths", async () => {
    const res = await fetch(`${base}/nope`);
    expect(res.status).toBe(404);
  });
});
