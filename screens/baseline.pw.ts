import { expect, test, type Locator, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { arch, cpus, platform, release, totalmem } from "node:os";

// STEP records from the pinned West Riverside exports, not Strata's importer.
const hospitals = [
  { file: "arc_ifc4", step: "#103435", globalId: "0wnIlZHCn3xfEBwqyDFlkV" },
  { file: "mech_ifc4", step: "#3261", globalId: "38mgLsUHP0CBIlmkuIlPoQ" },
];

if (process.env.STRATA_BASELINE === "1") {
  test.use({ reducedMotion: "reduce", deviceScaleFactor: 1 });

  test("house: fitted Interior, Exterior and exploded geometry", async ({ page }) => {
    await page.goto("/");
    const interior = page.getByRole("button", { name: "Interior" });
    const exterior = page.getByRole("button", { name: "Exterior" });
    const explode = page.getByRole("button", { name: "Explode components" });
    await interior.click();
    await expect(interior).toHaveAttribute("aria-pressed", "true");
    const assembled = await drawing(page);
    await exterior.click();
    await expect(exterior).toHaveAttribute("aria-pressed", "true");
    const roof = await drawing(page);
    expect(roof.equals(assembled)).toBe(false);
    await interior.click();
    expect((await drawing(page)).equals(assembled)).toBe(true);
    await explode.click();
    await expect(explode).toHaveAttribute("aria-pressed", "true");
    const exploded = await drawing(page);
    expect(exploded.equals(assembled) || exploded.equals(roof)).toBe(false);
    await explode.click();
    expect((await drawing(page)).equals(assembled)).toBe(true);

    // The original fitted camera must still pick the same room after reassembly.
    await page.locator("canvas").click({ position: { x: 535, y: 344 } });
    const selection = page.getByRole("region", { name: "Selection" });
    await expect(selection).toContainText("#85");
    await expect(selection).toContainText("0xY$LvXaDEswJDk_VU74C_");
    await expect(page.getByRole("button", { name: /living room/i, pressed: true })).toBeVisible();
    expect.soft(assembled).toMatchSnapshot("house-interior.png");
    expect.soft(roof).toMatchSnapshot("house-exterior.png");
    expect.soft(exploded).toMatchSnapshot("house-exploded.png");
  });

  for (const { file, step, globalId } of hospitals) {
    test(`West Riverside: ${file} switch and zoom`, async ({ page, browser }) => {
      const runs = [];
      const model = `west_riverside_hospital/${file}.ifc`;
      // Hang guard only. These exports have no performance budget.
      test.setTimeout(3 * 120_000);
      for (let trial = 0; trial < 3; trial++) {
        await page.goto("/");
        await expect(page.getByRole("button", { name: /living room/i })).toBeVisible();
        const house = await page.locator("canvas").elementHandle();
        const switcher = page.getByLabel("Switch model");
        await expect(
          switcher.locator(`option[value="${model}"]`),
          "Run mise run fetch-models first",
        ).toHaveCount(1);
        const { image: fitted, ms: switchMs } = await measure(switcher, "change", async () => {
          await switcher.selectOption(model);
          await page.waitForFunction(
            (old) => !old.isConnected && !!document.querySelector("canvas, [role=alert]"),
            house,
            { timeout: 90_000 },
          );
          await expect(page.getByRole("alert")).toHaveCount(0);
        });

        const zoom = page.getByRole("button", { name: "Zoom in" });
        const { image: zoomed, ms: zoomMs } = await measure(zoom, "click", () => zoom.click());
        // A mounted but empty canvas cannot produce a reversible change in the drawing.
        expect(zoomed.equals(fitted)).toBe(false);
        await page.getByRole("button", { name: "Fit model" }).click();
        expect((await drawing(page)).equals(fitted)).toBe(true);

        await page.getByRole("searchbox", { name: "Search model" }).fill(step);
        await page.locator(`.matches [data-match=true][data-element="${step.slice(1)}"]`).click();
        const selection = page.getByRole("region", { name: "Selection" });
        await expect(selection).toContainText(globalId);
        await expect(selection.getByRole("img")).toBeVisible();
        expect(await page.pageErrors()).toEqual([]);
        if (trial === 0) expect.soft(fitted).toMatchSnapshot(`${file}.png`);
        runs.push({ switchMs, zoomMs });
      }

      const environment = await page.locator("canvas").evaluate((canvas: HTMLCanvasElement) => {
        const gl = canvas.getContext("webgl2")!;
        const debug = gl.getExtension("WEBGL_debug_renderer_info");
        return {
          userAgent: navigator.userAgent,
          viewport: [innerWidth, innerHeight],
          devicePixelRatio,
          renderer: String(gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)),
        };
      });
      const result = {
        model,
        recordedAt: new Date().toISOString(),
        environment: {
          ...environment,
          chrome: browser.version(),
          os: `${platform()} ${release()} ${arch()}`,
          cpu: cpus()[0]?.model,
          ramBytes: totalmem(),
        },
        method:
          "Production Chrome, reduced motion, fresh navigation to house before each switch. Browser change or Zoom in click to returned drawing screenshot, including frame waits, Playwright and capture overhead.",
        runs,
        median: {
          switchMs: median(runs.map((run) => run.switchMs)),
          zoomMs: median(runs.map((run) => run.zoomMs)),
        },
      };
      mkdirSync("private/baselines", { recursive: true });
      writeFileSync(
        `private/baselines/${file}-${Date.now()}.json`,
        JSON.stringify(result, null, 2) + "\n",
      );
    });
  }
}

async function drawing(page: Page) {
  // Let the on-demand WebGL frame composite. Exclude overlaid controls and their hover states.
  await page.evaluate(() => {
    const { promise, resolve } = Promise.withResolvers<void>();
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    return promise;
  });
  const { x, y, width, height } = (await page.locator("canvas").boundingBox())!;
  return page.screenshot({
    clip: { x: x + 80, y: y + 80, width: width - 160, height: height - 160 },
  });
}

async function measure(control: Locator, event: "change" | "click", act: () => Promise<void>) {
  await control.evaluate((element, type) => {
    element.addEventListener(type, () => performance.mark("input"), { capture: true, once: true });
  }, event);
  await act();
  const page = control.page();
  const image = await drawing(page);
  const ms = await page.evaluate(() => performance.measure("through-screenshot", "input").duration);
  return { image, ms };
}

function median(samples: number[]) {
  samples.sort((a, b) => a - b);
  return samples[Math.floor(samples.length / 2)]!;
}
