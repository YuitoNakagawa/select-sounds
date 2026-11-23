const songs = [];

let currentIndex = 0;
let isPlaying = false;

const audio = document.getElementById('audio-player');
const playBtn = document.getElementById('play-btn');
const prevBtn = document.getElementById('prev-btn');
const nextBtn = document.getElementById('next-btn');
const titleEl = document.getElementById('song-title');
const artistEl = document.getElementById('song-artist');

playBtn.addEventListener('click', () => {
    isPlaying = !isPlaying;

    if (isPlaying) {
        playBtn.textContent = '⏸';
        audio.play().catch(() => {
        });
    } else {
        playBtn.textContent = '▶';
        audio.pause();
    }
    updateBackground();
});

prevBtn.addEventListener('click', () => {
    currentIndex = (currentIndex - 1 + songs.length) % songs.length;
    loadSong(currentIndex);
    if (isPlaying) {
        audio.play().catch(() => {});
    }
});

nextBtn.addEventListener('click', () => {
    currentIndex = (currentIndex + 1) % songs.length;
    loadSong(currentIndex);
    if (isPlaying) {
        audio.play().catch(() => {});
    }
});