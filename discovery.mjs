import fs from "node:fs";
const languages = JSON.parse(fs.readFileSync("languages.json"));
export function normalize(x, type, index = 99999) {
  const tv = type === "series",
    tmdb = Number(x.moviedb_id);
  if (
    !Number.isSafeInteger(tmdb) ||
    tmdb <= 0 ||
    !x.name ||
    !/^tt\d+$/.test(x.imdb_id) ||
    x.genre?.includes("Adult")
  )
    return;
  if (
    ![x.poster, x.background].every((url) =>
      /^https:\/\/images\.metahub\.space\/[\w/.-]+$/.test(url),
    )
  )
    return;
  const year = parseInt(x.year || x.releaseInfo) || null;
  return {
    title: x.name,
    tmdb,
    imdb: x.imdb_id,
    year,
    season: tv ? 1 : 0,
    episode: tv ? 1 : 0,
    genre: x.genre?.[0] || type,
    genres: x.genres || x.genre || [],
    director: [x.director].flat().filter(Boolean).join(", "),
    cast: [x.cast].flat().filter(Boolean).join(", "),
    description: x.description || "",
    image: x.background,
    poster: x.poster,
    rank: 100 - index * 2 - Number(tv),
    imdbScore: x.imdbRating || "",
    rating: x.imdbRating || "",
    country: x.country || "",
    languages:
      languages[x.imdb_id] ||
      String(x.language || "")
        .split(", ")
        .filter(Boolean),
    lengthLabel: x.runtime || "",
    released: x.released || "",
    status: "disabled",
    catalog: "Cinemeta",
    url: "",
    format: "",
    permission: "",
  };
}
export async function fetchMeta(path) {
  const r = await fetch("https://v3-cinemeta.strem.io/" + path + ".json", {
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok) throw Error("Cinemeta " + r.status);
  return r.json();
}
export async function discoverTitles(list, persist, remember = () => {}) {
  const current = list(),
    known = new Map(
      current.map((x) => [(x.episode ? "series" : "movie") + x.tmdb, x]),
    );
  function add(x, type, index) {
    const m = normalize(x, type, index);
    if (!m) return;
    const key = type + m.tmdb,
      old = known.get(key);
    if (old) {
      if (old.catalog === "Cinemeta" && old.imdb === m.imdb && !old.languages)
        persist({ ...m, ...old, id: old.id });
      return;
    }
    known.set(key, m);
    persist(m);
  }
  if (fs.existsSync("regional.json"))
    for (const x of JSON.parse(fs.readFileSync("regional.json")))
      add(x, "movie", 3000);
  const pages = current.length < 4000 ? 50 : 1;
  for (let n = 0; n < pages * 50; n += 50)
    for (const type of ["movie", "series"]) {
      const file = process.env.SEED_DIR + "/" + type + n + ".json";
      const metas =
        process.env.SEED_DIR && fs.existsSync(file)
          ? JSON.parse(fs.readFileSync(file))
          : (await fetchMeta("catalog/" + type + "/top/skip=" + n)).metas;
      metas.forEach((x, i) => add(x, type, n + i));
      if (!process.env.SEED_DIR) await new Promise((r) => setTimeout(r, 350));
    }
}
