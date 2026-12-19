export async function latest(token, save, request = fetch) {
  if (!token) throw Error("TMDB access required");
  async function get(path) {
    const u = new URL("https://api.themoviedb.org/3/" + path);
    const headers = {};
    if (token.includes(".")) headers.Authorization = "Bearer " + token;
    else u.searchParams.set("api_key", token);
    const r = await request(u, { headers, signal: AbortSignal.timeout(12000) });
    if (!r.ok) throw Error("TMDB response " + r.status);
    return r.json();
  }
  let count = 0;
  for (const tv of [false, true]) {
    const data = await get(tv ? "tv/on_the_air" : "movie/now_playing");
    for (const item of data.results.slice(0, 20)) {
      if (item.adult || !item.backdrop_path || !item.poster_path) continue;
      let ep;
      if (tv) {
        await new Promise((resolve) => setTimeout(resolve, 300));
        const detail = await get("tv/" + item.id);
        ep = detail.last_episode_to_air;
        if (!ep?.season_number || !ep.episode_number) continue;
      }
      const date = ep?.air_date || item.release_date;
      if (!date || date > new Date().toISOString().slice(0, 10)) continue;
      const img = "https://image.tmdb.org/t/p/";
      count += Number(
        save({
          title: item.name || item.title,
          year: Number((item.first_air_date || date).slice(0, 4)),
          genre: tv ? "TV Series" : "Movie",
          description: ep?.overview || item.overview || "",
          tmdb: item.id,
          season: ep?.season_number || 0,
          episode: ep?.episode_number || 0,
          image: img + "w1280" + (ep?.still_path || item.backdrop_path),
          poster: img + "w500" + item.poster_path,
          quality: "",
          rank: Number(date.replaceAll("-", "")),
          status: "review",
          url: "",
          english: "",
          release: "",
          runtime: (ep?.runtime || 0) * 60,
        }),
      );
    }
  }
  return count;
}
