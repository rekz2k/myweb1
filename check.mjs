import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
const dir = mkdtempSync(tmpdir() + "/vela-");
console.log("Test files", dir);
execFileSync(process.env.FFMPEG || "ffmpeg", [
  "-loglevel",
  "error",
  "-i",
  "public/0.mp4",
  "-c",
  "copy",
  "-hls_time",
  "4",
  "-hls_list_size",
  "0",
  dir + "/test.m3u8",
]);
const password = randomUUID(),
  url = "http://127.0.0.1:3973";
const server = spawn(process.execPath, ["server.mjs"], {
  env: {
    ...process.env,
    VELA_TEST: "1",
    PORT: "3973",
    ADMIN_PASSWORD: password,
    DATA: dir,
  },
  stdio: "inherit",
});
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const p = await browser.newPage({ hasTouch: true });
  p.on("pageerror", (e) => console.log(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 200));
  });
  p.setDefaultTimeout(5000);
  await p.goto(url);
  let post = (path, b) =>
    p.request.post(url + "/" + path, { headers: { "x-app": "vela" }, data: b });
  assert(!(await post("media", {})).ok());
  assert((await post("login", { name: "admin", password })).ok());
  const go = async (path) => {
    await p.goto(url + path);
    await p.waitForFunction(
      () => document.querySelector("video")?.currentTime > 0.3,
    );
  };
  const base = {
    title: "Fixture",
    year: 2026,
    tmdb: 123,
    season: 0,
    episode: 0,
    url: "/0.mp4",
    image: "/0.jpg",
    format: "MP4",
    status: "active",
  };
  assert(!(await post("media", base)).ok());
  base.permission = "Original test footage";
  const viewer = await browser.newPage();
  await viewer.goto(url);
  await viewer.locator(".homeTabs").getByText("For you",{exact:true}).click();
  await viewer.getByText("Recently added").waitFor();
  assert((await post("media", base)).ok());
  await viewer
    .locator('.row:has(h2:text-is("Recently added")) + .rail .card')
    .first()
    .filter({ hasText: "Fixture" })
    .waitFor({ timeout: 12000 });
  console.log("Live publication passed");
  await viewer.close();
  await go("/watch/movie/123");
  assert((await post("media", { ...base, episode: 1, season: 1 })).ok());
  await go("/watch/tv/123/1/1");
  await p.route("https://vidora.ac/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<p>Embed test</p>" }),
  );
  assert(
    !(await post("media", { ...base, format: "VIDORA", permission: "" })).ok(),
  );
  for (const [id, episode, path] of [
    [9, 0, "movie/123"],
    [10, 1, "tv/123/1/1"],
  ]) {
    assert(
      (
        await post("media", {
          ...base,
          id,
          episode,
          season: episode,
          format: "VIDORA",
          url: "",
        })
      ).ok(),
    );
    await p.goto(url + "/watch/" + path);
    await p.frameLocator("iframe").getByText("Embed test").waitFor();
    assert(
      (await p.locator("iframe").getAttribute("src")).startsWith(
        "https://vidora.ac/" + path + "?",
      ),
    );
  }
  console.log("Vidora route and permission checks passed (mocked frame)");
  const sub = {
    id: 1,
    raw: "1\n00:00:01,000 --> 00:00:05,000\nதமிழ்",
    lang: "ta",
    source: "test",
    release: "test",
  };
  assert((await post("sub", sub)).ok());
  assert((await p.request.get(url + "/cue/17")).ok());
  assert((await post("replace", { ...sub, id: 17, raw: sub.raw + " 2" })).ok());
  assert(
    (await post("edit", { ...sub, id: 17, status: "approved", delay: 0 })).ok(),
  );
  assert(
    (await (await p.request.get(url + "/cue/17")).text()).includes("தமிழ் 2"),
  );
  assert((await post("delete", { id: 17 })).ok());
  assert(
    (await post("media", { ...base, id: 9, url: "", status: "disabled" })).ok(),
  );
  console.log("source and subtitle APIs, routes");
  await go("/watch/local/1");
  console.log("MP4");
  for (const lang of ["si", "en"]) {
    await p.selectOption("[aria-label=Subtitles]", lang === "si" ? "1" : "2");
    await p.evaluate(() => (document.querySelector("video").currentTime = 3));
    await p.waitForFunction((l) => {
      let t = document.querySelector("track");
      return (
        t?.srclang === l &&
        t.track.mode === "showing" &&
        t.track.activeCues?.length
      );
    }, lang);
    console.log(
      await p.evaluate(
        () => document.querySelector("track").track.activeCues[0].text,
      ),
    );
    await p.locator("video").screenshot({ path: dir + "/" + lang + ".png" });
  }
  await p.click("[aria-label=Fullscreen]");
  await p.waitForFunction(() => document.fullscreenElement);
  await p.evaluate(() => document.exitFullscreen());
  console.log("fullscreen");
  await p.evaluate(() => document.querySelector("video").pause());
  await p.waitForTimeout(300);
  await go("/watch/local/1");
  assert(
    await p.evaluate(() => document.querySelector("video").currentTime >= 3),
  );
  console.log("resume");
  await p.setViewportSize({ width: 390, height: 844 });
  await go("/watch/local/7");
  await p.tap('[aria-label="Play or pause"]');
  await p.waitForFunction(() => document.querySelector("video").paused);
  await p.getByText("Next episode", { exact: true }).click();
  await p.waitForURL("**/watch/local/8");
  await p.getByText("Previous episode", { exact: true }).click();
  await p.waitForURL("**/watch/local/7");
  console.log("mobile width and TV");
  await p.goto(url + "/watch/movie/123");
  await p.getByText("Sorry, this title is currently unavailable.").waitFor();
  console.log("unavailable");

  await p.goto(url);
  await p.waitForFunction(() => typeof play === "function" && d);
  await p.evaluate(() =>
    play(0, null, {
      title: "Local HLS",
      url: "/test.m3u8",
      format: "HLS",
      status: "active",
    }),
  );
  await p.waitForFunction(
    () => document.querySelector("video")?.currentTime > 0.3,
  );
  console.log("HLS");
} finally {
  await browser?.close();
  server.kill();
}
