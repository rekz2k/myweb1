import fs from "node:fs";
export function filmFacts(dir) {
  const file = dir + "/film-facts.json";
  const facts = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : {};
  const flush = () => {
    fs.writeFileSync(file + ".tmp", JSON.stringify(facts));
    fs.renameSync(file + ".tmp", file);
  };
  async function gross(media) {
    const ids = media
      .filter(
        (x) =>
          !x.episode &&
          /^tt\d+$/.test(x.imdb) &&
          (!facts[x.imdb]?.checked ||
            Date.now() - facts[x.imdb].checked > 86400000),
      )
      .map((x) => x.imdb)
      .slice(0, 80);
    if (!ids.length) return;
    const query =
      "SELECT ?imdb ?film (MAX(?amount) AS ?total) WHERE { VALUES ?imdb { " +
      ids.map((x) => JSON.stringify(x)).join(" ") +
      " } ?film wdt:P345 ?imdb; p:P2142 ?s . ?s pq:P3005 wd:Q13780930; psv:P2142 ?v . ?v wikibase:quantityAmount ?amount; wikibase:quantityUnit wd:Q4917 . FILTER NOT EXISTS {?s wikibase:rank wikibase:DeprecatedRank} } GROUP BY ?imdb ?film";
    const r = await fetch(
      "https://query.wikidata.org/sparql?" +
        new URLSearchParams({ query, format: "json" }),
      {
        headers: { "User-Agent": "WizzyLocal/1.0 (local movie catalog)" },
        signal: AbortSignal.timeout(25000),
      },
    );
    if (!r.ok) throw Error("Wikidata " + r.status);
    const rows = (await r.json()).results.bindings;
    for (const id of ids) (facts[id] ??= {}).checked = Date.now();
    for (const row of rows)
      Object.assign(facts[row.imdb.value], {
        grossUSD: Number(row.total.value),
        wiki: row.film.value.split("/").pop(),
      });
    flush();
  }
  function remember(x) {
    if (!/^tt\d+$/.test(x.imdb_id)) return;
    Object.assign((facts[x.imdb_id] ??= {}), {
      genres: x.genres || x.genre || [],
      director: [x.director].flat().filter(Boolean).join(", "),
      lengthLabel: x.runtime,
      imdbScore: x.imdbRating,
    });
  }
  return { facts, remember, gross, flush };
}
