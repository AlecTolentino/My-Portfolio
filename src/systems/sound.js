import {Howl, Howler} from "howler"; 

const soundFiles = {
    hover: '/Assets/Audio/hover.mp3',
    zoom: '/Assets/Audio/whoosh.mp3',
    click: '/Assets/Audio/bubble_click.mp3'
};

const sounds = {};
let hoverSoundEnabled = true;

// Enable howler mobile audio unlock
Howler.autoUnlock = true;

// Load  sounds immediately
Object.entries(soundFiles).forEach(([name, path]) => {

    sounds[name] = new Howl({
        src: [path],
        preload: true,
        html5: true
    });
});

// Unlock audio during  user interaction
export function unlockAudio(){
    if(Howler.ctx?.state === 'suspended'){
        return Howler.ctx.resume().catch(() => {});
    }

    return Promise.resolve();
};

// Play sound
export function playSound(name){
    if(name === 'hover' && !hoverSoundEnabled) return;

    const sound = sounds[name];

    // Sound not found
    if(!sound) {
        console.warn(`Sound not found: ${name}`);
        return;
    }

    sound.play();
};

// Setter
export function setHoverSound(enabled){
    hoverSoundEnabled = enabled;
};
