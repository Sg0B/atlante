import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 900 },
  });
  const cdp = await page.context().newCDPSession(page);
  const issues = [];
  page.on("pageerror", (e) => issues.push(e.message));
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
  await page.goto(process.env.LIVE_URL ?? "http://localhost:4173/live");
  await page.locator(".tile").first().waitFor();
  const history = await page.evaluate(() => window.history.length);
  for (let i = 1; i <= 120; i++) {
    await page.clock.fastForward(48000);
    await page.locator(".spot").waitFor({ state: "attached", timeout: 3000 });
    await page.clock.fastForward(12000);
    await page
      .locator(".tile,.mark")
      .first()
      .waitFor({ state: "attached", timeout: 3000 });
    if (i % 20 === 0) {
      await page.waitForTimeout(1400);
      await cdp.send("HeapProfiler.collectGarbage");
      const counts = await cdp.send("Memory.getDOMCounters");
      const heap = await cdp.send("Runtime.getHeapUsage");
      console.log({
        cycles: i,
        ...counts,
        usedMiB: (heap.usedSize / 1048576).toFixed(2),
      });
      assert.equal(await page.locator(".scene").count(), 1);
      assert.equal(await page.evaluate(() => window.history.length), history);
    }
  }
  assert.deepEqual(issues, []);
} finally {
  await browser.close();
}
