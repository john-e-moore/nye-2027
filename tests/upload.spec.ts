import { createServer } from "node:http";
import { writeFile, unlink } from "node:fs/promises";
import { chromium, expect, test, type Page } from "@playwright/test";

const storage = "http://localhost:3138/**";
const complete = "**/api/photos/upload/complete";
const ok = { json: { ok: true } };
const photo = { name: "party.jpg", mimeType: "image/jpeg", buffer: Buffer.from("photo") };

async function submit(page: Page, files: (typeof photo)[] | string[] = [photo]) {
  await page.goto("/photos");
  await page.getByLabel("Party code").fill("test-code");
  await page.getByLabel("Your name").fill("Guest");
  await page.getByLabel("Choose photos").setInputFiles(files);
  await page.getByRole("button", { name: "Add photos" }).click();
}

test("50 mobile uploads survive server errors without sending successful files twice", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 840 });
  const paths = new Set<string>();
  let active = 0, peak = 0, transfers = 0, completions = 0;
  await page.route(storage, async (route) => {
    transfers++;
    const pathname = new URL(route.request().url()).searchParams.get("pathname")!;
    paths.add(pathname);
    peak = Math.max(peak, ++active);
    await new Promise((resolve) => setTimeout(resolve, 35));
    active--;
    await route.fulfill({ json: { pathname } });
  });
  await page.route(complete, async (route) => {
    completions++;
    if (completions === 1) return route.abort("connectionreset");
    if (completions === 2) return route.fulfill({ status: 503 });
    if (completions === 3) return route.fulfill({ status: 429 });
    await route.fulfill(ok);
  });
  await submit(page, Array.from({ length: 50 }, (_, i) => ({ ...photo, name: i + ".jpg" })));
  await expect(page.getByRole("status")).toContainText("50 photos added", { timeout: 30_000 });
  expect(peak).toBe(2);
  expect(transfers).toBe(50);
  expect(paths.size).toBe(50);
  expect(completions).toBe(53);
});

test("a stalled upload is checked and retried at the same destination", async ({ page }) => {
  await page.clock.install();
  const paths: string[] = [];
  await page.route(storage, async (route) => {
    paths.push(new URL(route.request().url()).searchParams.get("pathname")!);
    if (paths.length > 1) await route.fulfill({ json: { pathname: paths[1] } });
  });
  await page.route(complete, (route) => route.fulfill(paths.length === 1 ? { status: 404 } : ok));
  await submit(page);
  await expect.poll(() => paths.length).toBe(1);
  await page.clock.fastForward(46_000);
  await expect(page.getByRole("status")).toContainText("1 photo added", { timeout: 10_000 });
  expect(paths).toEqual([paths[0], paths[0]]);
});

test("permanent failures show individual reasons and leave only failed files selected", async ({ page }) => {
  let transfers = 0;
  await page.route(storage, (route) => {
    transfers++;
    return route.fulfill({ json: {} });
  });
  let completions = 0;
  await page.route(complete, (route) => route.fulfill(++completions === 1
    ? { status: 422, json: { error: "This photo exceeds 55 megapixels." } } : ok));
  await submit(page, [photo, { ...photo, name: "ok.jpg" }, { ...photo, name: "movie.mp4" },
    { ...photo, name: "empty.jpg", buffer: Buffer.alloc(0) }]);
  await expect(page.getByRole("status")).toContainText("1 photo added");
  await expect(page.getByRole("listitem")).toHaveCount(3);
  await expect(page.getByText(/exceeds 55 megapixels/)).toBeVisible();
  await expect(page.getByText(/Unsupported file type/)).toBeVisible();
  await expect(page.getByText(/file is empty/)).toBeVisible();
  expect(transfers).toBe(2);
  expect(completions).toBe(2);
});

test("the recovery route refuses unsigned notifications and token requests", async ({ request }) => {
  for (const type of ["blob.upload-completed", "blob.generate-client-token"]) {
    const result = await request.post("/api/photos/upload/recover", { data: { type, payload: {} } });
    expect(result.status()).toBe(400);
  }
});

