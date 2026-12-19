import fs from "node:fs";
export function parseWeekly(text) {
  const rows = text
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((l) => l.split("\t"));
  const week = rows[0][0];
  if (!/^\d{4}-\d\d-\d\d$/.test(week)) throw Error("Missing week");
  const groups = {};
  for (const [date, group, rank, title, season, , , views] of rows) {
    if (date !== week) continue;
    (groups[group] ??= []).push({
      rank: +rank,
      title,
      label: season === "N/A" ? title : season,
      views: +views,
    });
  }
  if (
    Object.keys(groups).length !== 4 ||
    Object.values(groups).some((a) => a.length !== 10)
  )
    throw Error("Incomplete chart");
  return { week, groups };
}
const netflixCountryNames = [
  "Global", "Argentina", "Australia", "Austria", "Bahamas", "Bahrain",
  "Bangladesh", "Belgium", "Bolivia", "Brazil", "Bulgaria", "Canada",
  "Chile", "Colombia", "Costa Rica", "Croatia", "Cyprus", "Czechia",
  "Denmark", "Dominican Republic", "Ecuador", "Egypt", "El Salvador",
  "Estonia", "Finland", "France", "Germany", "Greece", "Guadeloupe",
  "Guatemala", "Honduras", "Hong Kong SAR China", "Hungary", "Iceland",
  "India", "Indonesia", "Ireland", "Israel", "Italy", "Jamaica", "Japan",
  "Jordan", "Kenya", "Kuwait", "Latvia", "Lebanon", "Lithuania",
  "Luxembourg", "Malaysia", "Maldives", "Malta", "Martinique", "Mauritius",
  "Mexico", "Morocco", "Netherlands", "New Caledonia", "New Zealand",
  "Nicaragua", "Nigeria", "Norway", "Oman", "Pakistan", "Panama",
  "Paraguay", "Peru", "Philippines", "Poland", "Portugal", "Qatar",
  "Romania", "Réunion", "Saudi Arabia", "Serbia", "Singapore", "Slovakia",
  "Slovenia", "South Africa", "South Korea", "Spain", "Sri Lanka", "Sweden",
  "Switzerland", "Taiwan", "Thailand", "Trinidad & Tobago", "Türkiye",
  "Ukraine", "United Arab Emirates", "United Kingdom", "United States",
  "Uruguay", "Venezuela", "Vietnam",
];

export function parseCountryWeekly(text) {
  const [headerLine, ...lines] = text.trim().split(/\r?\n/);
  const headers = headerLine.split("\t").map((x) => x.toLowerCase());
  const column = (...names) => names.map((x) => headers.indexOf(x)).find((x) => x >= 0);
  const c = {
    country: column("country_name", "country"),
    week: column("week"),
    category: column("category"),
    rank: column("weekly_rank", "rank"),
    title: column("show_title", "title"),
    season: column("season_title"),
    code: column("country_iso2", "country_code"),
    weeks: column("cumulative_weeks_in_top_10"),
  };
  if ([c.country, c.week, c.category, c.rank, c.title].some((x) => x == null))
    throw Error("Netflix country chart format changed");
  const charts = new Map();
  const countries = new Map();
  for (const line of lines) {
    const row = line.split("\t");
    const country = row[c.country]?.trim();
    const week = row[c.week]?.trim();
    const category = row[c.category]?.trim();
    const title = row[c.title]?.trim();
    const rank = Number(row[c.rank]);
    if (!country || !/^\d{4}-\d\d-\d\d$/.test(week) || !category || !title || !rank) continue;
    const type = /^(tv|show)/i.test(category) ? "Shows" : "Movies";
    const key = `${country}|${type}`;
    const code = c.code == null ? "" : row[c.code]?.trim() || "";
    countries.set(country, { name: country, code });
    const entry = {
      rank,
      title,
      label: c.season == null || !row[c.season] || row[c.season] === "N/A" ? title : row[c.season],
      views: 0,
      weeks: c.weeks == null ? 0 : Number(row[c.weeks]) || 0,
    };
    const current = charts.get(key);
    if (!current || week > current.week) charts.set(key, { week, entries: [entry] });
    else if (week === current.week) current.entries.push(entry);
  }
  const packed = {};
  for (const [key, chart] of charts) {
    chart.entries.sort((a, b) => a.rank - b.rank);
    packed[key] = chart;
  }
  return {
    updated: new Date().toISOString(),
    countries: [...countries.values()].sort((a, b) => a.name.localeCompare(b.name)),
    charts: packed,
  };
}

export function charts(dir) {
  const file = dir + "/weekly.json";
  const countryFile = dir + "/netflix-country-weekly.json";
  let data = JSON.parse(
    fs.readFileSync(fs.existsSync(file) ? file : "weekly.json"),
  );
  let countryData = fs.existsSync(countryFile)
    ? JSON.parse(fs.readFileSync(countryFile, "utf8"))
    : { countries: [], charts: {} };
  let lastCountryUpdate = countryData.updated ? Date.parse(countryData.updated) : 0;
  async function updateGlobal() {
    const r = await fetch(
      "https://www.netflix.com/tudum/top10/data/all-weeks-global.tsv",
      { signal: AbortSignal.timeout(18000) },
    );
    if (!r.ok) throw Error("Netflix " + r.status);
    const fresh = parseWeekly(await r.text());
    if (fresh.week > data.week) {
      data = fresh;
      fs.writeFileSync(file, JSON.stringify(data));
    }
  }
  async function updateCountries() {
    if (Date.now() - lastCountryUpdate < 86400000) return;
    const r = await fetch(
      "https://www.netflix.com/tudum/top10/data/all-weeks-countries.tsv",
      { signal: AbortSignal.timeout(60000) },
    );
    if (!r.ok) throw Error("Netflix country charts " + r.status);
    const fresh = parseCountryWeekly(await r.text());
    if (!Object.keys(fresh.charts).length) throw Error("Empty Netflix country charts");
    countryData = fresh;
    lastCountryUpdate = Date.now();
    fs.writeFileSync(countryFile, JSON.stringify(fresh));
  }
  async function update() {
    await Promise.all([updateGlobal(), updateCountries()]);
  }
  const services = JSON.parse(fs.readFileSync("services.json")),
    channels = JSON.parse(fs.readFileSync("channels.json"));
  return {
    get weekly() {
      return data;
    },
    get countries() {
      const current = countryData.countries || [];
      const fromTudum = new Map(current.map((x) => [x.name, x]));
      for (const name of netflixCountryNames)
        if (!fromTudum.has(name)) fromTudum.set(name, { name, code: "" });
      return [...fromTudum.values()].sort((a, b) =>
        a.name === "Global" ? -1 : b.name === "Global" ? 1 : a.name.localeCompare(b.name),
      );
    },
    country(name, media) {
      const exact = countryData.charts?.[`${name}|${media}`];
      if (exact) return { ...exact, country: name, media, available: true };
      const match = Object.keys(countryData.charts || {}).find((key) => {
        const [country, kind] = key.split("|");
        return kind === media && country.toLowerCase() === String(name).toLowerCase();
      });
      return match
        ? { ...countryData.charts[match], country: match.split("|")[0], media, available: true }
        : { week: "", entries: [], country: name, media, available: false };
    },
    update,
    info(m) {
      const x = services[m.imdb];
      return {
        popularity: x?.score || 0,
        networks: [
          ...new Set(
            [...(x?.services || []), channels[m.imdb]?.network].filter(Boolean),
          ),
        ],
      };
    },
  };
}
