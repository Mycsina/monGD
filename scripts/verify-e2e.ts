import { spawn } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const SHOT_DIR = process.env.SHOT_DIR ?? join(ROOT, ".tmp-e2e-shots");
const PORT = Number(process.env.E2E_PORT ?? 4179);
const DEBUG_PORT = Number(process.env.CDP_PORT ?? 9237);

mkdirSync(SHOT_DIR, { recursive: true });

class CdpClient {
  private ws: WebSocket;
  private nextId = 1;
  private pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
  private listeners = new Map<string, Array<(p: any) => void>>();

  constructor(url: string) {
    this.ws = new WebSocket(url);
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id) {
        const p = this.pending.get(msg.id);
        if (!p) return;
        this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(`${msg.error.code}: ${msg.error.message}`));
        else p.resolve(msg.result);
      } else if (msg.method) {
        for (const fn of this.listeners.get(msg.method) ?? []) fn(msg.params);
      }
    };
  }

  async open(): Promise<void> {
    if (this.ws.readyState === WebSocket.OPEN) return;
    await new Promise<void>((resolve, reject) => {
      this.ws.addEventListener("open", () => resolve(), { once: true });
      this.ws.addEventListener("error", () => reject(new Error("CDP WebSocket open failed")), { once: true });
    });
  }

  on(method: string, fn: (params: any) => void): void {
    const list = this.listeners.get(method) ?? [];
    list.push(fn);
    this.listeners.set(method, list);
  }

  send(method: string, params: Record<string, unknown> = {}): Promise<any> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval<T = any>(expression: string): Promise<T> {
    const res = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(`JS exception: ${JSON.stringify(res.exceptionDetails)}`);
    }
    return res.result.value as T;
  }

  async screenshot(name: string): Promise<string> {
    const { data } = await this.send("Page.captureScreenshot", { format: "png" });
    const outPath = join(SHOT_DIR, name);
    writeFileSync(outPath, Buffer.from(data, "base64"));
    return outPath;
  }

  close(): void {
    this.ws.close();
  }
}

async function waitFor<T>(fn: () => Promise<T | null | false>, timeoutMs = 15000, label = "condition"): Promise<T> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const val = await fn();
      if (val) return val;
    } catch {}
    await Bun.sleep(100);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

const serverProc = spawn("bun", ["run", "server.ts"], {
  cwd: join(ROOT, "web"),
  env: { ...process.env, PORT: String(PORT) },
  stdio: ["ignore", "pipe", "pipe"],
});

const userDataDir = `/tmp/mongd-chrome-e2e-${Date.now()}`;
mkdirSync(userDataDir, { recursive: true });

const chromeProc = spawn(CHROME, [
  "--headless=new",
  "--disable-gpu",
  "--no-first-run",
  "--no-default-browser-check",
  "--window-size=1440,900",
  `--remote-debugging-port=${DEBUG_PORT}`,
  `--user-data-dir=${userDataDir}`,
  "about:blank",
], { stdio: ["ignore", "pipe", "pipe"] });

