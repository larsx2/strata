import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const house = "fixtures/models/Building-Architecture.ifc";

test("navigate, inspect the real rooms and replace the model", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  const canvas = page.locator("canvas");
  const living = page.getByRole("button", { name: /living room/i });
  const modes = page.getByRole("group", { name: "Building view" }).getByRole("button");
  await expect(modes).toHaveText(["Exterior", "Interior"]);
  await expect(modes.first()).toHaveAttribute("aria-pressed", "true");
  await modes.last().click();
  await expect(living).toBeVisible();
  const inspector = page.getByRole("region", { name: "Selection" });
  const overflow = page.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        const root = document.documentElement;
        function measure() {
          if (root.scrollWidth > root.clientWidth || root.scrollHeight > root.clientHeight)
            return resolve(true);
          const drawer = document.querySelector(".selection");
          if (drawer && !drawer.getAnimations().length) return resolve(false);
          requestAnimationFrame(measure);
        }
        measure();
      }),
  );
  // Interior points on the two fitted volumes at the reference viewport.
  await canvas.click({ position: { x: 535, y: 344 } });
  await expect(inspector).toContainText("#85");
  expect(await overflow).toBe(false);
  await expect(living).toHaveAttribute("aria-pressed", "true");
  // Opening the inspector narrows the fitted viewport.
  await page.getByRole("button", { name: "Fit model" }).click();
  await canvas.click({ position: { x: 230, y: 495 } });
  await expect(inspector).toContainText("#135");
  await living.click();
  await expect(inspector).toContainText("0xY$LvXaDEswJDk_VU74C_");
  await expect(inspector).toContainText("Unknown");
  await page.getByRole("button", { name: /entry hall/i }).click();
  await expect(inspector).toContainText("18QhMtUIXBvQktPHXXxs7H");
  await page.mouse.move(0, 0);
  await page.getByRole("button", { name: "Fit model" }).click();
  await page.mouse.move(0, 0);
  const initial = await canvas.screenshot();
  await inspector.getByRole("button", { name: "Element actions" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Focus", exact: true }).click();
  await expect.poll(async () => (await canvas.screenshot()).equals(initial)).toBe(false);
  await page.getByRole("button", { name: "Fit model" }).click();
  await page.mouse.move(0, 0);
  await expect.poll(async () => (await canvas.screenshot()).equals(initial)).toBe(true);
  const box = (await canvas.boundingBox())!;
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  for (const button of ["left", "right"] as const) {
    const before = await canvas.screenshot();
    await page.mouse.move(x, y);
    await page.mouse.down({ button });
    await page.mouse.move(x + 90, y + 35, { steps: 5 });
    await page.mouse.up({ button });
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect((await canvas.screenshot()).equals(before)).toBe(false);
    await expect(inspector).toContainText("#135");
  }
  const beforeZoom = await canvas.screenshot();
  await page.mouse.wheel(0, -150);
  await expect.poll(async () => (await canvas.screenshot()).equals(beforeZoom)).toBe(false);
  await page.getByRole("button", { name: "Fit model" }).click();
  await page.mouse.move(0, 0);
  expect((await canvas.screenshot()).equals(initial)).toBe(true);
  await page.getByRole("button", { name: "Exterior" }).click();
  expect((await canvas.screenshot()).equals(initial)).toBe(false);
  const input = page.locator("header input[type=file]");
  await input.setInputFiles(house);
  await expect(modes.first()).toHaveAttribute("aria-pressed", "true");
  await expect(living).toBeVisible();
  await expect(inspector).toHaveCount(0);
  await input.setInputFiles({
    name: "broken.ifc",
    mimeType: "text/plain",
    buffer: Buffer.from("broken"),
  });
  await expect(page.getByRole("alert")).toContainText("IFC4");
  await expect(living).toHaveCount(0);
  await page.getByRole("button", { name: "Open sample" }).click();
  await expect(living).toBeVisible();
  expect(errors).toEqual([]);
});

