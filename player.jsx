import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import shaka from "shaka-player/dist/shaka-player.compiled.js";
shaka.polyfill.installAll();
const stamp = (t) => new Date((t || 0) * 1000).toISOString().slice(11, 19);
function Deck({ m, tracks, start, save }) {
  const ref = useRef(),
    box = useRef(),
    engine = useRef(),
    timer = useRef();
  const [msg, M] = useState("Loading…"),
    [hide, H] = useState(false),
    [versions, V] = useState([]),
    [cc, C] = useState(tracks[0]?.id || 0),
    [tick, T] = useState(0),
    [preview, P] = useState(null);
  const v = ref.current,
    p = engine.current;
  function wake() {
    H(false);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => H(!ref.current?.paused), 3200);
  }
  function toggle() {
    v.paused ? v.play().catch(() => M("Playback interrupted")) : v.pause();
  }
  function full() {
    document.fullscreenElement
      ? document.exitFullscreen()
      : (box.current.requestFullscreen?.() ?? v.webkitEnterFullscreen?.());
  }
  useEffect(() => {
    let video = ref.current,
      player = new shaka.Player(),
      dead = false,
      last = 0;
    engine.current = player;
    function sync(force) {
      if (
        video.duration &&
        isFinite(video.duration) &&
        (force || Date.now() - last > 4000)
      ) {
        last = Date.now();
        save(video.ended ? 0 : video.currentTime, video.duration);
      }
    }
    const flush = () => sync(true);
    video.ontimeupdate = () => {
      T((n) => n + 1);
      sync(false);
    };
    video.onpause = () => {
      flush();
      wake();
      T((n) => n + 1);
    };
    video.onwaiting = () => M("Buffering…");
    video.onplaying = () => {
      M("");
      wake();
    };
    video.oncanplay = () => M("");
    video.onvolumechange = () => T((n) => n + 1);
    window.addEventListener("pagehide", flush);
    player.addEventListener("error", (e) =>
      M("Stream interrupted · " + e.detail.code),
    );
    player.addEventListener("trackschanged", () =>
      V(player.getVariantTracks()),
    );
    (async () => {
      try {
        await player.attach(video);
        if (dead) return;
        await player.load(
          m.hls || m.url,
          start || 0,
          m.hls
            ? "application/x-mpegurl"
            : {
                MP4: "video/mp4",
                HLS: "application/x-mpegurl",
                DASH: "application/dash+xml",
              }[m.format],
        );
        if (dead) return;
        V(player.getVariantTracks());
        M("");
        T((n) => n + 1);
        video.play().catch(() => M(""));
      } catch (e) {
        if (!dead)
          M("Cannot load video · check connection or source " + (e.code || ""));
      }
    })();
    return () => {
      dead = true;
      flush();
      window.removeEventListener("pagehide", flush);
      clearTimeout(timer.current);
      video.onpause = video.ontimeupdate = null;
      player.destroy();
    };
  }, []);
  useEffect(() => {
    const key = (e) => {
      if (!v || /INPUT|SELECT|BUTTON/.test(e.target.tagName)) return;
      const f = {
        " ": toggle,
        k: toggle,
        f: full,
        m: () => (v.muted = !v.muted),
        ArrowRight: () => (v.currentTime += 10),
        ArrowLeft: () => (v.currentTime -= 10),
      }[e.key];
      if (f) {
        e.preventDefault();
        f();
        wake();
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  });
  const duration = Number.isFinite(v?.duration) ? v.duration : 0;
  async function hover(e) {
    let t = (duration * e.nativeEvent.offsetX) / e.target.clientWidth;
    P({ t });
    let id = p?.getImageTracks()[0]?.id;
    if (id != null) {
      let a = await p.getThumbnails(id, t).catch(() => null);
      if (a) P((x) => (x?.t === t ? { t, a } : x));
    }
  }
  const a = preview?.a;
  return (
    <div
      ref={box}
      className="deck"
      onPointerMove={wake}
      onPointerDown={wake}
      onFocus={wake}
    >
      <video playsInline ref={ref} onClick={toggle} crossOrigin="anonymous">
        {tracks
          .filter((s) => s.id === cc)
          .map((s) => (
            <track
              key={s.id}
              default
              kind="subtitles"
              src={"/cue/" + s.id}
              srcLang={s.lang}
              onLoad={(e) => {
                e.target.track.mode = "showing";
                for (const cue of e.target.track.cues) cue.line = -5;
              }}
              onError={() => M("Caption unavailable")}
            />
          ))}
      </video>
      <strong className="absolute top-3 left-4 pointer-events-none">
        ◢ WIZZY
      </strong>
      {msg && (
        <button
          className="absolute top-1/3 left-1/4"
          onClick={() => location.reload()}
        >
          {msg} {msg.endsWith("…") ? "" : "· Retry"}
        </button>
      )}
      <div
        className={
          "absolute inset-x-0 bottom-0 bar p-2 " +
          (hide ? "opacity-0 pointer-events-none" : "")
        }
      >
        {preview && (
          <div className="absolute bottom-full bg-black">
            {a && (
              <div
                style={{
                  width: a.width,
                  height: a.height,
                  backgroundImage: "url(" + a.uris[0] + ")",
                  backgroundPosition:
                    -a.positionX + "px " + -a.positionY + "px",
                }}
              />
            )}
            {stamp(preview.t)}
          </div>
        )}
        <input
          aria-label="Seek"
          className="w-full"
          type="range"
          min="0"
          max={duration}
          value={v?.currentTime || 0}
          step=".1"
          onPointerMove={hover}
          onPointerLeave={() => P(null)}
          onChange={(e) => (v.currentTime = +e.target.value)}
        />
        <div className="bar flex flex-wrap items-center gap-1">
          <button aria-label="Play or pause" onClick={toggle}>
            {v?.paused ? "▶" : "Ⅱ"}
          </button>
          <button aria-label="Fullscreen" onClick={full}>
            ⛶
          </button>
          <select
            aria-label="Subtitles"
            value={cc}
            onChange={(e) => C(+e.target.value)}
          >
            <option value="0">CC Off</option>
            {tracks.map((s) => (
              <option key={s.id} value={s.id}>
                {{ si: "සිංහල", en: "English", ta: "தமிழ்" }[s.lang] || s.lang}{" "}
                {s.source} #{s.id}
              </option>
            ))}
          </select>
          <button onClick={() => (v.muted = !v.muted)}>
            {v?.muted ? "Unmute" : "Mute"}
          </button>
          <input
            aria-label="Volume"
            style={{ width: 64 }}
            type="range"
            max="1"
            step=".05"
            value={v?.volume ?? 1}
            onChange={(e) => {
              v.volume = +e.target.value;
              v.muted = false;
            }}
          />
          <small>
            {stamp(v?.currentTime)} / {stamp(duration)}
          </small>
          <select
            aria-label="Speed"
            defaultValue="1"
            onChange={(e) => (v.playbackRate = +e.target.value)}
          >
            {[0.5, 0.75, 1, 1.25, 1.5, 2].map((n) => (
              <option key={n} value={n}>
                {n}×
              </option>
            ))}
          </select>
          <select
            aria-label="Quality"
            onChange={(e) => {
              let height = +e.target.value;
              p.configure({ abr: { enabled: !height } });
              let t = p.getVariantTracks(),
                active = t.find((x) => x.active);
              if (height)
                p.selectVariantTrack(
                  t.find(
                    (x) =>
                      x.height === height && x.language === active?.language,
                  ) || t.find((x) => x.height === height),
                  true,
                );
            }}
          >
            <option value="0">Auto</option>
            {[...new Set(versions.map((x) => x.height).filter(Boolean))].map(
              (n) => (
                <option key={n} value={n}>
                  {n}p
                </option>
              ),
            )}
          </select>
          <select
            aria-label="Audio"
            onChange={(e) =>
              p.selectAudioTrack(p.getAudioTracks()[+e.target.value])
            }
          >
            {p?.getAudioTracks().map((x, i) => (
              <option key={i} value={i}>
                {x.label || x.language || "Audio"} {i + 1}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
window.mountPlayer = (props) => {
  let root = createRoot(document.querySelector("#player"));
  root.render(<Deck {...props} />);
  return { destroy: () => root.unmount() };
};