test("reconnecting resumes the queue without another tap", async ({ page, context }) => {
  let tries = 0;
  await page.route("**/api/photos/upload", async (route) => {
    if (++tries === 1) {
      await context.setOffline(true);
      return route.abort("internetdisconnected");
    }
    await route.continue();
  });
  await page.route(storage, (route) => route.fulfill({ json: {} }));
  await page.route(complete, (route) => route.fulfill(ok));
  await submit(page);
  await expect(page.getByRole("status")).toContainText("Waiting for your connection");
  await context.setOffline(false);
  await expect(page.getByRole("status")).toContainText("1 photo added");
  expect(tries).toBe(2);
});

test("after repeated server failures a manual retry only confirms the unfinished upload", async ({ page }) => {
  let transfers = 0;
  await page.route(storage, (route) => {
    transfers++;
    return route.fulfill({ json: {} });
  });
  let interrupted = "";
  let attempts = 0;
  await page.route(complete, (route) => {
    const { pathname } = route.request().postDataJSON();
    interrupted ||= pathname;
    if (interrupted === pathname && ++attempts <= 4) return route.fulfill({ status: 500 });
    return route.fulfill(ok);
  });
  await submit(page, [photo, { ...photo, name: "second.jpg" }]);
  await expect(page.locator("form").getByRole("alert")).toContainText("1 couldn’t be added", { timeout: 15_000 });
  await expect(page.getByRole("listitem")).toHaveCount(1);
  expect(attempts).toBe(4);
  await page.getByRole("button", { name: "Retry remaining photos" }).click();
  await expect(page.locator("form").getByRole("alert")).toHaveCount(0);
  await expect(page.getByRole("listitem")).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText("1 photo added");
  expect(attempts).toBe(5);
  expect(transfers).toBe(2);
});

async function savedCount(page: Page) {
  return page.evaluate(() => new Promise<number>((resolve, reject) => {
    const request = indexedDB.open("nye-2027-uploads");
    request.onsuccess = () => {
      const db = request.result;
      const count = db.transaction("photos").objectStore("photos").count();
      count.onsuccess = () => { db.close(); resolve(count.result); };
      count.onerror = () => reject(count.error);
    };
    request.onerror = () => reject(request.error);
  }));
}

test("restarting the browser confirms prior uploads and sends the remaining files", async ({ baseURL }, info) => {
  const open = () => chromium.launchPersistentContext(info.outputPath("profile"), {
    baseURL, viewport: { width: 390, height: 840 }, serviceWorkers: "block",
  });
  const first = await open();
  const received = new Set<string>();
  const sent: string[] = [];
  const files = Array.from({ length: 5 }, (_, i) => ({
    ...photo, name: i + ".jpg", buffer: Buffer.from("test file " + i),
  }));
  const blob = createServer(async (request, response) => {
    response.setHeader("Access-Control-Allow-Origin", "*");
    response.setHeader("Access-Control-Allow-Methods", "PUT, OPTIONS");
    response.setHeader("Access-Control-Allow-Headers", request.headers["access-control-request-headers"] ?? "*");
    if (request.method === "PUT") {
      const path = new URL(request.url!, "http://localhost:3138").searchParams.get("pathname")!;
      received.add(path);
      const bytes: Buffer[] = [];
      for await (const chunk of request) bytes.push(chunk);
      sent.push(Buffer.concat(bytes).toString());
    }
    response.end("{}");
  });
  await new Promise<void>((resolve) => blob.listen(3138, "localhost", resolve));
  const originals = files.map((file) => info.outputPath(file.name));
  await Promise.all(files.map((file, i) => writeFile(originals[i], file.buffer)));
  try {
    const page = first.pages()[0];
    let completed = 0;
    await page.route(complete, async (route) => {
      if (++completed === 1) await route.fulfill(ok);
    });
    await submit(page, originals);
    await expect.poll(() => completed).toBe(3);
    await expect.poll(() => savedCount(page)).toBe(4);
    await expect(page.getByText(/Saved on this device/)).toBeVisible();
  } catch (error) {
    blob.close();
    throw error;
  } finally {
    await first.close();
  }
  await Promise.all(originals.map((path) => unlink(path)));
  const second = await open();
  try {
    const page = second.pages()[0];
    await page.route(complete, (route) =>
      route.fulfill(received.has(route.request().postDataJSON().pathname) ? ok : { status: 404 }));
    await page.goto("/photos");
    await expect(page.getByRole("status")).toContainText("4 photos added", { timeout: 15_000 });
    expect(sent.sort()).toEqual(files.map((file) => file.buffer.toString()));
    expect(received.size).toBe(5);
    expect(await savedCount(page)).toBe(0);
    await page.reload();
    await expect(page.getByLabel("Choose photos")).toBeEnabled();
    expect(sent.length).toBe(5);
  } finally {
    blob.close();
    await second.close();
  }
});