test("cutaway keeps kitchen geometry visible through walls while orbiting highlighted rooms", async ({
  page,
}) => {
  await page.goto("/");
  const canvas = page.locator("canvas");
  async function orbit() {
    await page.getByRole("button", { name: "Interior" }).click();
    await page.getByText("Filters", { exact: true }).click();
    await page.getByRole("button", { name: "Apply filters" }).click();
    const { x, height } = (await canvas.boundingBox())!;
    const images = [];
    for (const [turn, tilt] of [
      [3, -0.1],
      [3, 0],
      [1, 0],
      [0, -0.13],
    ] as const) {
      await page.mouse.move(x + 450, 400);
      await page.mouse.down();
      await page.mouse.move(x + 450 + (turn * height) / 8, 400 + tilt * height, { steps: 6 });
      await page.mouse.up();
      images.push(await canvas.screenshot());
    }
    return images;
  }
  const furnished = await orbit();
  // Remove only #116's representation. Same extents, camera, lighting and room query.
  const empty = readFileSync(house, "utf8").replace("#120,#132,", "#120,$,");
  await page
    .locator("header input[type=file]")
    .setInputFiles({ name: "empty.ifc", mimeType: "text/plain", buffer: Buffer.from(empty) });
  for (const [angle, pixels] of (await orbit()).entries()) {
    expect(pixels.equals(furnished[angle]!)).toBe(false);
  }
});

test("explode and reassemble the single-storey house without changing the query", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const canvas = page.locator("canvas");
  const toggle = page.getByRole("button", { name: "Explode components" });
  await expect(toggle).toBeVisible();
  await page.getByRole("button", { name: "Interior" }).click();
  // Compare the model, excluding the overlaid toolbar's hover and pressed states.
  const { x, y, width, height } = (await canvas.boundingBox())!;
  const drawing = () => page.screenshot({ clip: { x, y: y + 80, width, height: height - 80 } });
  const initial = await drawing();
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  const assembled = async () => (await drawing()).equals(initial);
  await expect.poll(assembled).toBe(false);
  await expect(page.locator(".matches [data-match=true]")).toHaveCount(2);
  await toggle.click();
  await expect.poll(assembled).toBe(true);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await toggle.click();
  await expect.poll(assembled).toBe(false);
  await toggle.click();
  await expect.poll(assembled).toBe(true);
});

test("inspecting a parent cancels the child's queued and active camera moves", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.clock.install({ time: new Date(2026, 0, 1, 9) });
  await page.goto("/");
  const search = page.getByRole("searchbox", { name: "Search model" });
  await search.fill("kitchen");
  await search.press("Enter");
  const kitchen = page.locator(".matches [data-match=true]");
  const inspector = page.getByRole("region", { name: "Selection" });
  const parent = inspector.getByRole("button", { name: "Inspect parent #85" });
  const fit = page.getByRole("button", { name: "Fit model" });
  await kitchen.click();
  await expect(parent).toBeVisible();
  await page.clock.pauseAt(new Date(2026, 0, 1, 10));
  await fit.click();
  const { x, y, width, height } = (await page.locator("canvas").boundingBox())!;
  const drawing = () => page.screenshot({ clip: { x, y: y + 80, width, height: height - 160 } });

  await page.getByRole("button", { name: "Explode components" }).click();
  await page.clock.fastForward(180);
  await parent.click();
  await expect(inspector.getByRole("heading", { name: /living room/i })).toBeVisible();
  // Finish the explosion, then advance past any focus it started.
  await page.clock.fastForward(600);
  await page.clock.fastForward(500);
  const inspected = await drawing();
  await fit.click();
  await page.clock.fastForward(32);
  expect((await drawing()).equals(inspected)).toBe(true);

  // A new focus still starts. Inspecting the same parent mid-glide freezes that view.
  await kitchen.click();
  await page.clock.fastForward(160);
  await parent.click();
  await page.clock.fastForward(32);
  const interrupted = await drawing();
  expect(interrupted.equals(inspected)).toBe(false);
  await page.clock.fastForward(500);
  expect((await drawing()).equals(interrupted)).toBe(true);
});

