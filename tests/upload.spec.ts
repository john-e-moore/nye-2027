import { expect, test, type Page } from "@playwright/test";

const storage = "http://localhost:3138/**";
const complete = "**/api/photos/upload/complete";
const ok = { json: { ok: true } };
const photo = { name: "party.jpg", mimeType: "image/jpeg", buffer: Buffer.from("photo") };

async function submit(page: Page, files = [photo]) {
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
