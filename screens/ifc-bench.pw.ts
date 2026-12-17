import { expect, test } from "@playwright/test";

// Exact class counts from the pinned STEP records, independent of Strata's reader.
const examples = [
  ["west_riverside_hospital/arc_ifc4", "IfcDoor", 440],
  ["west_riverside_hospital/mech_ifc4", "IfcDuctSegment", 4816],
  ["west_riverside_hospital/plumb_ifc4", "IfcPipeSegment", 4308],
  ["west_riverside_hospital/sprinkle_ifc4", "IfcPipeSegment", 6228],
  ["west_riverside_hospital/str_ifc4", "IfcBeam", 1970],
  ["digital_hub/heating", "IfcPipeSegment", 914],
  ["digital_hub/plumbing", "IfcPipeSegment", 504],
  ["digital_hub/ventilation", "IfcDuctSegment", 595],
  ["fantasy_hotel_1/arc", "IfcBeam", 117],
  ["fantasy_office_building_2/arc", "IfcWall", 105],
  ["fantasy_residential_building_1/arc", "IfcDoor", 101],
] as const;

if (process.env.STRATA_IFC_BENCH === "1") {
  for (const [file, type, count] of examples) {
    test(`IFC-Bench: ${file}`, async ({ page }) => {
      test.setTimeout(90000);
      await page.goto("/");
      await expect(page.locator("canvas")).toBeVisible();
      await page.getByLabel("Switch model").selectOption(`${file}.ifc`);
      await expect(page.locator(".filters summary").or(page.getByRole("alert"))).toBeVisible({
        timeout: 60000,
      });
      await expect(page.getByRole("alert")).toHaveCount(0);
      await page.locator(".filters summary").click();
      await page.locator('select[name="ifcClass"]').selectOption(type, { timeout: 5000 });
      await page.getByRole("button", { name: "Apply filters" }).click();
      await expect(page.locator(".result-head h2")).toHaveText(
        new RegExp(`^${count.toLocaleString("en")} `),
      );
      await page.locator(".tree-item[data-match=true]").first().click();
      const inspector = page.getByRole("region", { name: "Selection" });
      await expect(inspector.locator(".selection-record dd").first()).toHaveText(type);
      await expect(inspector.getByRole("img")).toBeVisible();
    });
  }
}
