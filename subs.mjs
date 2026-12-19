export function convert(raw, offset = 0) {
  if (
    !Number.isInteger(offset) ||
    Math.abs(offset) > 3600000 ||
    raw.length > 2000000 ||
    raw.includes("\ufffd")
  )
    throw Error("Invalid UTF-8 or offset");
  const ms = (s) => {
    let a = s.trim().replace(",", ".").split(":").map(Number);
    return Math.round(a.reduce((n, x) => 60 * n + x, 0) * 1000) + offset;
  };
  const stamp = (n) => new Date(Math.max(0, n)).toISOString().slice(11, 23);
  let cues = [];
  for (let block of raw.replace(/\r/g, "").split(/\n[ \t]*\n/)) {
    let m = block.match(
      /^(\d{1,3}:\d\d(?::\d\d)?[.,]\d+)\s+-->\s+(\d{1,3}:\d\d(?::\d\d)?[.,]\d+).*\n([\s\S]+)/m,
    );
    function add(a, b, t) {
      a = ms(a);
      b = ms(b);
      t = t
        .replace(/\{[^}]*\}|<[^>]*>/g, "")
        .replace(/\\N/gi, "\n")
        .trim();
      if (!(b > a && b < 86400000) || !t) throw Error("Invalid cue");
      if (b > 0) cues.push([a, stamp(a) + " --> " + stamp(b) + "\n" + t]);
    }
    if (m) add(...m.slice(1));
    else
      for (let line of block.split("\n"))
        if (/^Dialogue:/i.test(line)) {
          let f = line.split(",");
          add(f[1], f[2], f.slice(9).join(","));
        }
  }
  if (!cues.length) throw Error("No valid cues");
  return (
    "WEBVTT\n\n" +
    cues
      .sort((a, b) => a[0] - b[0])
      .map((x) => x[1])
      .join("\n\n") +
    "\n"
  );
}