let cdp: CdpClient | null = null;
try {
  await waitFor(async () => {
    const r = await fetch(`http://127.0.0.1:${PORT}/`);
    return r.ok;
  }, 10000, "HTTP server");

  const wasmRes = await fetch(`http://127.0.0.1:${PORT}/mongd.wasm`);
  if (!wasmRes.ok || wasmRes.headers.get("content-type") !== "application/wasm") {
    throw new Error(`Bad /mongd.wasm response: status=${wasmRes.status} ct=${wasmRes.headers.get("content-type")}`);
  }

  const target = await waitFor(async () => {
    const r = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`);
    if (!r.ok) return null;
    const list = (await r.json()) as any[];
    return list.find((t) => t.type === "page" && t.webSocketDebuggerUrl) ?? null;
  }, 10000, "Chrome DevTools page target");

  cdp = new CdpClient(target.webSocketDebuggerUrl);
  await cdp.open();

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const failedRequests: string[] = [];

  cdp.on("Runtime.consoleAPICalled", (p) => {
    if (p.type === "error") {
      consoleErrors.push(p.args.map((a: any) => a.value ?? a.description).join(" "));
    }
  });
  cdp.on("Runtime.exceptionThrown", (p) => {
    pageErrors.push(p.exceptionDetails?.text ?? JSON.stringify(p));
  });
  cdp.on("Network.loadingFailed", (p) => {
    failedRequests.push(`${p.requestId}: ${p.errorText}`);
  });

  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Network.enable");
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 900,
    deviceScaleFactor: 2,
    mobile: false,
  });

  await cdp.send("Page.navigate", { url: `http://127.0.0.1:${PORT}/` });

  await waitFor(async () => {
    return await cdp!.eval<boolean>("Boolean(window.__MONGD_DEBUG__ && window.__MONGD_DEBUG__.ready)");
  }, 10000, "monGD WASM ready");

  await Bun.sleep(250);

  const initialState = await cdp.eval<any>("window.__MONGD_DEBUG__.state");
  console.log("Initial state:", JSON.stringify(initialState));
  if (initialState.error) throw new Error(`Initial state error: ${JSON.stringify(initialState.error)}`);
  if (initialState.verticesCount <= 0 || initialState.primitivesCount <= 0) {
    throw new Error("Expected non-empty initial scene");
  }

  // 1. Screenshot Line Study at 2D (fold = 0)
  await cdp.eval("window.__MONGD_DEBUG__.setView('morph'); window.__MONGD_DEBUG__.setFold(0);");
  await Bun.sleep(200);
  await cdp.screenshot("01-line-2d-epure.png");

  // 2. Screenshot Line Study mid-fold (fold = 0.5)
  await cdp.eval("window.__MONGD_DEBUG__.setFold(0.5);");
  await Bun.sleep(200);
  await cdp.screenshot("02-line-mid-fold.png");

  // 3. Screenshot Line Study full 3D (fold = 1.0)
  await cdp.eval("window.__MONGD_DEBUG__.setFold(1.0);");
  await Bun.sleep(200);
  await cdp.screenshot("03-line-3d-space.png");

  // 4. Test real pointer drag on handle a.plan in 2D mode
  await cdp.eval("window.__MONGD_DEBUG__.setView('2d'); window.__MONGD_DEBUG__.setFold(0);");
  await Bun.sleep(150);
  const dragInfo = await cdp.eval<any>(`(() => {
    const scene = window.__MONGD_DEBUG__.getScene();
    const h = scene.handles.find(x => x.id === 'a.plan');
    const pos = window.__MONGD_DEBUG__.handleScreenPos('a.plan');
    return {
      beforeA: scene.problem.LineStudy.a,
      handle: h,
      sx: pos.x,
      sy: pos.y,
    };
  })()`);
  console.log("Drag start info:", JSON.stringify(dragInfo));

  await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: dragInfo.sx, y: dragInfo.sy });
  await Bun.sleep(40);
  await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: dragInfo.sx, y: dragInfo.sy, button: "left", clickCount: 1 });
  await Bun.sleep(40);
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: dragInfo.sx + 60, y: dragInfo.sy - 35, buttons: 1 });
  await Bun.sleep(40);
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: dragInfo.sx + 60, y: dragInfo.sy - 35, button: "left", clickCount: 1 });
  await Bun.sleep(150);

  const afterDrag = await cdp.eval<any>(`(() => {
    const s = window.__MONGD_DEBUG__.getScene();
    const inputs = Array.from(document.querySelectorAll('#parameters input[type="number"]')).map(el => Number(el.value));
    return { a: s.problem.LineStudy.a, inputs: inputs.slice(0, 3) };
  })()`);
  console.log("After pointer drag:", JSON.stringify(afterDrag));
  if (Math.abs(afterDrag.a.x - dragInfo.beforeA.x) < 0.2) {
    throw new Error(`Pointer drag did not move a.x: before=${dragInfo.beforeA.x} after=${afterDrag.a.x}`);
  }
  if (Math.abs(afterDrag.a.z - dragInfo.beforeA.z) > 1e-6) {
    throw new Error(`Plan drag must preserve z: before=${dragInfo.beforeA.z} after=${afterDrag.a.z}`);
  }
  if (Math.abs(afterDrag.inputs[0] - afterDrag.a.x) > 0.05) {
    throw new Error(`Parameter input not synced with canvas drag: input=${afterDrag.inputs[0]} scene=${afterDrag.a.x}`);
  }

  // Test Undo restores previous coordinate
  await cdp.eval("window.__MONGD_DEBUG__.undo();");
  await Bun.sleep(100);
  const afterUndo = await cdp.eval<any>("window.__MONGD_DEBUG__.getScene().problem.LineStudy.a");
  if (Math.abs(afterUndo.x - dragInfo.beforeA.x) > 1e-6) {
    throw new Error(`Undo failed: expected ${dragInfo.beforeA.x}, got ${afterUndo.x}`);
  }

  // Test numeric form input updates Blood WASM scene
  await cdp.eval(`(() => {
    const input = document.querySelector('#parameters input[type="number"]');
    input.value = "1.5";
    input.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await Bun.sleep(150);
  const afterForm = await cdp.eval<any>("window.__MONGD_DEBUG__.getScene().problem.LineStudy.a");
  if (Math.abs(afterForm.x - 1.5) > 1e-6) {
    throw new Error(`Numeric form edit did not update scene: got ${afterForm.x}`);
  }

  const targets = [
    { kind: "LineStudy", preset: "four-quadrant", view: "morph", fold: 0.0, rab: 0.0, shot: null },
    { kind: "LinePlane", preset: "piercing", view: "split", fold: 1.0, rab: 0.0, shot: "04-line-plane-split.png" },
    { kind: "PlanePlane", preset: "two-oblique", view: "morph", fold: 1.0, rab: 0.0, shot: null },
    { kind: "PointPlane", preset: "foot", view: "morph", fold: 1.0, rab: 0.0, shot: null },
    { kind: "TrueShape", preset: "triangle", view: "morph", fold: 1.0, rab: 0.78, shot: "05-rabattement-unfolded.png" },
    { kind: "SkewDistance", preset: "orthogonal", view: "morph", fold: 1.0, rab: 0.0, shot: "06-skew-lines-3d.png" },
    { kind: "Sandbox", preset: "studio", view: "split", fold: 1.0, rab: 0.0, shot: "07-sandbox-split.png" },
    { kind: "SurfaceSection", preset: "cone-ellipse", view: "morph", fold: 1.0, rab: 0.8, shot: "09-cone-ellipse-rabattement.png" },
    { kind: "SurfaceSection", preset: "cone-parabola", view: "split", fold: 1.0, rab: 0.0, shot: "10-cone-parabola-split.png" },
    { kind: "SurfaceSection", preset: "cone-hyperbola", view: "morph", fold: 1.0, rab: 0.0, shot: "11-cone-hyperbola-3d.png" },
    { kind: "SurfaceSection", preset: "sphere-circle", view: "morph", fold: 1.0, rab: 0.0, shot: null },
    { kind: "SurfaceSection", preset: "pyramid-section", view: "morph", fold: 1.0, rab: 0.0, shot: null },
    { kind: "SurfaceSection", preset: "prism-section", view: "morph", fold: 1.0, rab: 0.0, shot: null },
    { kind: "CastShadow", preset: "shadow-triangle", view: "morph", fold: 1.0, rab: 0.0, shot: "12-shadow-triangle-fold.png" },
    { kind: "CastShadow", preset: "shadow-pyramid", view: "split", fold: 1.0, rab: 0.0, shot: "13-shadow-pyramid-split.png" },
    { kind: "LineSolid", preset: "pierce-cone", view: "morph", fold: 1.0, rab: 0.0, shot: "14-pierce-cone-3d.png" },
    { kind: "LineSolid", preset: "pierce-cylinder", view: "morph", fold: 1.0, rab: 0.0, shot: null },
    { kind: "LineSolid", preset: "pierce-sphere", view: "morph", fold: 1.0, rab: 0.0, shot: null },
  ];

  // Test live Plane Opacity slider without errors
  await cdp.eval("window.__MONGD_DEBUG__.setPlaneOpacity(15); window.__MONGD_DEBUG__.setPlaneOpacity(35);");
  await Bun.sleep(80);
  const opState = await cdp.eval<number>("window.__MONGD_DEBUG__.state.planeOpacity");
  if (opState !== 35) throw new Error(`Expected planeOpacity 35, got ${opState}`);

  for (const entry of targets) {
    await cdp.eval(`window.__MONGD_DEBUG__.setPreset(${JSON.stringify(entry.preset)});`);
    await Bun.sleep(120);
    const st = await cdp.eval<any>("window.__MONGD_DEBUG__.state");
    if (st.error) throw new Error(`Preset ${entry.preset} failed: ${JSON.stringify(st.error)}`);
    if (st.kind !== entry.kind) throw new Error(`Expected kind ${entry.kind}, got ${st.kind}`);
    if (st.stepsCount < 2 || st.verticesCount <= 0) {
      throw new Error(`Preset ${entry.preset} empty scene: ${JSON.stringify(st)}`);
    }
    await cdp.eval(`window.__MONGD_DEBUG__.setView(${JSON.stringify(entry.view)}); window.__MONGD_DEBUG__.setFold(${entry.fold}); window.__MONGD_DEBUG__.setRabattement(${entry.rab});`);
    await Bun.sleep(200);
    if (entry.shot) {
      await cdp.screenshot(entry.shot);
    }
  }

  // 6. Test mobile viewport (390x844)
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true,
  });
  await cdp.eval(`window.__MONGD_DEBUG__.setPreset("four-quadrant"); window.__MONGD_DEBUG__.setView('morph'); window.__MONGD_DEBUG__.setFold(0.65);`);
  await Bun.sleep(250);
  await cdp.screenshot("08-mobile-390.png");

  if (consoleErrors.length > 0 || pageErrors.length > 0 || failedRequests.length > 0) {
    throw new Error(
      `Browser errors detected: console=${JSON.stringify(consoleErrors)} page=${JSON.stringify(pageErrors)} net=${JSON.stringify(failedRequests)}`,
    );
  }

  console.log("ALL BROWSER E2E ASSERTIONS PASSED! Screenshots saved to:", SHOT_DIR);
} finally {
  cdp?.close();
  chromeProc.kill("SIGTERM");
  serverProc.kill("SIGTERM");
  rmSync(userDataDir, { recursive: true, force: true });
}
