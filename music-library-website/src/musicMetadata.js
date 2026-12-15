export function filenameDetails(name) {
  const clean = name.replace(/\.[^.]+$/, "")
    .replace(/\s*[[(](?:official\s+)?(?:lyrics?|music video|audio|video|lyric video)[^\])]*[\])]/gi, "").trim();
  const parts = clean.split(/\s+[-–—]\s+/);
  return parts.length > 1
    ? { artist: parts.shift().trim(), title: parts.join(" - ").trim(), album: "" }
    : { title: clean || name, artist: "", album: "" };
}

function withTimeout(promise, milliseconds) {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("Tag reading timed out")), milliseconds);
  })]).finally(() => clearTimeout(timer));
}

export async function readMusicDetails(file) {
  const fallback = filenameDetails(file.name);
  try {
    const common = await withTimeout((async () => {
      const { parseBlob } = await import("music-metadata");
      const result = await parseBlob(file, { skipCovers: true, duration: false });
      return result.common;
    })(), 6000);
    return {
      title: common.title?.trim() || fallback.title,
      artist: common.artist?.trim() || common.albumartist?.trim() || fallback.artist,
      album: common.album?.trim() || ""
    };
  } catch { return fallback; }
}