test("explains missing WebGL 2", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText("WebGL 2");
});

function slowFacades(walls = 20, layers = 5, windows = 60) {
  const lines = ["#900=IFCRECTANGLEPROFILEDEF(.AREA.,$,#501,1.,3.);"];
  let id = 1000;
  for (let w = 0; w < walls; w++) {
    const last = w === walls - 1;
    const [wall, point, axis, place, body, shape] = [id++, id++, id++, id++, id++, id++];
    const solids: string[] = [];
    for (let layer = 0; layer < layers; layer++) {
      const [centre, at, profile, solid] = [id++, id++, id++, id++];
      lines.push(
        `#${centre}=IFCCARTESIANPOINT((0.,${(layer * 0.1).toFixed(1)}));`,
        `#${at}=IFCAXIS2PLACEMENT2D(#${centre},$);`,
        `#${profile}=IFCRECTANGLEPROFILEDEF(.AREA.,$,#${at},${windows * 2}.,0.1);`,
        `#${solid}=IFCEXTRUDEDAREASOLID(#${profile},#2,#4,3.);`,
      );
      solids.push(`#${solid}`);
    }
    lines.push(
      `#${point}=IFCCARTESIANPOINT((0.,${10 + w * 3}.,0.));`,
      `#${axis}=IFCAXIS2PLACEMENT3D(#${point},$,$);`,
      `#${place}=IFCLOCALPLACEMENT(#33,#${axis});`,
      `#${body}=IFCSHAPEREPRESENTATION(#5,'Body','SweptSolid',(${solids.join(",")}));`,
      `#${shape}=IFCPRODUCTDEFINITIONSHAPE($,$,(#${body}));`,
      `#${wall}=IFCWALL('${String(wall).padStart(22, "0")}',$,'${last ? "Last facade" : `Facade ${w + 1}`}',$,$,#${place},#${shape},$,$);`,
    );
    for (let n = 0; n < (last ? windows : windows - 1); n++) {
      const [corner, frame, solid, item, opening, hole, cut] = [
        id++,
        id++,
        id++,
        id++,
        id++,
        id++,
        id++,
      ];
      lines.push(
        `#${corner}=IFCCARTESIANPOINT((${1 - windows + n * 2}.,0.2,1.));`,
        `#${frame}=IFCAXIS2PLACEMENT3D(#${corner},$,$);`,
        `#${solid}=IFCEXTRUDEDAREASOLID(#900,#${frame},#4,1.);`,
        `#${item}=IFCSHAPEREPRESENTATION(#5,'Body','SweptSolid',(#${solid}));`,
        `#${opening}=IFCPRODUCTDEFINITIONSHAPE($,$,(#${item}));`,
        `#${hole}=IFCOPENINGELEMENT('${String(hole).padStart(22, "0")}',$,$,$,$,#${place},#${opening},$,.OPENING.);`,
        `#${cut}=IFCRELVOIDSELEMENT('${String(cut).padStart(22, "0")}',$,$,$,#${wall},#${hole});`,
      );
    }
  }
  const office = readFileSync("fixtures/controlled/office.ifc", "utf8");
  return Buffer.from(
    office.replace(/ENDSEC;\s*END-ISO/, () => `${lines.join("\n")}\nENDSEC;\nEND-ISO`),
  );
}

async function highlightedPixels(page: Page) {
  const { x, y, width, height } = (await page.locator("canvas").boundingBox())!;
  const clip = { x: x + 100, y: y + 150, width: width - 200, height: height - 350 };
  const png = (await page.screenshot({ clip })).toString("base64");
  return page.evaluate(async (encoded) => {
    const bytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const context = new OffscreenCanvas(image.width, image.height).getContext("2d")!;
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, image.width, image.height);
    let count = 0;
    for (let i = 0; i < data.length; i += 4)
      if (data[i]! < 120 && data[i + 1]! > 150 && data[i + 2]! > 180) count++;
    return count;
  }, png);
}

