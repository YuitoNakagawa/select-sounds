const KEYS = {
  songs: "select_sounds_songs_v1",
  playlists: "select_sounds_playlists_v1",
  activePlaylist: "select_sounds_active_playlist_v1"
};

const DB_CONFIG = {
  name: "select_sounds_audio_db",
  version: 1,
  store: "audio_files"
};

const LEGACY_ARTISTS = new Set(["ローカル保存", "ローカル保存 (IndexedDB)"]);
const LEGACY_SONG_IDS = new Set(["song-1", "song-2"]);

const $ = (id) => document.getElementById(id);
const ui = {
  searchInput: $("search-input"),
  clearSearchBtn: $("clear-search-btn"),
  searchStatus: $("search-status"),
  playlistSelect: $("playlist-select"),
  createPlaylistBtn: $("create-playlist-btn"),
  addSongBtn: $("add-song-btn"),
  fileInput: $("file-input"),
  songList: $("song-list"),
  prevBtn: $("prev-btn"),
  playBtn: $("play-btn"),
  nextBtn: $("next-btn"),
  nowPlaying: $("now-playing")
};

const audio = new Audio();
const state = {
  songs: [],
  playlists: [{ id: "pl-1", name: "お気に入り", songIds: [] }],
  activePlaylistId: "",
  queue: [],
  index: -1,
  isPlaying: false,
  isComposing: false
};
function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_CONFIG.name, DB_CONFIG.version);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(DB_CONFIG.store)) {
        db.createObjectStore(DB_CONFIG.store, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function runStore(mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_CONFIG.store, mode);
    const req = fn(tx.objectStore(DB_CONFIG.store));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const saveBlob = (id, blob) => runStore("readwrite", (s) => s.put({ id, blob }));
const getBlob = (id) => runStore("readonly", (s) => s.get(id)).then((r) => r?.blob ?? null);
const deleteBlob = (id) => runStore("readwrite", (s) => s.delete(id));

async function hydrateLocalBlobs() {
  for (const song of state.songs) {
    if (!song.isLocal) continue;
    const blob = await getBlob(song.id).catch(() => null);
    if (!blob) {
      song.src = "";
      continue;
    }
    if (song.src?.startsWith("blob:")) URL.revokeObjectURL(song.src);
    song.src = URL.createObjectURL(blob);
  }
}
function saveState() {
  try {
    const cleanSongs = state.songs.map(({ id, title, artist, src, isLocal }) => ({
      id,
      title,
      artist: artist || "",
      src: isLocal ? "" : src,
      isLocal: Boolean(isLocal)
    }));
    localStorage.setItem(KEYS.songs, JSON.stringify(cleanSongs));
    localStorage.setItem(KEYS.playlists, JSON.stringify(state.playlists));
    localStorage.setItem(KEYS.activePlaylist, state.activePlaylistId);
  } catch (err) {
    console.warn("保存に失敗:", err);
  }
}

function loadState() {
  try {
    const songs = JSON.parse(localStorage.getItem(KEYS.songs) || "[]");
    const playlists = JSON.parse(localStorage.getItem(KEYS.playlists) || "null");
    const activePl = localStorage.getItem(KEYS.activePlaylist);

    state.songs = (Array.isArray(songs) ? songs : [])
      .filter((s) => !LEGACY_SONG_IDS.has(s.id))
      .map((s) => ({
        ...s,
        artist: LEGACY_ARTISTS.has(s.artist) ? "" : (s.artist || "")
      }));

    if (Array.isArray(playlists) && playlists.length > 0) {
      state.playlists = playlists.map((pl) => ({
        ...pl,
        songIds: (pl.songIds || []).filter((id) => !LEGACY_SONG_IDS.has(id))
      }));
    }
    state.activePlaylistId = typeof activePl === "string" ? activePl : "";
  } catch (err) {
    console.warn("読み込みに失敗:", err);
    state.songs = [];
  }
}

function getFilteredSongs() {
  const kw = (ui.searchInput?.value || "").trim().toLowerCase();
  let list = state.songs;

  if (state.activePlaylistId) {
    const pl = state.playlists.find((p) => p.id === state.activePlaylistId);
    const ids = new Set(pl?.songIds || []);
    list = list.filter((s) => ids.has(s.id));
  }

  if (!kw) return list;
  return list.filter((s) =>
    `${s.title || ""} ${s.artist || ""}`.toLowerCase().includes(kw)
  );
}

function syncPlayUI(message = "") {
  const song = state.queue[state.index];
  if (ui.nowPlaying) {
    ui.nowPlaying.textContent = message
      || (song ? `再生中: ${song.title}${song.artist ? ` - ${song.artist}` : ""}` : "再生中の曲はありません");
  }
  if (ui.playBtn) {
    ui.playBtn.textContent = state.isPlaying ? "⏸" : "▶";
  }
}

async function playSong(songId) {
  const filtered = getFilteredSongs();
  state.queue = filtered.length > 0 ? filtered : state.songs;
  const idx = state.queue.findIndex((s) => s.id === songId);
  if (idx < 0) return;

  state.index = idx;
  const target = state.queue[idx];

  if (target.isLocal && !target.src) {
    const blob = await getBlob(target.id).catch(() => null);
    if (blob) target.src = URL.createObjectURL(blob);
  }

  if (!target.src) {
    state.isPlaying = false;
    syncPlayUI(`音声データが見つかりません: ${target.title}`);
    renderSongs();
    return;
  }

  audio.src = target.src;
  audio.play()
    .then(() => {
      state.isPlaying = true;
      syncPlayUI();
      renderSongs();
    })
    .catch((err) => {
      state.isPlaying = false;
      syncPlayUI(`再生できませんでした: ${target.title}`);
      renderSongs();
      console.warn("再生エラー:", err);
    });
}

function togglePlay() {
  if (!audio.src) {
    const first = getFilteredSongs()[0];
    if (first) playSong(first.id);
    return;
  }
  if (audio.paused) {
    audio.play().then(() => {
      state.isPlaying = true;
      syncPlayUI();
      renderSongs();
    }).catch(() => {});
  } else {
    audio.pause();
    state.isPlaying = false;
    syncPlayUI();
    renderSongs();
  }
}

function stepQueue(delta) {
  if (state.queue.length === 0) return;
  state.index = (state.index + delta + state.queue.length) % state.queue.length;
  playSong(state.queue[state.index].id);
}

async function removeSong(songId) {
  const song = state.songs.find((s) => s.id === songId);
  if (!song) return;

  if (song.src?.startsWith("blob:")) URL.revokeObjectURL(song.src);
  if (song.isLocal) await deleteBlob(songId).catch(() => {});

  if (state.queue[state.index]?.id === songId) {
    audio.pause();
    audio.src = "";
    state.isPlaying = false;
    state.index = -1;
    syncPlayUI();
  }

  state.songs = state.songs.filter((s) => s.id !== songId);
  state.playlists = state.playlists.map((pl) => ({
    ...pl,
    songIds: pl.songIds.filter((id) => id !== songId)
  }));

  saveState();
  state.queue = getFilteredSongs();
  renderSongs();
}

function renderPlaylists() {
  if (!ui.playlistSelect) return;
  ui.playlistSelect.innerHTML = "";

  const allOpt = document.createElement("option");
  allOpt.value = "";
  allOpt.textContent = "すべての曲";
  ui.playlistSelect.appendChild(allOpt);

  for (const pl of state.playlists) {
    const opt = document.createElement("option");
    opt.value = pl.id;
    opt.textContent = pl.name;
    ui.playlistSelect.appendChild(opt);
  }
  ui.playlistSelect.value = state.activePlaylistId;
}

function renderSongs() {
  if (!ui.songList) return;
  const kw = (ui.searchInput?.value || "").trim();
  const matched = getFilteredSongs();

  if (ui.searchStatus) {
    if (kw) {
      ui.searchStatus.textContent = `「${kw}」の検索結果：${matched.length}曲`;
    } else if (state.activePlaylistId) {
      const pl = state.playlists.find((p) => p.id === state.activePlaylistId);
      ui.searchStatus.textContent = pl ? `プレイリスト「${pl.name}」：${matched.length}曲` : "";
    } else {
      ui.searchStatus.textContent = `全曲：${matched.length}曲`;
    }
  }

  ui.songList.innerHTML = "";
  if (matched.length === 0) {
    const empty = document.createElement("li");
    empty.className = "song-item";
    empty.textContent = kw ? `「${kw}」に一致する曲が見つかりませんでした` : "表示できる曲がありません";
    ui.songList.appendChild(empty);
    return;
  }

  const currentId = state.queue[state.index]?.id;

  for (const song of matched) {
    const active = currentId === song.id && state.isPlaying;
    const li = document.createElement("li");
    li.className = `song-item${active ? " active" : ""}`;

    const meta = document.createElement("div");
    meta.className = "song-meta";
    meta.innerHTML = `<span class="song-title">${song.title}</span><span class="song-artist">${song.artist || ""}</span>`;

    const actions = document.createElement("div");
    actions.className = "song-actions";

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.textContent = "削除";
    delBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      removeSong(song.id);
    });

    const status = document.createElement("span");
    status.textContent = active ? "再生中" : "▶";

    actions.append(delBtn, status);
    li.append(meta, actions);
    li.addEventListener("click", () => playSong(song.id));
    ui.songList.appendChild(li);
  }
}
ui.searchInput?.addEventListener("compositionstart", () => { state.isComposing = true; });
ui.searchInput?.addEventListener("compositionend", () => { state.isComposing = false; renderSongs(); });
ui.searchInput?.addEventListener("input", () => { if (!state.isComposing) renderSongs(); });

