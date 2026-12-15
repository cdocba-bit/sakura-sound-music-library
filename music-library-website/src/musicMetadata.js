export function filenameDetails(name) {
  const clean = name.replace(/\.[^.]+$/, "").replace(/\s*[[(](?:official\s+)?(?:lyrics?|music video|audio|video)[^\])]*[\])]/gi, "").trim();
  const parts = clean.split(/\s+[-–—]\s+/);
  return parts.length > 1
    ? { artist: parts.shift().trim(), title: parts.join(" - ").trim(), album: "" }
    : { title: clean || name, artist: "", album: "" };
}

export async function readMusicDetails(file) {
  const fallback = filenameDetails(file.name);
  try {
    const { parseBlob } = await import("music-metadata");
    const { common } = await parseBlob(file, { skipCovers: true });
    return {
      title: common.title?.trim() || fallback.title,
      artist: common.artist?.trim() || common.albumartist?.trim() || fallback.artist,
      album: common.album?.trim() || ""
    };
  } catch { return fallback; }
}