test("a building appears before its slow walls, which then join the same view", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.getByRole("button", { name: /living room/i })).toBeVisible();
  await page.evaluate(() => {
    const seen: Record<string, number> = {};
    Object.assign(window, { seen });
    new MutationObserver(() => {
      const pending = !!document.querySelector(".drawing-status");
      if (pending) seen.pending ??= performance.now();
      else if (seen.pending) seen.complete ??= performance.now();
      if (document.querySelector('[aria-label="Preview image"]')) seen.image ??= performance.now();
      if (document.body.textContent?.includes("No drawable geometry")) seen.undrawable = 1;
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  await page.locator("header input[type=file]").setInputFiles({
    name: "facades.ifc",
    mimeType: "application/octet-stream",
    buffer: slowFacades(),
  });
  const status = page.getByRole("status").filter({ hasText: /^Drawing \d+ more elements…$/ });
  await expect(status).toBeVisible();
  const canvas = await page.locator("canvas").elementHandle();
  const selection = page.getByRole("region", { name: "Selection" });

  const search = page.getByRole("searchbox", { name: "Search model" });
  await search.fill("Last facade");
  await search.press("Enter");
  await page.locator(".matches [data-match=true]").click();
  await expect(selection).toContainText("Last facade");
  await expect(selection).not.toContainText("120 m");
  expect(await highlightedPixels(page)).toBe(0);
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(status).toBeVisible();
  await page.getByRole("button", { name: "Capture view" }).click();

  await expect(status).toBeHidden({ timeout: 20000 });
  await expect(page.getByRole("button", { name: "Preview image" })).toBeVisible();
  const seen = await page.evaluate(
    () => (window as unknown as { seen: Partial<Record<string, number>> }).seen,
  );
  expect(seen.undrawable).toBeUndefined();
  expect(seen.image).toBeGreaterThanOrEqual(seen.complete ?? Infinity);
  expect(await canvas.evaluate((element) => element.isConnected)).toBe(true);
  for (const extent of ["120 m", "3 m", "0.5 m"]) await expect(selection).toContainText(extent);
  await expect.poll(() => highlightedPixels(page)).toBeGreaterThan(200);
  expect(errors).toEqual([]);
});

const office = "fixtures/office/ARK_NordicLCA_Office_Concrete_BuildingPermit_Archicad.ifc";
if (process.env.STRATA_OFFICE === "1")
  test("the real office appears before its window walls are cut", async ({ page }) => {
    test.setTimeout(45000);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/");
    await expect(page.getByRole("button", { name: /living room/i })).toBeVisible();
    await page.locator("header input[type=file]").setInputFiles(office);
    const status = page.getByRole("status").filter({ hasText: /^Drawing \d+ more elements…$/ });
    await expect(status).toBeVisible({ timeout: 25000 });
    await expect(page.getByRole("button", { name: "Find", exact: true })).toBeVisible();
    await expect(status).toBeHidden({ timeout: 25000 });
    await expect(page.locator("canvas")).toBeVisible();
    expect(errors).toEqual([]);
  });

test("an unsupported schema and a damaged file get different recovery messages", async ({
  page,
}) => {
  await page.goto("/");
  const input = page.locator("header input[type=file]");
  const source = readFileSync(house, "utf8");
  const alert = page.getByRole("alert");
  await input.setInputFiles({
    name: "older.ifc",
    mimeType: "application/octet-stream",
    buffer: Buffer.from(source.replace("FILE_SCHEMA(('IFC4'))", "FILE_SCHEMA(('IFC2X3'))")),
  });
  await expect(alert).toContainText("Unsupported schema. Export the model as IFC4.");
  await input.setInputFiles({
    name: "truncated.ifc",
    mimeType: "application/octet-stream",
    buffer: Buffer.from(source.slice(0, source.length / 2)),
  });
  await expect(alert).toContainText("Cannot open this model. Choose a complete IFC4 export.");
  await alert.getByRole("button", { name: "Open sample" }).click();
  await expect(page.getByRole("group", { name: "Building view" })).toBeVisible();
});
