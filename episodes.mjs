import { fetchMeta } from "./discovery.mjs";
const pending = new Map();
async function tvmaze(path) {
  const r = await fetch("https://api.tvmaze.com/" + path, {
    signal: AbortSignal.timeout(8500),
  });
  if (!r.ok) throw Error("TVmaze " + r.status);
  return r.json();
}
function clean(s) {
  return String(s || "")
    .replace(/<[^>]*>/g, "")
    .replaceAll("&amp;", "&")
    .replaceAll("&#39;", "'")
    .trim();
}
async function load(imdb) {
  const [tv, cinema] = await Promise.allSettled([
    tvmaze("lookup/shows?imdb=" + imdb).then(async (s) => ({
      link: s.url,
      items: await tvmaze("shows/" + Number(s.id) + "/episodes"),
    })),
    fetchMeta("meta/series/" + imdb).then((r) => r.meta.videos),
  ]);
  const entries = new Map();
  for (const x of [...(cinema.value || []), ...(tv.value?.items || [])]) {
    const season = Number(x.season),
      episode = Number(x.episode ?? x.number);
    if (
      !Number.isInteger(episode) ||
      episode < 1 ||
      episode >= 100000 ||
      !Number.isInteger(season) ||
      season < 1 ||
      season >= 10000
    )
      continue;
    const key = season + "-" + episode,
      old = entries.get(key) || {};
    const image = x.image?.medium || x.thumbnail;
    entries.set(key, {
      season,
      episode,
      episodeTitle:
        clean(x.name || x.title) || old.episodeTitle || "Episode " + episode,
      synopsis:
        clean(x.summary || x.overview || x.description) || old.synopsis || "",
      still: /^https:\/\/(static\.tvmaze\.com|episodes\.metahub\.space)\//.test(
        image,
      )
        ? image
        : old.still,
      air: x.airstamp || x.airdate || x.released || x.firstAired || old.air,
      minutes: x.runtime || old.minutes,
    });
  }
  if (!entries.size) throw Error("Episode data unavailable");
  return {
    link: tv.value?.link,
    entries: [...entries.values()].sort(
      (a, b) => a.season - b.season || a.episode - b.episode,
    ),
  };
}
export function episodeAPI(db) {
  db.exec(
    "create table if not exists episode_cache(imdb text primary key, updated integer, guide text)",
  );
  const read = db.prepare("select * from episode_cache where imdb=?"),
    write = db.prepare("insert or replace into episode_cache values(?,?,?)");
  return async function guide(m) {
    if (
      !m?.episode ||
      m.format !== "VIDORA" ||
      m.status !== "active" ||
      !/^tt\d+$/.test(m.imdb)
    )
      throw Error("No matching series");
    const key = m.imdb,
      cached = read.get(key);
    if (cached && Date.now() - cached.updated < 21600000)
      return JSON.parse(cached.guide);
    if (!pending.has(key))
      pending.set(
        key,
        load(key)
          .then((g) => {
            write.run(key, Date.now(), JSON.stringify(g));
            return g;
          })
          .catch((e) => {
            if (cached) return JSON.parse(cached.guide);
            throw e;
          })
          .finally(() => pending.delete(key)),
      );
    return pending.get(key);
  };
}
