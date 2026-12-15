export function shuffled(items, firstId) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  const first = result.findIndex(s => s.id === firstId);
  if (first > 0) [result[0], result[first]] = [result[first], result[0]];
  return result;
}

export const moodOptions = ["calm", "energetic", "sad", "happy", "romantic"];
export function requestedMood(query) {
  const words = String(query).toLowerCase();
  if (/\b(sad|sadness|melancholy|heartbreak|mellow|malungkot)\b/.test(words)) return "sad";
  if (/\b(calm|relax|relaxing|chill|sleep|peaceful)\b/.test(words)) return "calm";
  if (/\b(energetic|energy|workout|dance|party|upbeat|hype)\b/.test(words)) return "energetic";
  if (/\b(happy|joy|cheerful|masaya)\b/.test(words)) return "happy";
  if (/\b(romantic|romance|love)\b/.test(words)) return "romantic";
  return null;
}
export function matchesRequest(song, query, mood) {
  if (mood) return (song.moods || []).includes(mood);
  const q = query.trim().toLowerCase();
  return !q || [song.title, song.artist, song.album].some(v => String(v || "").toLowerCase().includes(q));
}

// Compare pitch-class energy against major and minor key profiles.
// This is a rough tonal estimate, and cannot determine lyrical meaning.
function tonalEstimate(channel, rate, start, end) {
  const chroma = Array(12).fill(0), size = 2048, sampleRate = 11025;
  const span = end - start;
  if (span < rate) return null;
  for (let frame = 0; frame < 12; frame++) {
    const offset = start + Math.floor(Math.max(0, span - size * rate / sampleRate) * frame / 11);
    const samples = new Float32Array(size);
    for (let i = 0; i < size; i++) {
      const at = Math.floor(offset + i * rate / sampleRate);
      samples[i] = (channel[at] || 0) * (.5 - .5 * Math.cos(2 * Math.PI * i / (size - 1)));
    }
    for (let midi = 48; midi < 84; midi++) {
      const frequency = 440 * Math.pow(2, (midi - 69) / 12);
      const coefficient = 2 * Math.cos(2 * Math.PI * frequency / sampleRate);
      let a = 0, b = 0;
      for (const sample of samples) { const next = sample + coefficient * a - b; b = a; a = next; }
      chroma[midi % 12] += Math.max(0, a*a + b*b - coefficient*a*b);
    }
  }
  const major = [6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88];
  const minor = [6.33,2.68,3.52,5.38,2.60,3.53,2.54,4.75,3.98,2.69,3.34,3.17];
  const correlate = (profile, shift) => {
    const mean = chroma.reduce((a,b) => a+b,0)/12, pm = profile.reduce((a,b) => a+b,0)/12;
    let dot = 0, aa = 0, bb = 0;
    for (let i=0; i<12; i++) { const a=chroma[i]-mean, b=profile[(i-shift+12)%12]-pm; dot+=a*b; aa+=a*a; bb+=b*b; }
    return aa && bb ? dot / Math.sqrt(aa*bb) : 0;
  };
  const maj = Math.max(...major.map((_, i) => correlate(major,i)));
  const min = Math.max(...minor.map((_, i) => correlate(minor,i)));
  if (Math.max(maj,min) < .55 || Math.abs(maj-min) < .08) return null;
  return min > maj ? "minor" : "major";
}

// An approximate acoustic suggestion. Listening and lyrics can change the perceived mood.
// Limit the file size and analyze a short excerpt to keep browser memory use bounded.
export async function suggestAudioMood(blob) {
  if (blob.size > 40 * 1024 * 1024) throw new Error("Audio exceeds the 40 MB analysis limit.");
  const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AudioContextClass) throw new Error("Audio analysis is unavailable in this browser.");
  const context = new AudioContextClass();
  try {
    const buffer = await context.decodeAudioData(await blob.arrayBuffer());
    const channel = buffer.getChannelData(0);
    const rate = buffer.sampleRate;
    const start = Math.min(Math.floor(rate * 8), Math.floor(channel.length / 4));
    const end = Math.min(channel.length, start + rate * 40);
    const step = Math.max(1, Math.floor(rate / 11025));
    const hop = Math.max(1, Math.floor(rate * .05));
    const envelope = [];
    let energy = 0, brightness = 0, count = 0, previous = 0;
    for (let frame = start; frame + hop < end; frame += hop) {
      let e = 0;
      for (let i = frame; i < frame + hop; i += step) {
        const sample = channel[i], diff = sample - previous;
        e += sample * sample; brightness += diff * diff; previous = sample; count++;
      }
      energy += e; envelope.push(Math.sqrt(e));
    }
    if (!count || !energy) throw new Error("No usable audio was found.");
    const onset = envelope.map((v,i) => i ? Math.max(0, v - envelope[i-1]) : 0);
    let bestLag = 0, bestScore = 0;
    for (let lag = 6; lag <= 24; lag++) {
      let score = 0;
      for (let i = lag; i < onset.length; i++) score += onset[i] * onset[i-lag];
      if (score > bestScore) { bestScore = score; bestLag = lag; }
    }
    const bpm = bestLag ? 1200 / bestLag : 0;
    const rms = Math.sqrt(energy / count);
    const highFrequencyRatio = brightness / energy;
    // Energy and onset rate provide a rough calm/energetic estimate only.
    const key = tonalEstimate(channel, rate, start, end);
    const mood = key === "minor" && bpm > 0 && bpm <= 90 && rms < .12 ? "sad" :
      key === "major" && bpm >= 100 && rms > .09 ? "happy" :
      rms > .12 && (bpm >= 95 || highFrequencyRatio > .16) ? "energetic" :
      rms < .075 && (!bpm || bpm <= 100) ? "calm" : null;
    return { mood, bpm: Math.round(bpm), energy: rms, key };
  } finally { await context.close(); }
}
