import { Howl, Howler } from "howler";

const soundFiles = {
    hover: '/Assets/Audio/hover.mp3',
    zoom: '/Assets/Audio/whoosh.mp3',
    click: '/Assets/Audio/bubble_click.mp3',
    background: []
};

const sounds = {};
let hoverSoundEnabled = true;
let currentSongIndex = null;

Howler.autoUnlock = true;
Howler.autoSuspend = false;

// Load sound effects
Object.entries(soundFiles).forEach(([name, path]) => {

    if(name === 'background' || !path) return;
    const sound = new Howl({src: [path],preload: true});

    sound.on('playerror', (id) => {
        sound.once('unlock', () => sound.play(id));
    });

    sounds[name] = sound;
});

// Load background music playlist
const backgroundMusic = soundFiles.background.map(path => new Howl({src: [path],preload: true}));

// Automatically rotate through background music
backgroundMusic.forEach((song, index) => {

    song.on('end', () => {
        if(currentSongIndex === index)playBackgroundMusic(currentSongIndex + 1);
    });

    song.on('playerror', (id) => {
        song.once('unlock', () => song.play(id));
    });
});

// Play a specific background song
export function playBackgroundMusic(index){

    if(!backgroundMusic.length) return;
    const nextIndex = (index + backgroundMusic.length) % backgroundMusic.length;

    if(currentSongIndex !== null) backgroundMusic[currentSongIndex].stop();

    currentSongIndex = nextIndex;
    backgroundMusic[currentSongIndex].play();
};

// Start background music
export function startBackgroundMusic(){
    if(currentSongIndex === null && backgroundMusic.length) playBackgroundMusic(0);
};

// Sound effects
export function playSound(name){
    if(name === 'hover' && !hoverSoundEnabled) return;

    const sound = sounds[name];
    if(!sound) return;

    sound.play();
};

export function setHoverSound(enabled){
    hoverSoundEnabled = enabled;
};