ui.clearSearchBtn?.addEventListener("click", () => {
  if (!ui.searchInput) return;
  ui.searchInput.value = "";
  renderSongs();
  ui.searchInput.focus();
});

ui.playlistSelect?.addEventListener("change", (e) => {
  state.activePlaylistId = e.target.value;
  saveState();
  renderSongs();
});

ui.createPlaylistBtn?.addEventListener("click", () => {
  const name = window.prompt("新しいプレイリスト名を入力してください")?.trim();
  if (!name) return;
  const pl = { id: `pl-${Date.now()}`, name, songIds: [] };
  state.playlists.push(pl);
  state.activePlaylistId = pl.id;
  saveState();
  renderPlaylists();
  renderSongs();
});

ui.addSongBtn?.addEventListener("click", () => ui.fileInput?.click());

ui.fileInput?.addEventListener("change", async (e) => {
  const files = Array.from(e.target.files || []);
  if (files.length === 0) return;

  let firstId = null;
  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    const id = `local-${Date.now()}-${i}`;
    await saveBlob(id, file).catch((err) => console.error("保存エラー:", err));

    const song = {
      id,
      title: file.name.replace(/\.[^/.]+$/, ""),
      artist: "",
      src: URL.createObjectURL(file),
      isLocal: true
    };
    state.songs.push(song);
    if (!firstId) firstId = id;

    if (state.activePlaylistId) {
      const pl = state.playlists.find((p) => p.id === state.activePlaylistId);
      if (pl && !pl.songIds.includes(id)) pl.songIds.push(id);
    }
  }

  e.target.value = "";
  saveState();
  renderSongs();
  if (firstId) playSong(firstId);
});

ui.playBtn?.addEventListener("click", togglePlay);
ui.prevBtn?.addEventListener("click", () => stepQueue(-1));
ui.nextBtn?.addEventListener("click", () => stepQueue(1));
audio.addEventListener("ended", () => stepQueue(1));

(async function init() {
  loadState();
  saveState();
  await hydrateLocalBlobs();
  state.queue = getFilteredSongs();
  renderPlaylists();
  renderSongs();
  syncPlayUI();
})();