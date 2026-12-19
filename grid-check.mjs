import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(9000);
  p.on("pageerror", (e) => console.log("error", e.message));
  await p.route("https://**/*", (r) => r.abort());
  await p.goto("http://127.0.0.1:3493/");
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const count = () => p.locator(".libhead span").textContent();
  await click("Movies");
  console.log("Movies", await count());
  assert(Number((await count()).match(/of ([0-9,]+)/)[1].replaceAll(",", "")) > 2000);
  await p.locator("#more").scrollIntoViewIfNeeded();
  await p.waitForFunction(
    () => document.querySelectorAll(".wall .card").length > 48,
  );
  console.log("Infinite scroll", await p.locator(".wall .card").count());
  for (let t of [
    "Hollywood",
    "Bollywood",
    "Tamil",
    "Malayalam",
    "Korean",
    "Sinhala",
  ]) {
    await p
      .locator(".collections")
      .getByRole("button", { name: t, exact: true })
      .click();
    console.log(t, await count());
    assert((await p.locator(".wall .card").count()) > 0);
  }
  await click("Reset");
  for (const [field, value] of [
    ["All genres", "Action"],
    ["All years", "2021"],
    ["All languages", "English"],
    ["IMDb rating", "8"],
    ["Popularity", "Highest rated"],
  ])
    await p.getByLabel(field, { exact: true }).selectOption(value);
  console.log("combined", await count());
  await p.locator(".wall .card").filter({ hasText: "Dune" }).first().click();
  assert(
    (await p.locator("iframe").getAttribute("src")).startsWith(
      "https://vidora.ac/movie/438631?",
    ),
  );
  await click("‹　Browse");
  await click("TV Series");
  console.log("TV", await count());
  await p.setViewportSize({ width: 390, height: 844 });
  console.log("width", await p.evaluate(() => document.body.scrollWidth));
  assert(await p.evaluate(() => document.body.scrollWidth <= 390));
  await click("Movies");
  await p.locator("#search").fill("Inception");
  await p.locator("#outside button").first().waitFor();
  console.log("remote", await p.locator("#outside button").count());
} finally {
  await b.close();
}
