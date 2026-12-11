import { chromium } from "playwright";
import { createReadStream } from "node:fs";
import { createServer } from "node:http";
import fs from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const port = Number(process.env.TVE_PORT || 4173);
const baseUrl = process.env.TVE_BASE_URL || "http://127.0.0.1:" + port + "/";
const artifactDir = path.resolve(process.env.TVE_ARTIFACT_DIR || "artifacts");
const failures = [];
const checks = [];
const pageErrors = [];
const consoleErrors = [];
const consoleWarnings = [];
let server;
let browser;
let page;
let phase1Report = null;
let reloadProbe = null;
let timelineTransformTests = null;
let phase2MotionTests = null;
let boot = null;

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".wasm": "application/wasm",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".ttf": "font/ttf",
  ".woff": "font/woff",
  ".woff2": "font/woff2"
};

function check(id, ok, detail) {
  const entry = { id, ok: Boolean(ok), detail: String(detail || "") };
  checks.push(entry);
  if (!entry.ok) failures.push(id + ": " + entry.detail);
  return entry;
}

function findSection(report, name) {
  return (report?.sections || []).find((item) => item.name === name)?.result || null;
}

async function waitForServer() {
  const deadline = Date.now() + 30000;
  let lastError = "";
  while (Date.now() < deadline) {
    if (!server?.listening) throw new Error("HTTP server stopped before becoming ready");
    try {
      const response = await fetch(baseUrl, { redirect: "manual" });
      if (response.ok) return;
      lastError = "HTTP " + response.status;
    } catch (error) {
      lastError = String(error?.message || error);
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("HTTP server did not become ready: " + lastError);
}

async function main() {
  await fs.mkdir(artifactDir, { recursive: true });
  server = createServer((request, response) => {
    const method = String(request.method || "GET").toUpperCase();
    if (method !== "GET" && method !== "HEAD") {
      response.writeHead(405, { "Allow": "GET, HEAD", "Content-Length": "0" });
      response.end();
      return;
    }

    let filePath;
    try {
      const pathname = decodeURIComponent(new URL(request.url || "/", baseUrl).pathname);
      const relativePath = pathname === "/" ? "index.html" : pathname.slice(1);
      filePath = path.resolve(root, relativePath);
    } catch {
      response.writeHead(400, { "Content-Length": "0" });
      response.end();
      return;
    }

    if (filePath !== root && !filePath.startsWith(root + path.sep)) {
      response.writeHead(403, { "Content-Length": "0" });
      response.end();
      return;
    }

    fs.stat(filePath).then((fileStat) => {
      if (!fileStat.isFile()) {
        response.writeHead(404, { "Content-Length": "0" });
        response.end();
        return;
      }
      response.writeHead(200, {
        "Content-Type": contentTypes[path.extname(filePath).toLowerCase()] || "application/octet-stream",
        "Content-Length": fileStat.size,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
      });
      if (method === "HEAD") {
        response.end();
        return;
      }
      const stream = createReadStream(filePath);
      stream.on("error", () => response.destroy());
      stream.pipe(response);
    }).catch(() => {
      if (!response.headersSent) response.writeHead(404, { "Content-Length": "0" });
      response.end();
    });
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  await waitForServer();

  browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"]
  });
  const context = await browser.newContext({
    viewport: { width: 1365, height: 900 },
    deviceScaleFactor: 1
  });
  page = await context.newPage();
  page.setDefaultTimeout(120000);
  page.on("pageerror", (error) => pageErrors.push(String(error?.message || error)));
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
    if (message.type() === "warning") consoleWarnings.push(message.text());
  });
  await page.route("**/favicon.ico", (route) => route.fulfill({ status: 204, body: "" }));

  const response = await page.goto(baseUrl, { waitUntil: "load", timeout: 120000 });
  check("http-origin-served", response?.ok() === true, "HTTP status " + (response?.status() ?? "no response"));

  await page.waitForFunction(() => {
    return document.readyState === "complete"
      && typeof window.TextVideoEditerPhase1AcceptanceDiagnostics?.run === "function"
      && typeof window.TextVideoEditerWorkflowPreflight?.run === "function"
      && typeof window.TextVideoEditerNativeReloadPersistenceProbe?.arm === "function";
  }, null, { timeout: 120000 });

  boot = await page.evaluate(() => ({
    title: document.title,
    version: document.querySelector('meta[name="tve-application-version"]')?.content || null,
    origin: location.origin,
    protocol: location.protocol,
    secureContext: Boolean(window.isSecureContext),
    indexedDB: typeof window.indexedDB === "object",
    videoEncoder: typeof window.VideoEncoder === "function",
    audioEncoder: typeof window.AudioEncoder === "function",
    phase1Diagnostics: typeof window.TextVideoEditerPhase1AcceptanceDiagnostics?.run === "function",
    workflowPreflight: typeof window.TextVideoEditerWorkflowPreflight?.run === "function",
    reloadProbe: typeof window.TextVideoEditerNativeReloadPersistenceProbe?.arm === "function",
    buttonCount: document.querySelectorAll("button").length,
    canvasCount: document.querySelectorAll("canvas").length
  }));
  check("application-version", boot.version === "2.9.148", "Detected version: " + boot.version);
  check("secure-loopback-origin", boot.secureContext && /^http:\/\/127\.0\.0\.1(?::\d+)?$/.test(boot.origin),
    "origin=" + boot.origin + ", secureContext=" + boot.secureContext);
  check("indexeddb-api", boot.indexedDB, "IndexedDB API present=" + boot.indexedDB);
  check("phase1-diagnostics-api", boot.phase1Diagnostics, "Phase 1 diagnostic API available=" + boot.phase1Diagnostics);

  const phase1TimeoutMs = 180000;
  let phase1TimeoutId = 0;
  const phase1TimeoutResult = new Promise((resolve) => {
    // Run this watchdog in Node, not in the page being diagnosed. If Chromium's
    // main thread stalls, a page-owned timer cannot fire to release the CI job.
    phase1TimeoutId = setTimeout(() => resolve({
      status: "timed-out",
      phase1ReleaseReady: false,
      summary: { hardFailures: 1, environmentLimitedItems: 0 },
      sections: [],
      timeoutMs: phase1TimeoutMs
    }), phase1TimeoutMs);
  });
  try {
    phase1Report = await Promise.race([
      page.evaluate(async () => await window.TextVideoEditerPhase1AcceptanceDiagnostics.run()),
      phase1TimeoutResult
    ]);
  } finally {
    clearTimeout(phase1TimeoutId);
  }
  if (phase1Report?.status === "timed-out") {
    console.error("[phase1] diagnostic timed out after " + phase1Report.timeoutMs + " ms; closing stalled diagnostics page");
    await page.close().catch(() => {});
    page = null;
  }

  const workflow = findSection(phase1Report, "workflowPreflight");
  const storage = findSection(phase1Report, "nativeStorage");
  const restore = findSection(phase1Report, "nativeBackupRestore");
  const crossTab = findSection(phase1Report, "nativeCrossTab");
  const crossContextPrimitive = findSection(phase1Report, "nativeCrossContextPrimitive");
  const media = findSection(phase1Report, "syntheticMedia");
  const exportE2E = findSection(phase1Report, "exportE2E");
  const engineRow = (workflow?.results || []).find((item) => item.id === "engine-self-tests");
  const engineResults = engineRow?.engines || [];
  const enginePassed = engineResults.reduce((sum, item) => sum + (Number(item.passed) || 0), 0);
  const engineTotal = engineResults.reduce((sum, item) => sum + (Number(item.total) || 0), 0);
  const engineFailed = engineResults.flatMap((item) => (item.failed || []).map((failure) => item.name + ": " + failure));
  const projectRoundtrip = (workflow?.results || []).find((item) => item.id === "project-data-v2-roundtrip");

  check("engine-self-tests", engineTotal > 0 && enginePassed === engineTotal && engineFailed.length === 0,
    enginePassed + "/" + engineTotal + " passed; failures=" + engineFailed.length);
  check("preflight-no-hard-failures", Number(workflow?.counts?.fail || 0) === 0,
    "OK=" + (workflow?.counts?.ok ?? 0) + ", WARN=" + (workflow?.counts?.warn ?? 0) + ", FAIL=" + (workflow?.counts?.fail ?? "unknown"));
  check("projectdata-v2-indexeddb-roundtrip", projectRoundtrip?.status === "ok",
    projectRoundtrip?.detail || "ProjectData V2 round-trip did not report status=ok");
  check("native-indexeddb-storage", storage?.ok === true,
    storage?.ok === true ? "ok=true; checks=" + (storage?.checks || []).map((item) => item.name + ":" + Boolean(item.ok)).join(", ") : (storage?.reason || "Native IndexedDB storage report did not return ok=true"));
  check("native-backup-restore", restore?.ok === true,
    restore?.ok === true ? "ok=true; checks=" + (restore?.checks || []).map((item) => item.name + ":" + Boolean(item.ok)).join(", ") : (restore?.reason || "Native backup/restore report did not return ok=true"));
  check("native-cross-context-lease-primitive", crossContextPrimitive?.status === "passed",
    crossContextPrimitive ? (Number(crossContextPrimitive.passed) || 0) + "/" + (Number(crossContextPrimitive.total) || 0) + " passed; " + (crossContextPrimitive.checks || []).filter((item) => item.ok !== true).map((item) => item.name + ": " + item.detail).join(" | ") : "Cross-context primitive report unavailable");
  check("phase1-no-hard-failures", Number(phase1Report?.summary?.hardFailures || 0) === 0,
    "Hard failures=" + (phase1Report?.summary?.hardFailures ?? "unknown"));
  check("synthetic-media-no-failures", Number(media?.counts?.fail || 0) === 0,
    "OK=" + (media?.counts?.ok ?? 0) + ", skipped=" + (media?.counts?.skipped ?? 0) + ", fail=" + (media?.counts?.fail ?? "unknown"));
  const exportFormats = (exportE2E?.formats || exportE2E?.results || []).map((item) => ({
    format: String(item.format || item.name || "").toLowerCase(),
    status: item.status || null,
    videoDecode: item.videoDecode === true,
    audioDecode: item.audioDecode === true,
    videoSeek: item.videoSeekCoverage?.ok === true,
    audioSeek: item.audioSeekCoverage?.ok === true
  }));
  const verifiedExportFormats = exportFormats.filter((item) =>
    item.status === "passed" && item.videoDecode && item.audioDecode && item.videoSeek && item.audioSeek
  );
  check("real-export-no-reported-failure", exportE2E?.status === "passed" && verifiedExportFormats.length > 0,
    "status=" + (exportE2E?.status || "not reported") + "; verified formats="
      + (verifiedExportFormats.map((item) => item.format).join(", ") || "none"));

  if (page) {
    const extraTests = await page.evaluate(async () => {
      const run = async (name, api) => {
        if (!api || typeof api.selfTest !== "function") return { name, available: false };
        try {
          const result = await api.selfTest();
          return {
            name,
            available: true,
            passed: Number(result?.passed) || 0,
            total: Number(result?.total) || 0,
            failed: Array.isArray(result?.checks)
              ? result.checks.filter((item) => item?.ok !== true).map((item) => String(item.name || "test").slice(0, 100))
              : []
          };
        } catch (error) {
          return { name, available: true, passed: 0, total: 0, failed: [String(error?.message || error)] };
        }
      };
      return {
        timelineTransform: await run("timeline-transform", window.TextVideoEditerTimelineExtensionEngine),
        phase2Motion: await run("phase2-motion", window.TextVideoEditerPhase2MotionDiagnostics)
      };
    });
    timelineTransformTests = extraTests.timelineTransform;
    phase2MotionTests = extraTests.phase2Motion;
    check("timeline-transform-self-test",
      timelineTransformTests.available && timelineTransformTests.total > 0
        && timelineTransformTests.passed === timelineTransformTests.total
        && timelineTransformTests.failed.length === 0,
      timelineTransformTests.passed + "/" + timelineTransformTests.total + " passed");
    check("phase2-motion-self-test",
      phase2MotionTests.available && phase2MotionTests.total > 0
        && phase2MotionTests.passed === phase2MotionTests.total
        && phase2MotionTests.failed.length === 0,
      phase2MotionTests.passed + "/" + phase2MotionTests.total + " passed");

    const armed = await page.evaluate(async () => window.TextVideoEditerNativeReloadPersistenceProbe.arm());
    check("reload-probe-armed", armed?.status === "armed", armed?.reason || "status=" + (armed?.status || "unknown"));
    await page.reload({ waitUntil: "load", timeout: 120000 });
    await page.waitForFunction(() => typeof window.TextVideoEditerNativeReloadPersistenceProbe?.verify === "function", null, { timeout: 120000 });
    reloadProbe = await page.evaluate(async () => window.TextVideoEditerNativeReloadPersistenceProbe.verify());
    if (reloadProbe?.status !== "passed") {
      await page.evaluate(async () => window.TextVideoEditerNativeReloadPersistenceProbe.cleanup().catch(() => null));
    }
    check("indexeddb-survives-page-reload",
      reloadProbe?.status === "passed" && reloadProbe?.verified === true
        && reloadProbe?.pageInstanceChanged === true && reloadProbe?.cleanupConfirmed === true,
      "status=" + (reloadProbe?.status || "unknown")
        + ", pageInstanceChanged=" + reloadProbe?.pageInstanceChanged
        + ", cleanupConfirmed=" + reloadProbe?.cleanupConfirmed);
  } else {
    timelineTransformTests = { name: "timeline-transform", available: false, passed: 0, total: 0, failed: [] };
    phase2MotionTests = { name: "phase2-motion", available: false, passed: 0, total: 0, failed: [] };
    check("timeline-transform-self-test", false, "Skipped because the diagnostics page was closed after a phase-one timeout");
    check("phase2-motion-self-test", false, "Skipped because the diagnostics page was closed after a phase-one timeout");
    reloadProbe = { status: "skipped", verified: false, pageInstanceChanged: false, cleanupConfirmed: false };
    check("indexeddb-survives-page-reload", false, "Skipped because the diagnostics page was closed after a phase-one timeout");
  }


  // Exercise the real editor UI in a fresh browser profile using the startup-seeded sample project.
  let uiContext = null;
  const uiPageErrors = [];
  const uiConsoleErrors = [];
  let uiAcceptance = {
    status: "not-run",
    projectOpened: false,
    fixtureElementSelected: false,
    previewOperateMode: false,
    resizeDirections: [],
    shiftAspectRatio: null,
    altCenterHold: null,
    rotation: null,
    escapeCancel: null,
    undoRedo: null
  };
  try {
    // Keep interactive UI acceptance isolated from the diagnostics/codec workload.
    uiContext = await browser.newContext({
      viewport: { width: 1365, height: 900 },
      deviceScaleFactor: 1
    });
    const uiPage = await uiContext.newPage();
    uiPage.setDefaultTimeout(15000);
    uiPage.setDefaultNavigationTimeout(30000);
    uiPage.on("pageerror", (error) => uiPageErrors.push(String(error?.message || error)));
    uiPage.on("console", (message) => {
      if (message.type() === "error") uiConsoleErrors.push(message.text());
    });
    await uiPage.route("**/favicon.ico", (route) => route.fulfill({ status: 204, body: "" }));
    await uiPage.goto(baseUrl, { waitUntil: "load", timeout: 120000 });
    await uiPage.waitForFunction(() => {
      const overlay = document.querySelector("#appLoadingOverlay");
      const shell = document.querySelector("#applicationShell");
      return document.body.dataset.appView === "hub"
        && overlay && overlay.hidden === true
        && shell && shell.inert === false;
    }, null, { timeout: 90000 });
    const openProjectButton = uiPage.locator("#hubRecentProject [data-open-project]");
    await openProjectButton.waitFor({ state: "visible", timeout: 30000 });
    await openProjectButton.scrollIntoViewIfNeeded();
    await uiPage.waitForFunction(() => {
      const button = document.querySelector("#hubRecentProject [data-open-project]");
      if (!button) return false;
      const rect = button.getBoundingClientRect();
      const top = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return top === button || button.contains(top);
    }, null, { timeout: 30000 });
    console.log("[ui] startup sample project is available; opening via continue-working control");
    await openProjectButton.click({ timeout: 15000 });
    const openState = await uiPage.waitForFunction(() => {
      const app = document.querySelector("#app");
      const overlay = document.querySelector("#appLoadingOverlay");
      if (document.body.dataset.appView === "editor" && app && !app.hidden) {
        return {
          appView: document.body.dataset.appView,
          loadingHidden: overlay?.hidden === true,
          appHidden: app.hidden,
          toast: document.querySelector("#toast")?.textContent || ""
        };
      }
      return false;
    }, null, { timeout: 60000 }).catch(async error => {
      const state = await uiPage.evaluate(() => ({
        appView: document.body.dataset.appView,
        appHidden: document.querySelector("#app")?.hidden ?? null,
        loading: (() => {
          const el = document.querySelector("#appLoadingOverlay");
          return el ? { hidden: el.hidden, busy: el.getAttribute("aria-busy"), label: document.querySelector("#appLoadingStageDetail")?.textContent || "" } : null;
        })(),
        toast: document.querySelector("#toast")?.textContent || "",
        projectName: document.querySelector("#projectName")?.value || "",
        projectButtons: [...document.querySelectorAll("#hubRecentProject [data-open-project], #hubProjectList [data-open-project]")].map(b => ({id:b.dataset.openProject,text:b.textContent.trim()}))
      }));
      throw new Error(String(error?.message||error) + " | state=" + JSON.stringify(state));
    });
    console.log("[ui] editor transition started " + JSON.stringify(openState));
    await uiPage.locator("#app").waitFor({ state: "visible", timeout: 30000 });
    // Project opening uses a blocking AppLoading overlay and temporarily marks
    // applicationShell inert. Visibility of #app alone is not an input-ready signal.
    await uiPage.waitForFunction(() => {
      const overlay = document.querySelector("#appLoadingOverlay");
      const shell = document.querySelector("#applicationShell");
      const app = document.querySelector("#app");
      return document.body.dataset.appView === "editor"
        && app && !app.hidden
        && overlay && overlay.hidden === true
        && shell && shell.inert === false;
    }, null, { timeout: 60000 });
    console.log("[ui] editor ready; startup sample project loaded");
    uiAcceptance.projectOpened = true;
    check("ui-sample-project-opened", true, "Opened the startup-seeded sample project through the project hub UI");
    await uiPage.locator('[data-inspect="transform.width"]').waitFor({ state: "visible", timeout: 15000 });
    const subtitleClip = uiPage.locator('#timelineTracks .clip[data-element-id="subtitle_001"]');
    await subtitleClip.waitFor({ state: "visible", timeout: 15000 });
    await subtitleClip.click({ timeout: 15000 });
    await uiPage.waitForFunction(() => {
      const width = document.querySelector('[data-inspect="transform.width"]');
      const height = document.querySelector('[data-inspect="transform.height"]');
      return width && height && Number(width.value) === 1600 && Number(height.value) === 180;
    }, null, { timeout: 15000 });
    uiAcceptance.fixtureElementSelected = true;
    check("ui-sample-subtitle-selected", true,
      "Selected the existing subtitle clip through the timeline; playback time follows its active interval");

    await uiPage.locator("#previewModeSelect").selectOption("operate", { timeout: 10000 });
    await uiPage.waitForFunction(() => {
      const box = document.querySelector("#previewSelectionBox");
      return box && !box.hidden && box.classList.contains("is-operating")
        && document.querySelector('[data-preview-handle="se"]');
    }, null, { timeout: 10000 });
    uiAcceptance.previewOperateMode = true;
    check("ui-preview-operate-mode", true, "Selection handles are visible in operate mode");

    const readUiTransform = async () => uiPage.evaluate(() => {
      const read = (key) => {
        const input = document.querySelector('[data-inspect="transform.' + key + '"]');
        return input && input.value !== "" ? Number(input.value) : null;
      };
      return {
        x: read("x"), y: read("y"), width: read("width"),
        height: read("height"), rotation: read("rotation")
      };
    });
    const waitForUiTransform = async (expected, timeout = 8000) => {
      await uiPage.waitForFunction((target) => {
        const read = (key) => {
          const input = document.querySelector('[data-inspect="transform.' + key + '"]');
          return input && input.value !== "" ? Number(input.value) : null;
        };
        return Object.entries(target).every(([key, value]) => {
          const actual = read(key);
          return Number.isFinite(actual) && Math.abs(actual - value) < 0.15;
        });
      }, expected, { timeout });
    };
    const dragPreviewHandle = async (name, dx, dy, modifier = null) => {
      const handle = uiPage.locator('[data-preview-handle="' + name + '"]');
      await handle.waitFor({ state: "visible", timeout: 8000 });
      const rect = await handle.boundingBox();
      if (!rect) throw new Error("Handle has no visible bounding box: " + name);
      const start = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
      if (modifier) await uiPage.keyboard.down(modifier);
      try {
        await uiPage.mouse.move(start.x, start.y);
        await uiPage.mouse.down();
        await uiPage.mouse.move(start.x + dx, start.y + dy, { steps: 5 });
        await uiPage.mouse.up();
      } finally {
        if (modifier) await uiPage.keyboard.up(modifier).catch(() => {});
      }
      await uiPage.waitForTimeout(50);
      return await readUiTransform();
    };

    const directions = [
      ["nw", 8, 8, ["x", "y", "width", "height"]],
      ["n", 0, 8, ["y", "height"]],
      ["ne", -8, 8, ["y", "width", "height"]],
      ["e", -8, 0, ["width"]],
      ["se", -8, -8, ["width", "height"]],
      ["s", 0, -8, ["height"]],
      ["sw", 8, -8, ["x", "width", "height"]],
      ["w", 8, 0, ["x", "width"]]
    ];
    for (const [name, dx, dy, expectedKeys] of directions) {
      console.log("[ui] drag handle " + name);
      const before = await readUiTransform();
      const after = await dragPreviewHandle(name, dx, dy);
      const changed = expectedKeys.filter((key) =>
        Number.isFinite(before[key]) && Number.isFinite(after[key])
          && Math.abs(after[key] - before[key]) > 0.15
      );
      const ok = changed.length === expectedKeys.length;
      uiAcceptance.resizeDirections.push({ handle: name, ok, changed });
      check("ui-resize-handle-" + name, ok,
        "expected=" + expectedKeys.join(",") + "; changed=" + changed.join(","));
    }

    console.log("[ui] modifier tests");
    const shiftBefore = await readUiTransform();
    const shiftAfter = await dragPreviewHandle("e", -10, 0, "Shift");
    const shiftRatioBefore = shiftBefore.width / shiftBefore.height;
    const shiftRatioAfter = shiftAfter.width / shiftAfter.height;
    const shiftOk = Math.abs(shiftRatioAfter - shiftRatioBefore) <= Math.max(0.015, shiftRatioBefore * 0.015)
      && Math.abs(shiftAfter.width - shiftBefore.width) > 0.15;
    uiAcceptance.shiftAspectRatio = {
      ok: shiftOk, before: shiftRatioBefore, after: shiftRatioAfter
    };
    check("ui-shift-preserves-aspect-ratio", shiftOk,
      "ratio before=" + shiftRatioBefore.toFixed(5) + "; after=" + shiftRatioAfter.toFixed(5));

    const altBefore = await readUiTransform();
    const altAfter = await dragPreviewHandle("e", -10, 0, "Alt");
    const centerBefore = altBefore.x + altBefore.width / 2;
    const centerAfter = altAfter.x + altAfter.width / 2;
    const altOk = Math.abs(centerAfter - centerBefore) <= 1.5
      && Math.abs(altAfter.width - altBefore.width) > 0.15;
    uiAcceptance.altCenterHold = {
      ok: altOk, centerBefore, centerAfter,
      widthBefore: altBefore.width, widthAfter: altAfter.width
    };
    check("ui-alt-keeps-resize-center", altOk,
      "center delta=" + (centerAfter - centerBefore).toFixed(3)
        + "; width " + altBefore.width.toFixed(2) + " -> " + altAfter.width.toFixed(2));

    console.log("[ui] rotation test");
    const rotationBefore = await readUiTransform();
    await dragPreviewHandle("rotate", 12, 0);
    const rotationAfter = await readUiTransform();
    const rotationOk = Math.abs(rotationAfter.rotation - rotationBefore.rotation) > 0.5;
    uiAcceptance.rotation = {
      ok: rotationOk, before: rotationBefore.rotation, after: rotationAfter.rotation
    };
    check("ui-rotation-handle", rotationOk,
      "rotation " + rotationBefore.rotation + " -> " + rotationAfter.rotation);

    console.log("[ui] Escape cancellation test");
    const cancelBefore = await readUiTransform();
    const cancelHandle = uiPage.locator('[data-preview-handle="se"]');
    const cancelRect = await cancelHandle.boundingBox();
    if (!cancelRect) throw new Error("SE handle unavailable for Escape cancellation");
    const cancelPoint = {
      x: cancelRect.x + cancelRect.width / 2,
      y: cancelRect.y + cancelRect.height / 2
    };
    await uiPage.mouse.move(cancelPoint.x, cancelPoint.y);
    await uiPage.mouse.down();
    await uiPage.mouse.move(cancelPoint.x - 12, cancelPoint.y - 9, { steps: 4 });
    await uiPage.keyboard.press("Escape");
    await uiPage.mouse.up();
    await waitForUiTransform(cancelBefore);
    const cancelAfter = await readUiTransform();
    const cancelOk = ["x", "y", "width", "height", "rotation"].every((key) =>
      Math.abs(cancelAfter[key] - cancelBefore[key]) < 0.15
    );
    uiAcceptance.escapeCancel = { ok: cancelOk };
    check("ui-escape-cancels-transform", cancelOk,
      "transform restored to the pre-drag values");

    console.log("[ui] Undo/Redo test");
    const historyBefore = await readUiTransform();
    const historyAfter = await dragPreviewHandle("se", -10, -7);
    const historyChanged = Math.abs(historyAfter.width - historyBefore.width) > 0.15
      || Math.abs(historyAfter.height - historyBefore.height) > 0.15;
    if (!historyChanged) throw new Error("Could not create a transform history entry");
    const undo = uiPage.locator("#undoBtn");
    const redo = uiPage.locator("#redoBtn");
    await undo.waitFor({ state: "visible", timeout: 8000 });
    if (await undo.isDisabled()) throw new Error("Undo button remained disabled after a UI transform");
    await undo.click({ timeout: 10000 });
    await waitForUiTransform(historyBefore);
    const undone = await readUiTransform();
    const undoOk = ["x", "y", "width", "height", "rotation"].every((key) =>
      Math.abs(undone[key] - historyBefore[key]) < 0.15
    );
    if (await redo.isDisabled()) throw new Error("Redo button remained disabled after Undo");
    await redo.click({ timeout: 10000 });
    await waitForUiTransform(historyAfter);
    const redone = await readUiTransform();
    const redoOk = ["x", "y", "width", "height", "rotation"].every((key) =>
      Math.abs(redone[key] - historyAfter[key]) < 0.15
    );
    const historyOk = undoOk && redoOk;
    uiAcceptance.undoRedo = { ok: historyOk, undo: undoOk, redo: redoOk };
    check("ui-undo-redo-buttons", historyOk,
      "Undo=" + undoOk + "; Redo=" + redoOk);
    console.log("[ui] interaction tests complete");
    uiAcceptance.status = checks.filter((item) => item.id.startsWith("ui-") && !item.ok).length === 0
      ? "passed" : "failed";
  } catch (error) {
    const detail = String(error?.message || error);
    console.error("[ui] failed: " + detail);
    check("ui-interaction-workflow", false, detail);
    uiAcceptance.status = "failed";
    uiAcceptance.error = detail.slice(0, 1200);
    if (uiContext) {
      const activePage = uiContext.pages()[0];
      if (activePage) {
        await activePage.screenshot({ path: path.join(artifactDir, "browser-acceptance-ui-failure.png"), fullPage: false }).catch(() => {});
      }
    }
  } finally {
    if (uiContext) await uiContext.close().catch(() => {});
  }

  if (page) await page.waitForTimeout(500);
  check("no-page-exceptions", pageErrors.length === 0 && uiPageErrors.length === 0,
    [...pageErrors, ...uiPageErrors].slice(0, 5).join(" | ") || "0 page errors");
  check("no-console-errors", consoleErrors.length === 0 && uiConsoleErrors.length === 0,
    [...consoleErrors, ...uiConsoleErrors].slice(0, 5).join(" | ") || "0 console errors");

  const report = {
    schema: "TextVideoEditer.BrowserAcceptanceReport",
    schemaVersion: 1,
    testedAt: new Date().toISOString(),
    commit: process.env.GITHUB_SHA || null,
    runId: process.env.GITHUB_RUN_ID || null,
    application: boot,
    phase1: {
      status: phase1Report?.status || "unknown",
      phase1ReleaseReady: phase1Report?.phase1ReleaseReady === true,
      releaseGates: phase1Report?.releaseGates || null,
      hardFailures: Number(phase1Report?.summary?.hardFailures) || 0,
      environmentLimitedItems: Number(phase1Report?.summary?.environmentLimitedItems) || 0,
      engineTests: { passed: enginePassed, total: engineTotal, failed: engineFailed },
      workflowPreflight: workflow ? {
        counts: workflow.counts || null,
        projectDataV2Roundtrip: projectRoundtrip ? {
          status: projectRoundtrip.status,
          detail: projectRoundtrip.detail
        } : null
      } : null,
      nativeStorage: storage ? { ok: storage.ok === true, skipped: storage.skipped === true } : null,
      nativeBackupRestore: restore ? { ok: restore.ok === true, skipped: restore.skipped === true } : null,
      nativeCrossTab: crossTab ? {
        status: crossTab.status || null,
        passed: Number(crossTab.passed) || 0,
        total: Number(crossTab.total) || 0,
        reason: crossTab.reason || null
      } : null,
      nativeCrossContextPrimitive: crossContextPrimitive ? {
        status: crossContextPrimitive.status || null,
        passed: Number(crossContextPrimitive.passed) || 0,
        total: Number(crossContextPrimitive.total) || 0,
        reason: crossContextPrimitive.reason || null,
        checks: (crossContextPrimitive.checks || []).map((check) => ({ name: check.name, ok: check.ok, detail: check.detail || null }))
      } : null,
      syntheticMedia: media ? { counts: media.counts || null } : null,
      exportE2E: exportE2E ? {
        status: exportE2E.status || null,
        code: exportE2E.code || null,
        reason: exportE2E.reason || null,
        message: exportE2E.message || null,
        readiness: exportE2E.readiness ? {
          ready: exportE2E.readiness.ready,
          coreReady: exportE2E.readiness.coreReady,
          audioReady: exportE2E.readiness.audioReady,
          missing: exportE2E.readiness.missing || [],
          warnings: exportE2E.readiness.warnings || [],
          secureContext: exportE2E.readiness.secureContext,
          opfs: exportE2E.readiness.opfs,
          fileSystemAccess: exportE2E.readiness.fileSystemAccess
        } : null,
        formats: (exportE2E.results || exportE2E.formats || []).map((item) => ({
          format: item.format || item.name || null,
          status: item.status || null,
          code: item.code || null,
          message: item.message || null,
          codec: item.codec || null,
          outputTarget: item.outputTarget || null,
          bytesWritten: item.bytesWritten ?? null,
          fileBytes: item.fileBytes ?? null,
          videoDecode: item.videoDecode ?? null,
          audioDecode: item.audioDecode ?? null,
          videoDuration: item.videoDuration ?? null,
          audioDuration: item.audioDuration ?? null,
          syncDeltaSeconds: item.syncDeltaSeconds ?? null,
          syncStartDeltaSeconds: item.syncStartDeltaSeconds ?? null,
          videoSeekCoverage: item.videoSeekCoverage ? {
            ok: item.videoSeekCoverage.ok,
            reason: item.videoSeekCoverage.reason || null,
            probeCount: item.videoSeekCoverage.probeCount ?? null
          } : null,
          audioSeekCoverage: item.audioSeekCoverage ? {
            ok: item.audioSeekCoverage.ok,
            reason: item.audioSeekCoverage.reason || null,
            probeCount: item.audioSeekCoverage.probeCount ?? null
          } : null,
          audioProbeDiagnostics: (item.audioProbeDiagnostics || []).map((probe) => ({
            targetTimestamp: probe.targetTimestamp ?? null,
            timestamp: probe.timestamp ?? null,
            duration: probe.duration ?? null,
            numberOfFrames: probe.numberOfFrames ?? null,
            sampleRate: probe.sampleRate ?? null
          })),
          opfsFallbackReason: item.opfsFallbackReason || null,
          outputFileCleared: item.outputFileCleared ?? null,
          outputFileMayRemain: item.outputFileMayRemain ?? null
        }))
      } : null,
      diagnosticFailures: {
        engine: engineResults.filter((item) => (item.failed || []).length > 0).map((item) => ({
          name: item.name, passed: item.passed, total: item.total, failed: item.failed
        })),
        workflow: (workflow?.results || []).filter((item) => item.status === "fail" || item.status === "warn").map((item) => ({
          id: item.id, label: item.label, status: item.status, detail: item.detail
        })),
        phase1Sections: (phase1Report?.sections || []).filter((item) => item.result?.status === "failed" || item.result?.ok === false).map((item) => ({
          name: item.name, status: item.result?.status || null, code: item.result?.code || null,
          reason: item.result?.reason || null, message: item.result?.message || null,
          counts: item.result?.counts || null,
          passed: item.result?.passed ?? null,
          total: item.result?.total ?? null,
          checks: (item.result?.checks || []).map((check) => ({ name: check.name, ok: check.ok, detail: check.detail || null }))
        }))
      }
    },
    timelineTransformTests,
    phase2MotionTests,
    reloadProbe: reloadProbe ? {
      status: reloadProbe.status,
      verified: reloadProbe.verified === true,
      pageInstanceChanged: reloadProbe.pageInstanceChanged === true,
      cleanupConfirmed: reloadProbe.cleanupConfirmed === true,
      elapsedMs: reloadProbe.elapsedMs || null,
      evidenceLevel: reloadProbe.evidenceLevel || null
    } : null,
    uiAcceptance,
    verifiedExportFormats,
    mp4ExportStatus: exportFormats.find((item) => item.format === "mp4")?.status || "not-reported",
    runtime: { pageErrors, consoleErrors, consoleWarnings, uiPageErrors, uiConsoleErrors },
    checks,
    failures,
    overall: failures.length === 0 ? "passed" : "failed",
    manualAcceptanceStillRequired: [
      "物理的な別タブ・ブラウザー完全再起動",
      "MP4/WebMファイルのOS外部プレーヤー再生確認",
      "Firefox/Safari相当ブラウザーでの確認"
    ]
  };
  await fs.writeFile(path.join(artifactDir, "browser-acceptance.json"), JSON.stringify(report, null, 2) + "\n", "utf8");
  if (failures.length > 0 && page) {
    await page.screenshot({ path: path.join(artifactDir, "browser-acceptance-failure.png"), fullPage: false }).catch(() => {});
  }
  console.log(JSON.stringify({
    overall: report.overall,
    checks: checks.map((item) => ({ id: item.id, ok: item.ok, detail: item.detail })),
    phase1Status: report.phase1.status,
    phase1ReleaseReady: report.phase1.phase1ReleaseReady,
    reloadProbe: report.reloadProbe,
    pageErrors: pageErrors.length,
    consoleErrors: consoleErrors.length
  }, null, 2));
  if (failures.length > 0) process.exitCode = 1;
}

try {
  await main();
} catch (error) {
  failures.push("runner-exception: " + String(error?.stack || error));
  await fs.mkdir(artifactDir, { recursive: true }).catch(() => {});
  const partial = {
    schema: "TextVideoEditer.BrowserAcceptanceReport",
    testedAt: new Date().toISOString(),
    commit: process.env.GITHUB_SHA || null,
    application: boot,
    phase1: phase1Report ? { status: phase1Report.status, summary: phase1Report.summary } : null,
    timelineTransformTests,
    phase2MotionTests,
    reloadProbe,
    runtime: { pageErrors, consoleErrors, consoleWarnings },
    checks,
    failures,
    overall: "failed"
  };
  await fs.writeFile(path.join(artifactDir, "browser-acceptance.json"), JSON.stringify(partial, null, 2) + "\n", "utf8").catch(() => {});
  console.error(error?.stack || error);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close().catch(() => {});
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
}