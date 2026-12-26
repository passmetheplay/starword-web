/* StarWord — Heart-only client-side MesmTTS (US Female neural voice, Apache-2.0) */
import { loadParadee, SAMPLE_RATE } from "./MesmTTS/paradee.mjs";

const MAX_CACHE_ITEMS = 200;
const GAIN_DB = 2.4;
const DEFAULT_SPEED = 0.95;
const CJK_RE = /[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/;
const ASCII_LETTER_RE = /[A-Za-z]/;

let ttsInstance = null;
let loadPromise = null;
let activeAudio = null;
let requestGen = 0;

/** @type {Map<string, { blobUrl: string, byteLength: number }>} */
const cache = new Map();

function normalizeEnglish(raw) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || CJK_RE.test(trimmed)) return null;
  const standardized = trimmed
    .replace(/[\u2018\u2019]/g, "'")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\bnobody's\b/gi, "nobody is");
  return ASCII_LETTER_RE.test(standardized) ? standardized : null;
}

function encodeWavBlob(samples, sampleRate, gainDb = GAIN_DB) {
  const gain = Math.pow(10, gainDb / 20);
  const len = samples.length;
  const buffer = new ArrayBuffer(44 + 2 * len);
  const view = new DataView(buffer);
  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + 2 * len, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, 2 * sampleRate, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, 2 * len, true);

  for (let i = 0; i < len; i++) {
    const s = samples[i] * gain;
    const a = Math.abs(s);
    const soft = a <= 0.9 ? s : Math.sign(s) * (0.9 + 0.1 * Math.tanh((a - 0.9) / 0.1));
    const clamped = Math.max(-1, Math.min(1, soft));
    view.setInt16(44 + 2 * i, Math.round(clamped * 32767), true);
  }
  return new Blob([buffer], { type: "audio/wav" });
}

function ensureReady() {
  if (ttsInstance) return Promise.resolve(ttsInstance);
  if (loadPromise) return loadPromise;
  loadPromise = loadParadee({ model: "v2g_v3", int8: 2, warmup: true })
    .then((instance) => {
      ttsInstance = instance;
      return instance;
    })
    .catch((err) => {
      loadPromise = null;
      throw err;
    });
  return loadPromise;
}

async function synthesizeBlobUrl(rawWord, speed = DEFAULT_SPEED) {
  const normalized = normalizeEnglish(rawWord);
  if (!normalized) {
    throw new Error("Invalid or non-English word input");
  }
  const key = normalized.toLowerCase();
  const existing = cache.get(key);
  if (existing) {
    return { blobUrl: existing.blobUrl, byteLength: existing.byteLength, cached: true, normalized };
  }

  const tts = await ensureReady();
  const samples = await tts.synth(normalized, { speed });
  if (!samples || !samples.length) {
    throw new Error("Empty MesmTTS output");
  }
  const blob = encodeWavBlob(samples, SAMPLE_RATE, GAIN_DB);
  const blobUrl = URL.createObjectURL(blob);

  if (cache.size >= MAX_CACHE_ITEMS) {
    const oldestKey = cache.keys().next().value;
    const oldest = cache.get(oldestKey);
    if (oldest) URL.revokeObjectURL(oldest.blobUrl);
    cache.delete(oldestKey);
  }
  cache.set(key, { blobUrl, byteLength: blob.size });
  return { blobUrl, byteLength: blob.size, cached: false, normalized };
}

function stop() {
  requestGen += 1;
  if (activeAudio) {
    try {
      activeAudio.pause();
    } catch {}
    activeAudio = null;
  }
}

function playFallback(url, gen, onAudioCreated) {
  if (!url || gen !== requestGen) return;
  try {
    const audio = new Audio(url);
    activeAudio = audio;
    onAudioCreated?.(audio);
    audio.play().catch(() => {});
  } catch {}
}

async function speakWord(rawWord, fallbackMp3Url, onAudioCreated) {
  stop();
  const gen = requestGen;
  try {
    const { blobUrl } = await synthesizeBlobUrl(rawWord);
    if (gen !== requestGen) return;
    const audio = new Audio(blobUrl);
    activeAudio = audio;
    onAudioCreated?.(audio);
    await audio.play();
  } catch {
    playFallback(fallbackMp3Url, gen, onAudioCreated);
  }
}

function prewarm() {
  ensureReady().catch(() => {});
}

window.StarWordMesmTTS = {
  prewarm,
  speakWord,
  stop,
  synthesizeBlobUrl,
  normalizeEnglish,
};
