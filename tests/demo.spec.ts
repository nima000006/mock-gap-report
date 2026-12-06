import { test, expect } from "@playwright/test";
const runLabel = "Run scenarios";

test("reports the omitted mock and clears the gap after restoring it", async ({ page }) => {
  await page.goto("/");
  const run = page.getByRole("button", { name: runLabel });
  const result = page.locator("#status");
  await run.click();
  await expect(result).toHaveText("3 scenarios · 3 mocked · 1 missing");
  await expect(page.locator("#markdown")).toContainText("| GET | /api/student-filters | Missing mock |");
  await expect(page.locator("#markdown")).toContainText("| POST | /api/requests | Mocked |");
  await expect(page.locator("#markdown")).not.toContainText("DEMO_VALUE");
  await expect(page.locator("#markdown")).not.toContainText("Synthetic request");
  await page.getByLabel("Omit the student filters mock").uncheck();
  await run.click();
  await expect(result).toHaveText("3 scenarios · 4 mocked · 0 missing");
  await expect(page.locator("#markdown")).not.toContainText("Missing mock");
});

test("CI policy requires all four requests to be mocked @gate", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Omit the student filters mock").setChecked(process.env.GAP_GATE === "1");
  await page.getByRole("button", { name: runLabel }).click();
  await expect(page.locator("#status")).toHaveText("3 scenarios · 4 mocked · 0 missing", { timeout: 2500 });
});
