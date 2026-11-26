const API_BASE = "http://localhost:8080/api";

let playlists = [];
let activePlaylistId = null; 
let currentQueue = [...allSongs];
let currentIndex = 0;
let isPlaying = false;

const audio = document.getElementById("audio-player");
const playBtn = document.getElementById("play-btn");
const prevBtn = document.getElementById("prev-btn");
const nextBtn = document.getElementById("next-btn");
const deleteBtn = document.getElementById("delete-btn");
const homeBtn = document.getElementById("home-btn");
const searchInput = document.getElementById("search-input");
const titleEl = document.getElementById("song-title");
const artistEl = document.getElementById("song-artist");
const fileInput = document.getElementById("audio-file-input");

const playlistNameInput = document.getElementById("playlist-name-input");
const createPlaylistBtn = document.getElementById("create-playlist-btn");
const playlistListEl = document.getElementById("playlist-list");
const playlistSelectEl = document.getElementById("playlist-select");
const addCurrentToPlaylistBtn = document.getElementById("add-current-to-playlist-btn");
const currentPlaylistHeadingEl = document.getElementById("current-playlist-heading");
const songListEl = document.getElementById("song-list");

async function fetchInitialData() {
    try {
        const [songsRes, playlistsRes] = await Promise.all([
            fetch(`${API_BASE}/songs`),
            fetch(`${API_BASE}/playlists`)
        ]);
        if (songsRes.ok) {
            const serverSongs = await songsRes.json();
            if (Array.isArray(serverSongs) && serverSongs.length > 0) {
                allSongs = serverSongs;
            }
        }
        if (playlistsRes.ok) {
            const serverPlaylists = await playlistsRes.json();
            if (Array.isArray(serverPlaylists)) {
                playlists = serverPlaylists;
            }
        }
    } catch (_) {
    }

    refreshQueue();
    renderPlaylists();
    renderPlaylistSelect();
    if (currentQueue.length > 0) {
        loadSong(0);
    }
}

function getVisibleSongs() {
    const keyword = searchInput.value.trim().toLowerCase();
    let base = allSongs;

    if (activePlaylistId) {
        const target = playlists.find((pl) => pl.id === activePlaylistId);
        const ids = target ? target.songIds : [];
        base = allSongs.filter((s) => ids.includes(s.id));
    }

    if (!keyword) return base;
    return base.filter(
        (s) =>
            s.title.toLowerCase().includes(keyword) ||
            s.artist.toLowerCase().includes(keyword)
    );
}
    if (keepCurrentSong && currentSong) {
        const foundIdx = currentQueue.findIndex((s) => s.id === currentSong.id);
        currentIndex = foundIdx >= 0 ? foundIdx : 0;
    } else {
        currentIndex = 0;
    }

    loadSong(currentIndex);
    renderSongList();
function loadSong(index) {
    const song = currentQueue[index];
    if (!song) return;
    currentIndex = index;
    titleEl.textContent = song.title;
    artistEl.textContent = song.artist;
    audio.src = song.src;
    renderSongList();
}

function updateBackground() {
    if (isPlaying) {
        document.body.style.background = "linear-gradient(135deg, #0f2027 0%, #203a43 50%, #2c5364 100%)";
    } else {
        document.body.style.background = "linear-gradient(135deg, #1e1e2f 0%, #2b1055 50%, #7597de 100%)";
    }
    document.body.style.backgroundAttachment = "fixed";
}

function renderPlaylists() {
    playlistListEl.innerHTML = "";

    const allBtn = document.createElement("button");
    allBtn.type = "button";
    allBtn.className = `playlist-chip ${activePlaylistId === null ? "active" : ""}`;
    allBtn.textContent = "すべての曲";
    allBtn.addEventListener("click", () => {
        activePlaylistId = null;
        currentPlaylistHeadingEl.textContent = "すべての曲";
        renderPlaylists();
        refreshQueue(false);
    });
    playlistListEl.appendChild(allBtn);

    playlists.forEach((pl) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `playlist-chip ${activePlaylistId === pl.id ? "active" : ""}`;
        btn.textContent = `${pl.name} (${pl.songIds.length})`;
        btn.addEventListener("click", () => {
            activePlaylistId = pl.id;
            currentPlaylistHeadingEl.textContent = `プレイリスト: ${pl.name}`;
            renderPlaylists();
            refreshQueue(false);
        });
        playlistListEl.appendChild(btn);
    });
}
function renderSongList() {
    songListEl.innerHTML = "";
    if (currentQueue.length === 0) {
        const empty = document.createElement("li");
        empty.className = "song-item";
        empty.textContent = "表示できる曲がありません";
        songListEl.appendChild(empty);
        return;
    }

    currentQueue.forEach((song, idx) => {
        const li = document.createElement("li");
        li.className = `song-item ${idx === currentIndex ? "playing" : ""}`;
        li.innerHTML = `
            <div class="song-item-meta">
                <span>${song.title}</span>
                <span class="song-item-artist">${song.artist}</span>
            </div>
            <span>${idx === currentIndex && isPlaying ? "⏸" : "▶"}</span>
        `;
        li.addEventListener("click", () => {
            loadSong(idx);
            isPlaying = true;
            playBtn.textContent = "⏸";
            updateBackground();
            audio.play().catch(() => {});
        });
        songListEl.appendChild(li);
    });
}

createPlaylistBtn.addEventListener("click", async () => {
    const name = playlistNameInput.value.trim();
    if (!name) return;

    let created = {
        id: `pl-${Date.now()}`,
        name,
        songIds: []
    };

    try {
        const res = await fetch(`${API_BASE}/playlists`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name })
        });
        if (res.ok) {
            created = await res.json();
        }
    } catch (_) {
    }

    playlists.push(created);
    playlistNameInput.value = "";
    renderPlaylists();
    renderPlaylistSelect();
});

addCurrentToPlaylistBtn.addEventListener("click", async () => {
    const playlistId = playlistSelectEl.value;
    const currentSong = currentQueue[currentIndex];
    if (!playlistId || !currentSong) return;

    const target = playlists.find((pl) => pl.id === playlistId);
    if (!target) return;

    if (!target.songIds.includes(currentSong.id)) {
        target.songIds.push(currentSong.id);
        try {
            await fetch(`${API_BASE}/playlists/${encodeURIComponent(playlistId)}/songs/${encodeURIComponent(currentSong.id)}`, {
                method: "POST"
            });
        } catch (_) {
        }
        renderPlaylists();
        if (activePlaylistId === playlistId) {
            refreshQueue(true);
        }
    }
});

playBtn.addEventListener("click", () => {
    if (currentQueue.length === 0) return;
    isPlaying = !isPlaying;

    if (isPlaying) {
        playBtn.textContent = "⏸";
        audio.play().catch(() => {});
    } else {
        playBtn.textContent = "▶";
        audio.pause();
    }
    updateBackground();
    renderSongList();
});
searchInput.addEventListener("input", () => {
    refreshQueue(false);
});