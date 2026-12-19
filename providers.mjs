export function providerAPI(token, region = "US", request = fetch) {
  const country = /^[A-Z]{2}$/.test(region) ? region : "US",
    cache = new Map();
  let retry = 0;
  async function get(path, params = {}) {
    if (!token) throw Error("Provider data unavailable");
    const url = new URL("https://api.themoviedb.org/3/" + path);
    url.search = new URLSearchParams(params);
    const key = url.href,
      old = cache.get(key);
    if (old?.until > Date.now()) return old.value;
    if (retry > Date.now()) throw Error("Please retry later");
    const headers = {};
    if (token.includes(".")) headers.Authorization = "Bearer " + token;
    else url.searchParams.set("api_key", token);
    const value = request(url, {
      headers,
      signal: AbortSignal.timeout(12000),
    }).then((r) => {
      if (r.status === 429)
        retry =
          Date.now() + 1000 * (Number(r.headers?.get("retry-after")) || 30);
      if (!r.ok) throw Error("Provider service temporarily unavailable");
      return r.json();
    });
    if (cache.size >= 160) cache.delete(cache.keys().next().value);
    cache.set(key, { value, until: Date.now() + 3600000 });
    try {
      return await value;
    } catch {
      cache.delete(key);
      throw Error("Provider service temporarily unavailable");
    }
  }
  async function listings(type) {
    const types = type ? [type] : ["movie", "tv"];
    const map = new Map();
    for (const kind of types) {
      if (!["movie", "tv"].includes(kind)) throw Error("Invalid type");
      const { results } = await get("watch/providers/" + kind, {
        watch_region: country,
      });
      for (const p of results)
        if (p.provider_name && Number.isInteger(p.provider_id))
          map.set(p.provider_id, {
            name: p.provider_name,
            id: p.provider_id,
            logo: p.logo_path
              ? "https://image.tmdb.org/t/p/w92" + p.logo_path
              : "",
            priority:
              p.display_priorities?.[country] ?? p.display_priority ?? 999,
          });
    }
    return [...map.values()].sort((a, b) => a.priority - b.priority);
  }
  async function options(type) {
    const [regions, results, genres, languages] = await Promise.all([
      get("watch/providers/regions"),
      listings(type),
      get("genre/" + type + "/list"),
      get("configuration/languages"),
    ]);
    return {
      region: country,
      results: regions.results.some((r) => r.iso_3166_1 === country)
        ? results
        : [],
      genres: genres.genres,
      languages: languages.map((l) => ({
        name: l.english_name,
        id: l.iso_639_1,
      })),
    };
  }
  async function discover({
    type,
    provider,
    page = "1",
    year,
    genre,
    language,
    sort = "popular",
  }) {
    if (
      !["movie", "tv"].includes(type) ||
      !/^\d{1,3}$/.test(page) ||
      +page < 1 ||
      +page > 500 ||
      !/^\d{1,9}$/.test(provider)
    )
      throw Error("Invalid selection");
    const date = type === "movie" ? "primary_release_date" : "first_air_date";
    const params = {
      watch_region: country,
      with_watch_providers: provider,
      page,
      sort_by:
        sort === "rating"
          ? "vote_average.desc"
          : sort === "date"
            ? date + ".desc"
            : "popularity.desc",
    };
    if (year) {
      if (!/^\d{4}$/.test(year)) throw Error("Invalid year");
      params[date + ".gte"] = year + "-01-01";
      params[date + ".lte"] = year + "-12-31";
    }
    if (genre) {
      if (!/^\d{1,6}$/.test(genre)) throw Error("Invalid genre");
      params.with_genres = genre;
    }
    if (language) {
      if (!/^[a-z]{2}$/.test(language)) throw Error("Invalid language");
      params.with_original_language = language;
    }
    const data = await get("discover/" + type, params);
    return {
      total: data.total_results,
      pages: Math.min(data.total_pages, 500),
      items: data.results.map((x) => ({
        id: x.id,
        title: x.title || x.name,
        year: (x.release_date || x.first_air_date || "").slice(0, 4),
        poster: x.poster_path
          ? "https://image.tmdb.org/t/p/w342" + x.poster_path
          : "",
        description: x.overview,
      })),
    };
  }
  async function titles(providerId) {
    const ids = [];
    for (const type of ["movie", "tv"])
      for (let page = 1; page <= 3; page++) {
        const data = await discover({ provider: providerId, type, page });
        ids.push(...data.items.map((x) => type + ":" + x.id));
        if (page >= data.pages) break;
      }
    return ids;
  }

  async function cinema({ type, id, list, page = "1", season, genre, period }) {
    if (!["tv", "movie"].includes(type)) throw Error("Invalid media");
    if (id) {
      if (!/^[1-9]\d{0,8}$/.test(id)) throw Error("Invalid ID");
      if (season != null) {
        if (type !== "tv" || !/^\d{1,4}$/.test(season))
          throw Error("Invalid season");
        const data = await get("tv/" + id + "/season/" + season);
        if (data.season_number !== Number(season))
          throw Error("Season mismatch");
        return {
          episodes: data.episodes.filter(
            (x) => x.show_id === +id && x.season_number === +season,
          ),
        };
      }
      const record = await get(type + "/" + id, {
        append_to_response:
          "external_ids,images,credits,videos,watch/providers",
        include_image_language: "en,null",
      });
      if (record.id !== +id) throw Error("Title mismatch");
      return {
        type,
        id: record.id,
        title: record.title || record.name,
        original: record.original_title || record.original_name,
        date: record.release_date || record.first_air_date,
        poster: record.poster_path,
        backdrop: record.backdrop_path,
        logo: record.images?.logos?.[0]?.file_path,
        imdb: record.external_ids?.imdb_id,
        overview: record.overview,
        rating: record.vote_average,
        genres: record.genres,
        cast: record.credits?.cast?.slice(0, 12),
        crew: record.credits?.crew?.filter((x) =>
          ["Director", "Writer", "Executive Producer"].includes(x.job),
        ),
        runtime: record.runtime || record.episode_run_time?.[0],
        seasons: record.seasons,
        trailers: record.videos?.results?.filter((x) => x.type === "Trailer" || x.type === "Teaser"),
        region: country,
        providers:
          record["watch/providers"]?.results?.[country]?.flatrate || [],
      };
    }
    if (!/^\d{1,3}$/.test(page) || +page < 1 || +page > 500)
      throw Error("Invalid page");
    const params = { page };
    let path = type + "/" + list;
    if (list === "trending")
      path = "trending/" + type + (period === "day" ? "/day" : "/week");
    else if (list === "genre" && /^\d{1,6}$/.test(genre)) {
      path = "discover/" + type;
      params.with_genres = genre;
    } else if (!["popular", "top_rated"].includes(list)) {
      if (type !== "movie" || !["upcoming", "now_playing"].includes(list))
        throw Error("Invalid list");
      params.region = country;
    }
    const result = await get(path, params);
    return {
      pages: Math.min(500, result.total_pages),
      items: result.results
        .filter((x) => !x.adult && Number.isSafeInteger(x.id))
        .map((x) => ({
          type,
          id: x.id,
          title: x.title || x.name,
          year: (x.release_date || x.first_air_date || "").slice(0, 4),
          poster: x.poster_path
            ? "https://image.tmdb.org/t/p/w342" + x.poster_path
            : "",
        })),
    };
  }
  return { region: country, listings, titles, options, discover, cinema };
}
