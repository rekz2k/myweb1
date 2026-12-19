import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(6000);
  p.on("pageerror", (e) => console.log(e.message));
  await p.route("https://**/*", (r) =>
    r.request().url().startsWith("https://vidora.ac/")
      ? r.fulfill({
          contentType: "text/html",
          body: `<script>parent.postMessage({type:'PLAYER_EVENT',data:{currentTime:7,duration:1900,tmdbId:438631,mediaType:'movie',event:'timeupdate'}},'*')</script>`,
        })
      : r.abort(),
  );
  await p.goto("http://127.0.0.1:3493/");
  await p.locator(".homeTabs").waitFor();
  const tab = (name) =>
    p.locator(".homeTabs").getByText(name, { exact: true }).click();
  assert.equal(await p.locator(".globalRank .rankCard").count(), 10);
  await tab("Netflix Top 10");
  for (const category of [
    "TV (English)",
    "Films (Non-English)",
    "TV (Non-English)",
    "Films (English)",
  ]) {
    await p.getByLabel("Netflix category").selectOption({ label: category });
    assert.equal(await p.locator(".netflixRank .rankCard").count(), 10);
  }
  await tab("Services");
  await p.locator("#serviceHome .card").first().waitFor();
  await p.goto("http://127.0.0.1:3493/watch/movie/438631");
  await p.waitForFunction(() => localStorage.getItem("vela.history.v1"));
  await p.getByRole("button", { name: /Browse/ }).click();
  await tab("History");
  assert(
    await p
      .locator(".rail")
      .last()
      .locator(".card")
      .filter({ hasText: "Dune" })
      .count(),
  );
  await p.reload();
  await tab("Recommendations");
  await p.getByText(/Based on your recent viewing, including Dune/).waitFor();
  await p.setViewportSize({ width: 390, height: 844 });
  for (const name of [
    "For you",
    "Top 10",
    "History",
    "Discover",
    "Anime",
    "Best TV shows",
    "My List",
  ]) {
    await tab(name);
    assert(await p.evaluate(() => document.body.scrollWidth <= 390));
  }
  console.log("Charts, guest history, recommendations and mobile tabs passed");
} finally {
  await b.close();
}