test("an expired session keeps the queue until sign-in or explicit removal", async ({ page, context }) => {
  await page.route(storage, (route) => route.fulfill({ json: {} }));
  await page.route(complete, (route) => route.fulfill({ status: 401 }));
  await submit(page);
  await expect(page.getByText("Enter the party code again to finish uploading.").first()).toBeVisible();
  await context.clearCookies();
  await page.reload();
  await expect(page.getByRole("button", { name: "Clear remaining uploads" })).toBeVisible();
  expect(await savedCount(page)).toBe(1);
  await expect(page.getByLabel("Party code")).toHaveValue("");
  await page.getByRole("button", { name: "Clear remaining uploads" }).click();
  await expect(page.getByLabel("Choose photos")).toBeEnabled();
  expect(await savedCount(page)).toBe(0);
  await page.reload();
  await expect(page.getByLabel("Choose photos")).toBeEnabled();
  await expect(page.getByRole("listitem")).toHaveCount(0);
});

test("storage unavailable falls back to foreground uploads", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, "indexedDB", { value: undefined }));
  await page.route(storage, (route) => route.fulfill({ json: {} }));
  await page.route(complete, (route) => route.fulfill(ok));
  await submit(page);
  await expect(page.getByRole("status")).toContainText("1 photo added");
  await expect(page.getByText(/couldn’t save the queue/)).toBeVisible();
});

test("the background worker picks up queued files without racing active transfers", async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 840 });
  const paths = new Set<string>();
  let foreground = 0, background = 0;
  await context.route(storage, async (route) => {
    const request = route.request();
    paths.add(new URL(request.url()).searchParams.get("pathname")!);
    if (request.serviceWorker()) {
      background++;
      await route.fulfill({ json: {} });
    } else {
      foreground++;
    }
  });
  await context.route(complete, (route) => route.fulfill(ok));
  await submit(page, [photo, { ...photo, name: "b.jpg" }, { ...photo, name: "c.jpg" }]);
  await expect.poll(() => foreground).toBe(2);
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    registration.active!.postMessage("resume-photos");
  });
  await expect.poll(() => background).toBe(1);
  await expect.poll(() => savedCount(page)).toBe(2);
  expect(paths.size).toBe(3);
});

test("signing back in finishes a saved photo without another transfer", async ({ page }) => {
  let sent = 0, checks = 0;
  await page.route(storage, (route) => {
    sent++;
    return route.fulfill({ json: {} });
  });
  await page.route(complete, (route) => route.fulfill(++checks <= 2 ? { status: 401 } : ok));
  await submit(page);
  await expect(page.getByRole("button", { name: "Clear remaining uploads" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Clear remaining uploads" })).toBeVisible();
  await page.getByLabel("Party code").fill("test-code");
  await page.getByRole("button", { name: "Retry remaining photos" }).click();
  await expect(page.getByRole("status")).toContainText("1 photo added");
  expect(await savedCount(page)).toBe(0);
  expect(sent).toBe(1);
});

test("stale photos expire without being sent again", async ({ page }) => {
  let checks = 0;
  await page.route(storage, (route) => route.fulfill({ json: {} }));
  await page.route(complete, (route) => {
    checks++;
    return route.fulfill({ status: 401 });
  });
  await submit(page);
  await expect(page.getByRole("button", { name: "Clear remaining uploads" })).toBeVisible();
  await page.clock.setFixedTime(new Date(Date.now() + 25 * 60 * 60 * 1000));
  await page.reload();
  await expect(page.getByLabel("Choose photos")).toBeEnabled();
  expect(await savedCount(page)).toBe(0);
  expect(checks).toBe(1);
});
