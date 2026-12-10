import tracks from './music-tracks.json';
import { Chess } from 'chess.js';

const base = new URL(import.meta.env.BASE_URL, document.baseURI);
const key = 'chess-atelier.audio.v1';
const asset = (path) => new URL(path, base).href;
const normalize = (text) =>
  String(text || '')
    .replace(/\s+/g, '')
    .replace(/[。！？，；：、…“”‘’.,!?;:'"‐–—-]/g, '')
    .toLowerCase();
const limit = (value, min, max) => Math.max(min, Math.min(max, value));
function savedSettings() {
  try {
    return JSON.parse(localStorage.getItem(key)) || {};
  } catch {
    return {};
  }
}

export function createAudio(onChange) {
  const voiceRoot = asset('voice/');
  const voiceCache = window.caches?.open('atelier-voice:' + voiceRoot).catch(() => null);
  let vocabulary, downloading, vocabularyReady;
  async function readVoice(file, fresh = false, required = false) {
    const url = new URL(file, voiceRoot).href,
      cache = await voiceCache;
    if (required && !cache) throw Error('浏览器未提供持久音频缓存');
    const prior = await cache?.match(url);
    if (prior && !fresh) return prior;
    let response;
    try {
      response = await fetch(url, { cache: fresh ? 'no-cache' : 'default' });
    } catch (error) {
      if (prior) return prior;
      throw error;
    }
    if (!response.ok) {
      if (prior) return prior;
      throw Error('未能下载棋室语音');
    }
    if (cache) {
      try {
        await cache.put(url, response.clone());
      } catch (error) {
        if (required) throw error;
      }
    }
    return response;
  }
  function words() {
    return (vocabulary ??= readVoice('notation.json', true)
      .then((r) => r.json())
      .catch((e) => {
        vocabulary = undefined;
        throw e;
      }));
  }
  function warmWords() {
    return (vocabularyReady ??= words()
      .then((w) => readVoice(w.file))
      .then(() => true)
      .catch(() => {
        vocabularyReady = undefined;
        return false;
      }));
  }
  async function pack() {
    const [lib, bank] = await Promise.all([index(), words()]);
    if (!lib) throw Error('语音目录未就绪');
    return [
      ...new Map(
        [...lib.byId.values(), bank].map((c) => [c.file, { file: c.file, bytes: c.bytes || 0 }])
      ).values()
    ];
  }
  async function offlineInfo() {
    const [items, cache] = await Promise.all([pack(), voiceCache]);
    const keys = new Set(((await cache?.keys()) || []).map((k) => k.url));
    const downloaded = items.filter((c) => keys.has(new URL(c.file, voiceRoot).href)).length;
    return {
      total: items.length,
      bytes: items.reduce((n, c) => n + c.bytes, 0),
      downloaded,
      ready: downloaded === items.length
    };
  }
  function prepareOffline(progress) {
    if (downloading) return downloading;
    downloading = (async () => {
      await Promise.all([readVoice('index.json', true, true), readVoice('notation.json', true, true)]);
      const items = await pack();
      let cursor = 0,
        done = 0;
      progress?.(0, items.length);
      async function worker() {
        while (cursor < items.length) {
          const item = items[cursor++];
          await readVoice(item.file, false, true);
          progress?.(++done, items.length);
        }
      }
      await Promise.all(Array.from({ length: 4 }, worker));
      return { files: items.length, bytes: items.reduce((n, c) => n + c.bytes, 0) };
    })().finally(() => {
      downloading = undefined;
    });
    return downloading;
  }
  const saved = savedSettings(),
    selected = tracks.find((t) => t.id === saved.trackId) || tracks[0];
  const state = {
    music: saved.music !== false,
    voice: saved.voice !== false,
    trackId: selected.id,
    mood: selected.mood,
    volume: Number.isFinite(saved.volume) ? limit(saved.volume, 0, 1) : 0.25,
    playing: false,
    speaking: false,
    needsGesture: false,
    voiceStatus: 'idle'
  };
  const player = new Audio();
  player.preload = 'none';
  player.src = asset('music/' + selected.id + '.mp3');
  let disposed = false,
    tuneToken = 0,
    voiceToken = 0,
    fadeId = 0,
    switchTimer = 0,
    gainLevel = 0,
    context,
    gain,
    musicSource,
    endVoice,
    library;
  const bufferCache = new Map(),
    events = new AbortController(),
    signal = events.signal;
  function notify() {
    if (!disposed) onChange?.({ ...state });
  }
  function persist() {
    try {
      localStorage.setItem(
        key,
        JSON.stringify({
          music: state.music,
          voice: state.voice,
          trackId: state.trackId,
          volume: state.volume
        })
      );
    } catch {}
    notify();
  }
  function gainValue(value) {
    gainLevel = value;
    if (gain && context?.state === 'running') {
      gain.gain.value = value;
      player.volume = 1;
    } else player.volume = value;
  }
  function fade(target, ms = 220, done) {
    cancelAnimationFrame(fadeId);
    const from = gainLevel,
      start = performance.now();
    if (document.hidden || ms === 0) {
      gainValue(target);
      done?.();
      return;
    }
    function step(now) {
      const t = limit((now - start) / ms, 0, 1);
      gainValue(from + (target - from) * t * t * (3 - 2 * t));
      if (t < 1) fadeId = requestAnimationFrame(step);
      else done?.();
    }
    fadeId = requestAnimationFrame(step);
  }
  function targetVolume() {
    return state.music ? state.volume * (state.speaking ? 0.22 : 1) : 0;
  }
  async function playback(token = tuneToken) {
    if (disposed || !state.music || token !== tuneToken) return;
    try {
      const source = asset('music/' + state.trackId + '.mp3');
      if (player.getAttribute('src') !== source) {
        player.pause();
        player.src = source;
        gainValue(0);
      }
      await player.play();
      if (disposed || !state.music || token !== tuneToken) return;
      state.needsGesture = false;
      state.playing = true;
      fade(targetVolume(), 270);
      notify();
    } catch (error) {
      if (disposed || token !== tuneToken) return;
      state.needsGesture = error.name === 'NotAllowedError';
      state.playing = false;
      notify();
    }
  }
  function setMusic(on) {
    state.music = !!on;
    const token = ++tuneToken;
    if (state.music) void playback(token);
    else {
      state.needsGesture = false;
      state.playing = false;
      fade(0, 180, () => {
        if (!state.music) player.pause();
      });
    }
    persist();
  }
  function setTrack(id) {
    const next = tracks.find((t) => t.id === id);
    if (!next) return;
    clearTimeout(switchTimer);
    const prev = state.trackId,
      token = ++tuneToken;
    state.trackId = next.id;
    state.mood = next.mood;
    if (prev !== next.id) {
      const change = () => {
        if (disposed || token !== tuneToken) return;
        player.pause();
        player.src = asset('music/' + next.id + '.mp3');
        gainValue(0);
        state.playing = false;
        if (state.music) void playback(token);
        else notify();
      };
      if (state.playing && gainLevel > 0.001) {
        fade(0, 160);
        switchTimer = setTimeout(change, 165);
      } else change();
    } else if (state.music) void playback(token);
    persist();
  }
  function next() {
    const list = tracks.filter((t) => t.mood === state.mood);
    setTrack(list[(list.findIndex((t) => t.id === state.trackId) + 1) % list.length].id);
  }
  function setMood(mood) {
    const choice = tracks.find((t) => t.mood === mood);
    if (choice && mood !== state.mood) setTrack(choice.id);
  }
  function setVolume(value) {
    const volume = Number(value);
    if (!Number.isFinite(volume)) return;
    state.volume = limit(volume, 0, 1);
    fade(targetVolume(), 100);
    persist();
  }
  function audioContext() {
    if (!context) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (Context) context = new Context();
    }
    return context;
  }
  function deviceVoice() {
    const voices = window.speechSynthesis?.getVoices() || [];
    const mandarin = voices.filter(
      (v) => v.localService && /^zh[-_](CN|Hans)/i.test(v.lang) && /microsoft|微软/i.test(v.name)
    );
    return mandarin.find((v) => /xiaoxiao|晓晓/i.test(v.name)) || mandarin[0];
  }
  function index() {
    return (library ??= readVoice('index.json', true)
      .then(async (r) => {
        if (!r.ok) throw Error('Voice recordings unavailable');
        const lib = await r.json();
        return {
          byId: new Map(lib.clips.map((c) => [c.id, c])),
          byText: new Map(lib.clips.map((c) => [normalize(c.text), c]))
        };
      })
      .catch(() => {
        library = undefined;
        return null;
      }));
  }
  function prime() {
    if (disposed) return;
    try {
      const ctx = audioContext();
      if (ctx) {
        if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
        if (!musicSource) {
          gain = ctx.createGain();
          gain.gain.value = gainLevel;
          musicSource = ctx.createMediaElementSource(player);
          musicSource.connect(gain);
          gain.connect(ctx.destination);
          player.volume = 1;
        }
      }
    } catch {}
    if (state.needsGesture && state.music) void playback();
    if (state.voice) {
      deviceVoice();
      void index();
    }
  }
  document.addEventListener('pointerdown', prime, { capture: true, signal });
  document.addEventListener('keydown', prime, { capture: true, signal });
  player.addEventListener(
    'ended',
    () => {
      state.playing = false;
      if (state.music) next();
    },
    { signal }
  );
  player.addEventListener(
    'error',
    () => {
      if (disposed) return;
      state.playing = false;
      notify();
    },
    { signal }
  );

  function stopVoice() {
    ++voiceToken;
    endVoice?.();
    endVoice = undefined;
    if (state.speaking) {
      state.speaking = false;
      fade(targetVolume(), 280);
    }
    state.voiceStatus = 'idle';
    notify();
  }
  function setVoice(on) {
    state.voice = !!on;
    if (!state.voice) stopVoice();
    persist();
  }
  async function decoded(file) {
    const ctx = audioContext();
    if (!ctx) throw Error('No audio context');
    if (bufferCache.has(file)) return bufferCache.get(file);
    const item = readVoice(file).then(async (r) => {
      if (!r.ok) throw Error('Voice file unavailable');
      return ctx.decodeAudioData(await r.arrayBuffer());
    });
    bufferCache.set(file, item);
    if (bufferCache.size > 16) bufferCache.delete(bufferCache.keys().next().value);
    try {
      return await item;
    } catch (e) {
      bufferCache.delete(file);
      throw e;
    }
  }
  async function recorded(clip, token) {
    const buffer = await decoded(clip.file);
    if (token !== voiceToken || context.state !== 'running') return false;
    return new Promise((resolve) => {
      const node = context.createBufferSource();
      node.buffer = buffer;
      node.connect(context.destination);
      let finished = false;
      function finish(ok) {
        if (finished) return;
        finished = true;
        node.onended = null;
        try {
          node.stop();
        } catch {}
        node.disconnect();
        endVoice = undefined;
        resolve(ok);
      }
      endVoice = () => finish(false);
      node.onended = () => finish(true);
      node.start();
    });
  }
  function native(text, voice) {
    return new Promise((resolve) => {
      const synth = window.speechSynthesis,
        utter = new SpeechSynthesisUtterance(text);
      utter.voice = voice;
      utter.lang = voice.lang;
      utter.rate = 1.09;
      let finished = false;
      let timer = setTimeout(() => finish(false, true), 3500);
      function finish(ok, cancel = false) {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        utter.onend = utter.onerror = utter.onstart = null;
        if (cancel) synth.cancel();
        endVoice = undefined;
        resolve(ok);
      }
      endVoice = () => finish(false, true);
      utter.onstart = () => {
        clearTimeout(timer);
        timer = setTimeout(() => finish(false, true), Math.max(14000, text.length * 650));
      };
      utter.onend = () => finish(true);
      utter.onerror = () => finish(false);
      synth.speak(utter);
    });
  }
  async function fallbackLine(payload, token) {
    if (!payload?.pv?.length) return false;
    let game;
    if (payload.fen) {
      try {
        game = new Chess(payload.fen);
      } catch {
        return false;
      }
    }
    const groups = [];
    for (const [i, m] of payload.pv.slice(0, 3).entries()) {
      if (typeof m !== 'string' || !/^([a-h][1-8]){2}[qbnr]?$/.test(m)) break;
      const from = m.slice(0, 2),
        to = m.slice(2, 4),
        promotion = m[4];
      let move;
      if (game) {
        try {
          move = game.move({ from, to, promotion });
        } catch {
          break;
        }
      }
      const tokens = [['recommend', 'reply', 'continue'][i]];
      if (move?.isKingsideCastle() || move?.isQueensideCastle()) {
        tokens.push(move.isKingsideCastle() ? 'short' : 'long');
      } else {
        if (move) tokens.push('piece-' + move.piece);
        tokens.push('from', from, move?.captured ? 'capture' : 'to', to);
        if (move?.isEnPassant()) tokens.push('ep');
        if (promotion) tokens.push('promote', 'piece-' + promotion);
      }
      if (game?.isCheckmate()) tokens.push('mate');
      else if (game?.isCheck()) tokens.push('check');
      groups.push(tokens);
    }
    if (!groups.length) return false;
    const bank = await words(),
      buffer = await decoded(bank.file);
    if (token !== voiceToken || context.state !== 'running') return false;
    state.voiceStatus = 'recorded';
    notify();
    return new Promise((resolve) => {
      const nodes = [];
      let when = context.currentTime + 0.018,
        finished = false;
      function finish(ok) {
        if (finished) return;
        finished = true;
        for (const source of nodes) {
          source.onended = null;
          try {
            source.stop();
          } catch {}
          source.disconnect();
        }
        endVoice = undefined;
        resolve(ok);
      }
      endVoice = () => finish(false);
      for (const group of groups) {
        for (const token of group) {
          const part = bank.tokens[token];
          if (!part) {
            finish(false);
            return;
          }
          const node = context.createBufferSource();
          node.buffer = buffer;
          node.connect(context.destination);
          nodes.push(node);
          node.start(when, part[0], part[1]);
          when += part[1] + 0.025;
        }
        when += 0.16;
      }
      nodes.at(-1).onended = () => finish(true);
    });
  }
  async function speak(text, id, line) {
    if (disposed || !state.voice || !(text || id || line?.pv?.length)) return false;
    stopVoice();
    const token = voiceToken,
      lib = await index();
    if (token !== voiceToken || disposed) return false;
    const clip = lib?.byId.get(id) || lib?.byText.get(normalize(text));
    state.speaking = true;
    state.voiceStatus = clip ? 'recorded' : 'device';
    fade(targetVolume(), 120);
    notify();
    let success = false;
    try {
      if (clip) success = await recorded(clip, token).catch(() => false);
      if (!success && token === voiceToken) {
        const voice = deviceVoice();
        if (voice && (text || clip?.text)) {
          state.voiceStatus = 'device';
          notify();
          success = await native(text || clip?.text, voice);
        }
      }
      if (!success && token === voiceToken && line) success = await fallbackLine(line, token);
    } catch {}
    if (token === voiceToken) {
      state.speaking = false;
      state.voiceStatus = success ? 'idle' : 'unavailable';
      fade(targetVolume(), 300);
      notify();
    }
    return success;
  }
  gainValue(0);
  queueMicrotask(() => {
    if (disposed) return;
    if (state.music) void playback();
    if (state.voice) {
      void index();
      void warmWords();
    }
    notify();
  });
  return {
    get state() {
      return { ...state };
    },
    tracks,
    setMusic,
    setVoice,
    setTrack,
    setMood,
    next,
    setVolume,
    speak,
    speakLine(payload) {
      return speak(payload?.explanation || '', undefined, payload);
    },
    offlineInfo,
    prepareOffline,
    stopVoice,
    dispose() {
      disposed = true;
      ++tuneToken;
      stopVoice();
      events.abort();
      clearTimeout(switchTimer);
      cancelAnimationFrame(fadeId);
      player.pause();
      player.removeAttribute('src');
      player.load();
      try {
        musicSource?.disconnect();
        gain?.disconnect();
        if (context && context.state !== 'closed') void context.close().catch(() => {});
      } catch {}
      bufferCache.clear();
    }
  };
}
