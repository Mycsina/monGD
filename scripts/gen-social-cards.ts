import { spawn } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 4183;
const DEBUG_PORT = 9243;

const serverProc = spawn("bun", ["run", "server.ts"], {
  cwd: join(ROOT, "web"),
  env: { ...process.env, PORT: String(PORT) },
  stdio: "ignore",
});

const userDataDir = `/tmp/mongd-social-${Date.now()}`;
mkdirSync(userDataDir, { recursive: true });
const chromeProc = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--no-first-run", "--window-size=1440,900",
  `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${userDataDir}`, "about:blank",
], { stdio: "ignore" });

async function waitFor<T>(fn: () => Promise<T | null | false>, ms = 12000): Promise<T> {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try { const v = await fn(); if (v) return v; } catch {}
    await Bun.sleep(100);
  }
  throw new Error("Timed out");
}

let ws: WebSocket | null = null;
try {
  await waitFor(async () => (await fetch(`http://127.0.0.1:${PORT}/`)).ok);
  const target = await waitFor(async () => {
    const r = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`);
    const list = (await r.json()) as any[];
    return list.find((t) => t.type === "page" && t.webSocketDebuggerUrl) ?? null;
  });

  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise<void>((res, rej) => {
    ws!.addEventListener("open", () => res(), { once: true });
    ws!.addEventListener("error", () => rej(new Error("WS failed")), { once: true });
  });
  let nextId = 1;
  const pending = new Map<number, (v: any) => void>();
  ws.onmessage = (ev) => {
    const m = JSON.parse(String(ev.data));
    if (m.id && pending.has(m.id)) { pending.get(m.id)!(m); pending.delete(m.id); }
  };
  const send = (method: string, params: Record<string, unknown> = {}) =>
    new Promise<any>((res) => { const id = nextId++; pending.set(id, res); ws!.send(JSON.stringify({ id, method, params })); });
  const evalJs = async <T = any>(expression: string): Promise<T> => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails));
    return r.result?.result?.value as T;
  };

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
  await send("Page.navigate", { url: `http://127.0.0.1:${PORT}/exercises/cone-ellipse/` });
  await waitFor(async () => await evalJs<boolean>("Boolean(window.__MONGD_DEBUG__?.ready)"));
  await Bun.sleep(200);

  // 1. Capture clean README hero screenshot (Split view of cone-parabola or shadow-pyramid)
  await evalJs("window.__MONGD_DEBUG__.setPreset('cone-parabola'); window.__MONGD_DEBUG__.setView('split'); window.__MONGD_DEBUG__.setFold(1.0);");
  await Bun.sleep(250);
  const splitShot = await send("Page.captureScreenshot", { format: "png" });
  mkdirSync(join(ROOT, "docs"), { recursive: true });
  writeFileSync(join(ROOT, "docs", "preview-split.png"), Buffer.from(splitShot.result.data, "base64"));

  // 2. Capture clean canvas-only data URL of cone-ellipse at 90° dihedral + 82% rabattement
  await evalJs("window.__MONGD_DEBUG__.setPreset('cone-ellipse'); window.__MONGD_DEBUG__.setView('morph'); window.__MONGD_DEBUG__.setFold(1.0); window.__MONGD_DEBUG__.setRabattement(0.82);");
  await Bun.sleep(250);
  const canvasDataUrl = await evalJs<string>("document.getElementById('epure').toDataURL('image/png')");

  // 3. Compose museum-grade OG card (1200x630) and GitHub social preview (1280x640) directly in headless Chrome
  async function renderCard(width: number, height: number, outFile: string) {
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
    await evalJs(`(() => {
      document.documentElement.style.cssText = 'margin:0;padding:0;overflow:hidden;background:#FAF9F5;';
      document.body.className = '';
      document.body.style.cssText = 'margin:0;padding:0;width:${width}px;height:${height}px;background:#FAF9F5;color:#202733;font-family:ui-sans-serif,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;display:grid;grid-template-columns:470px 1fr;overflow:hidden;position:relative;';
      document.body.innerHTML = \`
        <div style="padding:58px 24px 54px 62px;display:flex;flex-direction:column;justify-content:space-between;z-index:2;background:linear-gradient(90deg,#FAF9F5 88%,rgba(250,249,245,0));">
          <div style="font-family:Georgia,'Iowan Old Style',serif;font-size:38px;font-weight:700;letter-spacing:-0.02em;color:#202733;">
            mon<span style="color:#C45316;">GD</span>
          </div>
          <div>
            <div style="font-size:13px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#C45316;margin-bottom:14px;">
              Monge Projection Studio
            </div>
            <h1 style="font-family:Georgia,'Iowan Old Style',serif;font-size:52px;line-height:1.06;font-weight:400;margin:0 0 20px;color:#202733;">
              Descriptive geometry,<br>unfolded.
            </h1>
            <p style="font-size:19px;line-height:1.5;color:#525F70;margin:0 0 26px;">
              28 interactive Monge constructions.<br>Drag in 2D épure, fold smoothly into 3D.
            </p>
            <div style="display:flex;gap:10px;flex-wrap:wrap;font-size:13px;font-weight:600;">
              <span style="padding:6px 12px;border-radius:999px;background:#EFECE4;color:#202733;border:1px solid #DFD9CC;">Blood + WebAssembly</span>
              <span style="padding:6px 12px;border-radius:999px;background:#EBF4F4;color:#087F8C;border:1px solid #CBE3E1;">Conics · Shadows · Rabattement</span>
            </div>
          </div>
          <div style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:15px;color:#5D6978;">
            mongd.mycsina.xyz
          </div>
        </div>
        <div style="position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center;">
          <img src="${canvasDataUrl}" style="width:118%;height:118%;object-fit:cover;object-position:center 52%;transform:translateX(-28px);" />
        </div>
        <div style="position:absolute;inset:14px;border:1px solid #E4E0D8;border-radius:12px;pointer-events:none;"></div>
      \`;
    })()`);
    await Bun.sleep(150);
    const shot = await send("Page.captureScreenshot", { format: "png" });
    writeFileSync(outFile, Buffer.from(shot.result.data, "base64"));
  }

  await renderCard(1200, 630, join(ROOT, "web", "public", "og-card.png"));
  await renderCard(1280, 640, join(ROOT, "docs", "github-social-preview.png"));
  console.log("Generated og-card.png, github-social-preview.png, and preview-split.png");
} finally {
  ws?.close();
  chromeProc.kill("SIGTERM");
  serverProc.kill("SIGTERM");
  rmSync(userDataDir, { recursive: true, force: true });
}
