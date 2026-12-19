import http from "node:http";
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { randomUUID as uid, scryptSync, timingSafeEqual } from "node:crypto";
import { spawn } from "node:child_process";
import { convert } from "./subs.mjs";
const env = process.env,
  dir = env.DATA || "data";
fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
const db = new DatabaseSync(dir + "/app.db"),
  q = (s) => db.prepare(s),
  all = (s, ...a) => q(s).all(...a),
  one = (s, ...a) => q(s).get(...a),
  run = (s, ...a) => q(s).run(...a);
db.exec(`pragma journal_mode=WAL;
create table if not exists users(name primary key,salt,hash,admin,blocked default 0);
create table if not exists sessions(token primary key,name,expires);
create table if not exists media(id integer primary key,info);
create table if not exists progress(name,id,time default 0,saved default 0,primary key(name,id));
create table if not exists subs(id integer primary key,mid,lang,source,release,raw,delay,status);
create table if not exists jobs(id integer primary key,task,status,created default current_timestamp);
create table if not exists audio(mid,path,lang,label,delay);
`);
function register(name, password, admin = 0) {
  if (
    !/^[a-zA-Z0-9_-]{3,32}$/.test(name) ||
    password.length < 10 ||
    password.length > 200
  )
    throw Error("Use 3–32 name characters and 10–200 password characters");
  let salt = uid();
  run(
    "insert into users(name,salt,hash,admin) values(?,?,?,?)",
    name,
    salt,
    scryptSync(password, salt, 64),
    admin,
  );
}
if (!one("select * from users where admin=1")) {
  let pass = env.ADMIN_PASSWORD || uid();
  register("admin", pass, 1);
  if (!env.ADMIN_PASSWORD) console.log("First login admin", pass);
}
const list = () =>
  all("select * from media").map((r) => ({ ...JSON.parse(r.info), id: r.id }));
if (env.VELA_TEST === "1" && !list().length)
  "Ember Lake|Blue Hour|Afterlight|Golden Ridge|Nightfall|Crimson Tidepool|Wild Mist|Wild Mist"
    .split("|")
    .forEach((title, i) => {
      run(
        "insert into media values(?,?)",
        i + 1,
        JSON.stringify({
          title,
          year: 2026,
          genre: i % 2 ? "Ambient" : "Nature",
          season: i >= 6 ? 1 : 0,
          episode: i >= 6 ? i - 5 : 0,
          runtime: 18,
          release: "Studio",
          quality: "540p",
          image: "/" + i + ".jpg",
          url: "/" + i + ".mp4",
          description:
            "An eighteen-second meditation on light and stillness. Watch the layers of a distant landscape unfold.",
        }),
      );
      for (let lang of ["si", "en"])
        run(
          "insert into subs values(null,?,?, 'Studio','Studio',?,0,'approved')",
          i + 1,
          lang,
          "00:00:01,000 --> 00:00:08,000\n" +
            (lang === "si" ? "කඳු අතර නිහඬ බව" : "Silence between the hills") +
            "\n\n00:00:09,000 --> 00:00:17,000\n" +
            (lang === "si" ? "ආලෝකය මැකී යයි" : "The light fades"),
        );
    });

for (const col of ["duration", "watched"])
  if (!one("select * from pragma_table_info('progress') where name=?", col))
    db.exec("alter table progress add " + col + " real");
db.exec(fs.readFileSync("schema.sql", "utf8"));
function persist(b) {
  const {
    id,
    title,
    year,
    tmdb,
    episode,
    season,
    url,
    format,
    status,
    permission,
  } = b;
  db.exec("begin immediate");
  try {
    const mid = run(
      "insert or replace into media values(?,?)",
      id || null,
      JSON.stringify(b),
    ).lastInsertRowid;
    if (tmdb)
      run(
        "insert or replace into movies values(?,?,?,?)",
        episode ? "tv" : "movie",
        tmdb,
        title,
        year || null,
      );
    run(
      "insert or replace into video_sources values(?,?,?,?,?,?)",
      mid,
      tmdb || null,
      url || "",
      format || "",
      status,
      permission || "",
    );
    run("delete from tv_episodes where mid=?", mid);
    if (episode)
      run(
        "insert into tv_episodes values(?,?,?,?,?)",
        mid,
        tmdb || null,
        season,
        episode,
        url || "",
      );
    db.exec("commit");
  } catch (e) {
    db.exec("rollback");
    throw e;
  }
}
for (const m of list())
  if (!one("select id from video_sources where id=?", m.id)) {
    const demo = /^\/[0-7]\.mp4$/.test(m.url);
    persist({
      ...m,
      status: demo ? "active" : "review",
      format: demo ? "MP4" : "",
      permission: demo ? "Vela original" : "",
      url: demo ? m.url : "",
    });
  }
