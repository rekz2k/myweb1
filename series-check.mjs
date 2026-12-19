import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 940 } });
  p.setDefaultTimeout(7500);
  p.on("pageerror", (e) => console.log(e.message));
  await p.route("https://vidora.ac/**", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: `<button onclick="const [,type,id,s,e]=location.pathname.split('/');parent.postMessage({type:'PLAYER_EVENT',data:{currentTime:2400,duration:2400,tmdbId:+id,mediaType:type,season:+s,episode:+e,event:'ended'}},'*')">Finish</button>`,
    }),
  );
  const url = "http://127.0.0.1:3491/watch/tv/1396/";
  await p.goto(url + "1/1");
  const season = p.getByLabel("Season", { exact: true });
  await season.waitFor();
  assert.equal(await season.locator("option").count(), 5);
  assert.equal(await p.locator(".episodeTile").count(), 7);
  await season.selectOption("5");
  assert.equal(await p.locator(".episodeTile").count(), 16);
  await p.locator(".episodeTile").last().click();
  await p.waitForURL(url + "5/16");
  const button = (name) => p.getByRole("button", { name, exact: true });
  assert(await button("Next episode").isDisabled());
  await button("Previous episode").click();
  await p.waitForURL(url + "5/15");
  await button("Next episode").click();
  await p.waitForURL(url + "5/16");
  await p.goto(url + "1/7");
  const finish = () => p.frameLocator("iframe").getByText("Finish").click();
  const toggle = p.getByRole("checkbox", { name: "Autoplay next" });
  await toggle.uncheck();
  await finish();
  await p.waitForFunction(() => localStorage.getItem("vela.history.v1"));
  assert.equal(p.url(), url + "1/7");
  await toggle.check();
  await finish();
  await p.waitForURL(url + "2/1");
  assert(
    (await p.locator("iframe").getAttribute("src")).includes(
      "/1396/2/1?autoplay=true",
    ),
  );
  await p.reload();
  await p.locator(".episodeTile[aria-current]").waitFor();
  await p.setViewportSize({ width: 390, height: 844 });
  assert(await p.evaluate(() => document.body.scrollWidth <= 390));
  console.log(
    "5 seasons, season switch, navigation, finale, autoplay on/off, cross-season, reload, mobile passed",
  );
} finally {
  await b.close();
}
