CREATE TABLE IF NOT EXISTS movies(kind TEXT,tmdb INTEGER,title TEXT,year INTEGER,PRIMARY KEY(kind,tmdb));
CREATE TABLE IF NOT EXISTS video_sources(id INTEGER PRIMARY KEY,tmdb INTEGER,url TEXT,format TEXT,status TEXT,permission TEXT);
CREATE TABLE IF NOT EXISTS tv_episodes(mid INTEGER PRIMARY KEY,tmdb INTEGER,season INTEGER,episode INTEGER,url TEXT,UNIQUE(tmdb,season,episode));
CREATE INDEX IF NOT EXISTS captions_mid ON subs(mid,status);
CREATE VIEW IF NOT EXISTS subtitles AS SELECT subs.*,v.tmdb,e.season,e.episode,'/cue/'||subs.id AS url,'VTT' AS format FROM subs JOIN video_sources v ON subs.mid=v.id LEFT JOIN tv_episodes e ON e.mid=v.id;
CREATE VIEW IF NOT EXISTS history AS SELECT p.*,v.tmdb,CASE WHEN e.mid IS NULL THEN 'movie' ELSE 'tv' END AS kind,e.season,e.episode FROM progress p JOIN video_sources v ON p.id=v.id LEFT JOIN tv_episodes e ON e.mid=p.id;