import { filmFacts } from "./facts.mjs";
import { charts } from "./charts.mjs";
import { providerAPI } from "./providers.mjs";
const chartsData = charts(dir);
const stats = filmFacts(dir);
const providerData = providerAPI(env.TMDB_TOKEN, env.TMDB_REGION || "US");
import { gzip } from "node:zlib";
let publish,
  version = Date.now();
const searches = new Map();
import { discoverTitles, fetchMeta, normalize } from "./discovery.mjs";
if (env.VELA_TEST !== "1") {
  for (const m of list())
    if (
      m.id <= 8 &&
      m.permission === "Vela original" &&
      m.url === "/" + (m.id - 1) + ".mp4" &&
      m.release === "Studio" &&
      !m.tmdb
    ) {
      persist({ ...m, status: "review" });
    }
  function publishImported(m) {
    if (m.id) return persist(m);
    if (env.CATALOG_PLAYER === "off") return persist(m);
    const path = m.episode
      ? "tv/" + m.tmdb + "/" + m.season + "/" + m.episode
      : "movie/" + m.tmdb;
    persist({
      ...m,
      status: "active",
      format: "VIDORA",
      url: "https://vidora.ac/" + path,
      permission: "Site owner confirmed Vidora embedding authorization",
      providerAssigned: true,
    });
  }
  publish = publishImported;
  if (env.CATALOG_PLAYER !== "off")
    for (const m of list()) {
      if (
        m.catalog === "Cinemeta" &&
        !m.providerAssigned &&
        m.status === "disabled" &&
        !m.format &&
        !m.url &&
        !m.permission &&
        m.tmdb
      )
        publishImported(m);
    }
  const update = () =>
    discoverTitles(list, publishImported, stats.remember)
      .then(() => {
        stats.flush();
        return stats.gross(list());
      })
      .catch((e) =>
        console.error("Catalog refresh failed", e.message, e.cause?.message),
      );
  if (env.CATALOG_ONLY) {
    await update();
    process.exit(0);
  }
  if (env.DISCOVERY !== "off") {
    const updateCharts = () =>
      chartsData
        .update()
        .then(() => version++)
        .catch((e) => console.warn(e.message));
    updateCharts();
    setInterval(updateCharts, 21600000);
    update();
    setInterval(update, 21600000);
  }
}
function job(task, status = "running") {
  return run("insert into jobs(task,status) values(?,?)", task, status)
    .lastInsertRowid;
}
function finish(id, status) {
  run("update jobs set status=? where id=?", status, id);
}
async function discover() {
  if (env.AUTHORIZED_FEED) {
    const task = job("Licensed subtitle feed");
    try {
      const url = new URL(env.AUTHORIZED_FEED);
      if (url.protocol !== "https:") throw Error();
      const r = await fetch(url, {
        redirect: "error",
        signal: AbortSignal.timeout(15000),
      });
      if (!r.ok || !r.body) throw Error();
      let chunks = [],
        size = 0;
      for await (const c of r.body) {
        if ((size += c.length) > 8000000) throw Error();
        chunks.push(c);
      }
      const rows = JSON.parse(Buffer.concat(chunks));
      if (!Array.isArray(rows) || rows.length > 100) throw Error();
      for (const [i, row] of rows.entries()) {
        if (
          row.lang !== "si" ||
          !row.source ||
          !row.release ||
          !row.title ||
          !row.year ||
          !row.runtime
        )
          continue;
        convert(row.raw);
        fs.writeFileSync(dir + "/feed-" + i + ".json", JSON.stringify(row));
      }
      finish(task, "Fetched " + rows.length);
    } catch {
      finish(task, "Feed failed. Retry on next scheduled scan");
    }
  }
  let id = job("Sinhala inbox"),
    n = 0;
  try {
    for (let f of fs
      .readdirSync(dir)
      .filter((x) => x.endsWith(".json"))
      .slice(0, 100)) {
      let s = JSON.parse(fs.readFileSync(dir + "/" + f)),
        matches = list().filter(
          (m) =>
            s.lang === "si" &&
            s.title === m.title &&
            s.year === m.year &&
            s.release === m.release &&
            Math.abs(s.runtime - m.runtime) < 2 &&
            ["season", "episode", "imdb", "tmdb"].every(
              (k) => (m[k] || 0) === (s[k] || 0),
            ),
        );
      if (
        matches.length === 1 &&
        !one(
          "select id from subs where mid=? and lang='si' and (status!='rejected' or raw=?)",
          matches[0].id,
          s.raw,
        )
      ) {
        convert(s.raw);
        run(
          "insert into subs values(null,?,'si',?,?,?,0,'pending')",
          matches[0].id,
          s.source,
          s.release,
          s.raw,
        );
        n++;
      }
    }
    finish(id, n + " pending");
  } catch (e) {
    finish(id, e.message);
  }
}
setInterval(discover, Math.max(1, Number(env.MINUTES) || 60) * 60000);
function pack(m) {
  const tracks = all("select * from audio where mid=?", m.id),
    folder = uid(),
    id = job("HLS " + m.title);
  if (!/^\/[\w-]+\.mp4$/.test(m.url)) throw Error("Use local MP4");
  fs.mkdirSync(dir + "/" + folder);
  let args = ["-i", (fs.existsSync("public" + m.url) ? "public" : dir) + m.url];
  for (let t of tracks)
    args.push("-itsoffset", String(t.delay / 1000), "-i", dir + t.path);
  args.push("-map", "0:v:0", "-map", "0:a:0");
  tracks.forEach((t, i) => args.push("-map", i + 1 + ":a:0"));
  let proc = spawn(
    env.FFMPEG || "ffmpeg",
    [
      ...args,
      "-c:v",
      "libx264",
      "-force_key_frames",
      "expr:gte(t,n_forced*6)",
      "-c:a",
      "aac",
      "-af",
      "aresample=async=1:first_pts=0",
      "-f",
      "hls",
      "-hls_time",
      "6",
      "-hls_playlist_type",
      "vod",
      "-master_pl_name",
      "master.m3u8",
      "-var_stream_map",
      [
        "v:0,agroup:sound",
        "a:0,agroup:sound,default:yes,language:" + (m.original || "und"),
        ...tracks.map(
          (t, i) => "a:" + (i + 1) + ",agroup:sound,language:" + t.lang,
        ),
      ].join(" "),
      dir + "/" + folder + "/%v.m3u8",
    ],
    { stdio: "ignore" },
  );
  proc.on("error", (e) => finish(id, e.message));
  proc.on("close", (code) => {
    if (code === 0) {
      run(
        "update media set info=json_set(info,'$.hls',?) where id=?",
        "/" + folder + "/master.m3u8",
        m.id,
      );
      finish(id, "ready");
    } else finish(id, "FFmpeg failed " + code);
  });
}
import { episodeAPI } from "./episodes.mjs";
const guide = episodeAPI(db);
const limits = new Map();
setInterval(() => limits.clear(), 60000);
http
  .createServer(async (req, res) => {
    try {
      let path = req.url.split("?")[0],
        token = req.headers.cookie?.match(/(?:^|; )sid=([\w-]+)/)?.[1] || "",
        u = one(
          "select users.* from users join sessions using(name) where token=? and expires>? and blocked=0",
          token,
          Date.now(),
        ),
        admin = u?.admin;
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "no-store");
      const revision =
        version +
        "-" +
        one("select total_changes() n").n +
        "-" +
        (u?.name || "");
      function json(x = {}) {
        res.setHeader("Content-Type", "application/json");
        const body = JSON.stringify(x);
        if (
          body.length > 20000 &&
          req.headers["accept-encoding"]?.includes("gzip")
        ) {
          res.setHeader("content-encoding", "gzip");
          gzip(body, { level: 1 }, (err, data) =>
            err ? res.destroy() : res.end(data),
          );
        } else res.end(body);
      }
      if (path === "/revision") return json({ revision });
      if (path === "/cinema") {
        if (!env.TMDB_TOKEN) return json({ unavailable: true });
        try {
          return json(await providerData.cinema(Object.fromEntries(new URL(req.url,"http://localhost").searchParams)));
        } catch { return json({ unavailable: true }); }
      }
      if (path === "/service-options" || path === "/service-page") {
        const query = Object.fromEntries(new URL(req.url, "http://localhost").searchParams);
        if (!env.TMDB_TOKEN) return json({ unavailable: true });
        try {
          return json(path === "/service-options" ? await providerData.options(query.type) : await providerData.discover(query));
        } catch {
          res.statusCode = 503;
          return json({ unavailable: true });
        }
      }
      if (path === "/providers")
        return json({
          region: providerData.region,
          results: await providerData.listings(),
        });
      if (path === "/provider-titles") {
        const params = new URL(req.url, "http://localhost").searchParams;
        return json({
          region: providerData.region,
          results: await providerData.titles(params.get("provider")),
        });
      }
      if (path === "/netflix-charts") {
        const params = new URL(req.url, "http://localhost").searchParams;
        const country = params.get("country") || "Global";
        const media = params.get("media") === "Shows" ? "Shows" : "Movies";
        if (country === "Global") {
          const group = chartsData.weekly.groups[
            media === "Movies" ? "Films (English)" : "TV (English)"
          ] || [];
          return json({
            country,
            media,
            week: chartsData.weekly.week,
            entries: group,
            available: group.length > 0,
          });
        }
        return json(chartsData.country(country, media));
      }
      if (path === "/lookup" && publish) {
        const query = new URL(req.url, "http://localhost").searchParams
          .get("q")
          ?.trim();
        if (!query || query.length < 3 || query.length > 80) return json([]);
        if (searches.has(query)) return json(searches.get(query));
        const results = await Promise.all(
          ["movie", "series"].map(async (type) => {
            const { metas } = await fetchMeta(
              "catalog/" + type + "/top/search=" + encodeURIComponent(query),
            );
            return metas
              .filter((x) => /^tt\d+$/.test(x.imdb_id) && x.name)
              .slice(0, 12)
              .map((x) => ({
                imdb: x.imdb_id,
                type,
                title: x.name,
                year: parseInt(x.releaseInfo) || "",
                poster:
                  "https://images.metahub.space/poster/small/" +
                  x.imdb_id +
                  "/img",
              }));
          }),
        );
        if (searches.size >= 100) searches.delete(searches.keys().next().value);
        searches.set(query, results.flat());
        return json(results.flat());
      }
      if (/^\/episodes\/\d+$/.test(path)) {
        const m = one(
          "select info from media where id=?",
          Number(path.split("/")[2]),
        );
        return json(await guide(JSON.parse(m?.info || "null")));
      }
      if (path === "/state")
        return json({
          revision,
          cinemaEnabled: Boolean(env.TMDB_TOKEN),
          weekly: chartsData.weekly,
          netflixCountries: chartsData.countries,
          name: u?.name,
          admin,
          media: list()
            .filter((m) => admin || m.status !== "review")
            .map((m) => {
              Object.assign(m, stats.facts[m.imdb] || {}, chartsData.info(m));
              if (!admin) {
                delete m.permission;
                if (m.status !== "active") {
                  delete m.url;
                  delete m.hls;
                }
              }
              return m;
            }),
          progress: u ? all("select * from progress where name=?", u.name) : [],
          subs: all(
            "select id,mid,lang,source,release,delay,status from subs" +
              (admin ? "" : " where status='approved'"),
          ),
          users: admin ? all("select name,blocked from users") : [],
          jobs: admin
            ? all("select * from jobs order by id desc limit 25")
            : [],
          audio: all("select mid,label,lang from audio"),
          plays: one("select count(*) n from progress where time>0").n,
        });
      if (path.startsWith("/cue/")) {
        let s = one("select * from subs where id=?", +path.slice(5));
        if (!admin && s.status !== "approved") throw Error("Unavailable");
        res.setHeader("Content-Type", "text/vtt;charset=utf-8");
        return res.end(convert(s.raw, s.delay));
      }
      if (req.method === "POST") {
        if (req.headers["x-app"] !== "vela") throw Error("Invalid request");
        let key =
            req.socket.remoteAddress +
            (path === "/login" || path === "/join" ? "auth" : "api"),
          count = (limits.get(key) || 0) + 1;
        limits.set(key, count);
        if (count > (key.endsWith("auth") ? 12 : 150))
          throw Error("Wait one minute");
        if (path === "/upload" && admin) {
          let ext = req.headers.ext;
          if (
            !["mp4", "m4a", "mp3", "wav", "jpg"].includes(ext) ||
            !(+req.headers["content-length"] <= 4e9)
          )
            throw Error("Unsupported file or size");
          let url = "/" + uid() + "." + ext;
          const { pipeline } = await import("node:stream/promises");
          await pipeline(req, fs.createWriteStream(dir + url));
          return json({ url });
        }
        let chunks = [],
          size = 0;
        for await (let c of req) {
          if ((size += c.length) > 6e6) throw Error("Too large");
          chunks.push(c);
        }
        let b = JSON.parse(Buffer.concat(chunks)),
          { name, password, id } = b,
          m = Number.isSafeInteger(id)
            ? JSON.parse(
                one("select info from media where id=?", id)?.info || "null",
              )
            : null;
        if (path === "/progress" && u && Number.isSafeInteger(id) && id < 0) {
          const parent = Math.floor(-id / 1e9),
            season = Math.floor((-id % 1e9) / 1e5),
            episode = -id % 1e5;
          const source = JSON.parse(
            one("select info from media where id=?", parent)?.info || "null",
          );
          if (
            (await guide(source)).entries.some(
              (x) => x.season === season && x.episode === episode,
            )
          )
            m = source;
        }
        if (m) m.id = id;
        if (path === "/resolve" && publish) {
          if (!["movie", "series"].includes(b.type) || !/^tt\d+$/.test(b.imdb))
            throw Error("Invalid title");
          const { meta } = await fetchMeta("meta/" + b.type + "/" + b.imdb);
          const item = meta && normalize(meta, b.type);
          if (!item || item.imdb !== b.imdb)
            throw Error("No matching TMDB listing available");
          const match = (x) =>
            x.tmdb === item.tmdb && !!x.episode === !!item.episode;
          let existing = list().find(match);
          if (!existing) {
            publish(item);
            existing = list().find(match);
          }
          if (!existing || existing.status === "review")
            throw Error("Unavailable");
          return json({ id: existing.id });
        }
        if (["/login", "/join"].includes(path)) {
          if (path === "/join") register(name, password);
          let a = one("select * from users where name=?", name);
          if (
            !a ||
            a.blocked ||
            !timingSafeEqual(a.hash, scryptSync(password, a.salt, 64))
          )
            throw Error("Login failed");
          let sid = uid();
          run(
            "insert into sessions values(?,?,?)",
            sid,
            name,
            Date.now() + 604800000,
          );
          res.setHeader(
            "Set-Cookie",
            "sid=" +
              sid +
              "; HttpOnly; SameSite=Strict; Path=/" +
              (env.SECURE ? "; Secure" : ""),
          );
        } else if (!u) throw Error("Sign in first");
        else if (path === "/logout")
          run("delete from sessions where token=?", token);
        else if (path === "/progress" && m) {
          run(
            "insert or ignore into progress(name,id) values(?,?)",
            u.name,
            id,
          );
          if (Number.isFinite(b.time))
            run(
              "update progress set time=?,duration=?,watched=? where name=? and id=?",
              b.time,
              Number(b.duration) || 0,
              Date.now(),
              u.name,
              id,
            );
          else
            run(
              "update progress set saved=1-saved where name=? and id=?",
              u.name,
              id,
            );
        } else if (!admin) throw Error("Admin required");
        else if (path === "/media") {
          if (!b.title || !/^https:\/\/|^\/[\w-]+\.jpg$/.test(b.image))
            throw Error("Provide a title and image");
          if (
            ![b.season, b.episode, b.tmdb].every(
              (n) => Number.isSafeInteger(n) && n >= 0,
            ) ||
            !!b.episode !== !!b.season
          )
            throw Error("Check episode numbers");
          if (
            b.tmdb &&
            list().some(
              (x) =>
                x.id !== id &&
                x.tmdb === b.tmdb &&
                x.episode === b.episode &&
                x.season === b.season,
            )
          )
            throw Error("Already in catalog");
          b.format =
            b.format?.toUpperCase() ||
            { mp4: "MP4", m3u8: "HLS", mpd: "DASH" }[
              b.url.split("?")[0].split(".").pop()
            ] ||
            "";
          if (b.format === "VIDORA") {
            if (!b.tmdb || !b.permission?.trim())
              throw Error(
                "Enter a TMDB ID and documented permission to embed this title via Vidora",
              );
            b.url =
              "https://vidora.ac/" +
              (b.episode
                ? "tv/" + b.tmdb + "/" + b.season + "/" + b.episode
                : "movie/" + b.tmdb);
          }
          if (!["active", "review", "disabled"].includes(b.status))
            throw Error("Choose active, review or disabled");
          if (
            b.url &&
            (!(
              /^\/[\w-]+\.mp4$/.test(b.url) ||
              (/^https:\/\//.test(b.url) &&
                new URL(b.url).protocol === "https:")
            ) ||
              !["MP4", "HLS", "DASH", "VIDORA"].includes(b.format) ||
              !b.permission?.trim())
          )
            throw Error(
              "Provide an authorized video, format and permission record",
            );
          if (b.status === "active" && !b.url) throw Error("Missing source");
          delete b.hls;
          if (m?.hls && m.url === b.url) b.hls = m.hls;
          persist(b);
        } else if (path === "/sub" && m) {
          convert(b.raw);
          run(
            "insert into subs values(null,?,?,?,?,?,0,'pending')",
            id,
            b.lang,
            b.source,
            b.release,
            b.raw,
          );
        } else if (path === "/raw")
          return json({ raw: one("select raw from subs where id=?", id).raw });
        else if (path === "/replace") {
          convert(b.raw);
          run("update subs set raw=?,status='pending' where id=?", b.raw, id);
        } else if (path === "/edit") {
          let s = one("select * from subs where id=?", id);
          convert(s.raw, b.delay);
          run(
            "update subs set source=?,release=?,delay=?,status=?,lang=? where id=?",
            b.source,
            b.release,
            b.delay,
            b.status,
            b.lang,
            id,
          );
        } else if (path === "/delete") run("delete from subs where id=?", id);
        else if (path === "/catalog") syncCatalog();
        else if (path === "/discover") discover();
        else if (path === "/block")
          run(
            "update users set blocked=1-blocked where name=? and admin=0",
            name,
          );
        else if (
          path === "/audio" &&
          m &&
          /^\/[\w-]+\.(m4a|wav|mp3)$/.test(b.path) &&
          /^[a-z]{2,3}$/.test(b.lang)
        ) {
          run(
            "insert into audio values(?,?,?,?,?)",
            id,
            b.path,
            b.lang,
            b.label,
            b.delay,
          );
          pack(m);
        } else if (path === "/tmdb") {
          let r = await fetch(
            "https://api.themoviedb.org/3/" +
              (b.tv ? "tv" : "movie") +
              "/" +
              Number(id) +
              "?append_to_response=credits,external_ids",
            { headers: { Authorization: "Bearer " + env.TMDB_TOKEN } },
          );
          if (!r.ok) throw Error("Check TMDB token and ID");
          return json(await r.json());
        } else throw Error("Invalid operation");
        return json();
      }
      if (
        path === "/" ||
        /^\/watch\/(movie\/\d+|tv\/\d+(?:\/\d+\/\d+)?|local\/\d+)$/.test(path)
      )
        path = "/index.html";
      if (!/^\/(?:[\w-]+\/)?[\w.-]+$/.test(path)) throw Error("Invalid path");
      let file = (fs.existsSync("public" + path) ? "public" : dir) + path,
        type = {
          svg: "image/svg+xml",
          css: "text/css",
          html: "text/html;charset=utf-8",
          js: "application/javascript",
          jpg: "image/jpeg",
          mp4: "video/mp4",
          ts: "video/mp2t",
          m3u8: "application/vnd.apple.mpegurl",
        }[path.split(".").pop()];
      if (!type || !fs.existsSync(file)) {
        res.writeHead(404);
        return res.end();
      }
      let length = fs.statSync(file).size,
        start = 0,
        end = length - 1,
        r = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
      if (r) {
        start = +r[1];
        end = Math.min(end, +r[2] || end);
        if (start > end) {
          res.writeHead(416);
          return res.end();
        }
        res.setHeader("Content-Range", `bytes ${start}-${end}/${length}`);
      }
      res.writeHead(r ? 206 : 200, {
        "Content-Type": type,
        "Accept-Ranges": "bytes",
        "Content-Length": end - start + 1,
      });
      fs.createReadStream(file, { start, end }).pipe(res);
    } catch (e) {
      res.writeHead(400);
      res.end(e.message);
    }
  })
  .listen(+env.PORT || 3489, env.HOST || "127.0.0.1");

import { latest } from "./catalog.mjs";
let syncing = false;
async function syncCatalog() {
  if (syncing) return;
  syncing = true;
  const task = job("TMDB import");
  try {
    const count = await latest(env.TMDB_TOKEN, (m) => {
      if (
        list().some(
          (x) =>
            Number(x.tmdb) === m.tmdb &&
            Number(x.season || 0) === m.season &&
            Number(x.episode || 0) === m.episode,
        )
      )
        return false;
      persist(m);
      return true;
    });
    finish(task, count + " new titles for review");
  } catch (e) {
    finish(task, e.message.startsWith("TMDB") ? e.message : "Import failed");
  } finally {
    syncing = false;
  }
}
if (env.TMDB_TOKEN) {
  syncCatalog();
  setInterval(syncCatalog, 21600000);
}
