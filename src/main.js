import * as THREE from 'three';
import {DRACOLoader} from 'three/addons/loaders/DRACOLoader.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import './style.scss'

// Custom imps
import {createStreetCamera} from './cameras/streetCam.js';
import {createFreeCamera} from './cameras/freeCam.js';
import {createInteriorCamera} from './cameras/interiorCam.js';
import {createHover} from './interactions/hover.js';
import {createRaycasting} from './interactions/raycasting.js';
import {createLighting} from './lighting/lighting.js';
import {createModelManager } from './systems/modelManager.js'
import {createShuttleAnimation} from './systems/shuttleAnimation.js';
import {playSound, setHoverSound, unlockAudio} from './systems/sound.js';
import {createTransitions} from './systems/transitions.js';
import {interiors} from './world/interiors.js';
import {createSky} from './world/sky.js';

const canvas = document.querySelector("#experience-canvas")
canvas.style.touchAction = "none";

// Loading screen elements
const loadingScreen = document.querySelector('#loading-screen');
const loadingScene = document.querySelector('.loading-scene');
const loadingStatus = document.querySelector('#loading-status');
const loadingPercent = document.querySelector('#loading-percent');
const loadingBarFill = document.querySelector('#loading-bar-fill');
const startButton = document.querySelector('#start-button');

loadingScreen.style.visibility = 'visible';

// Back button
const backButton = document.querySelector('#back-button');

// Day / night toggle
const themeButton = document.querySelector('#theme-button');

// Loading progress
let experienceStarted = false;
let loadingComplete = false;
let loadingReady = false;
let displayedProgress = 0;

const LOAD_DURATION = 2;
const FINAL_PROGRESS_DURATION = 0.8;
let finalProgressStart = null;
const loadingStartTime = performance.now();
const FADE_FROM_BLACK_TIME = 0.45;

// Random progress milestones
const loadMilestones = [
    {time: 0, progress: 0},
    {time: 0.2 + Math.random() * 0.1, progress: 10 + Math.random() * 20},
    {time: 0.4 + Math.random() * 0.1, progress: 35 + Math.random() * 20},
    {time: 0.6 + Math.random() * 0.1, progress: 60 + Math.random() * 20},
    {time: 0.8 + Math.random() * 0.1, progress: 82 + Math.random() * 6},
    {time: 1, progress: 90}
];

// Stop text selection, the long-press menu and the magnifier loupe on touch screens
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
document.addEventListener("selectstart", (e) => e.preventDefault());

// MAIN VARS ------------------------------------------------------------------------------------------------------------
const sizes = {

    width: window.innerWidth,
    height: window.innerHeight
}

let street = null;
let lastFrameTime = performance.now();
let activeStructureEntrance = null;
let activeInteriorLocation = null;

// Movement vars
let isDragging = false;
let dragged = false;
const DRAG_SPEED = 0.25;
const MOBILE_DRAG_SPEED = 0.6;

// Phone control
const HOVER_HOLD = 600;
let hoverHoldUntil = 0;

// Pointer positions
let startX = 0
let lastXPos = 0;

// Locations
const locations = {
    start: 314,
    projects: 592,
    experience: 854,
    skills: 1120,
    about: 1390,
    tools_platforms: 1575,
    contact: 1605,
    more_coming: 1927
};

const loc_entrance_coords = {
    x: 61.02,
    y: 40,
    zOffset: -2.34
};

const entranceLocations = {

    // Standard buildings
    projects: getEntrancePos("projects"),
    experience: getEntrancePos("experience"),
    skills: getEntrancePos("skills"),

    // Special cases
    about: {
        x: -20.69,
        y: 33.53,
        z: -1371.03
    },

    tools_platforms: {
        x: 2.72,
        y: 29,
        z: -1573.91
    },

    contact: {
        x: 16.57,
        y: 37,
        z: -1611.75
    }
};

const socials = {
    "Github": "https://github.com/AlecTolentino",
    "Linkedin": "https://www.linkedin.com/in/alec-tolentino-bd2004",
};

// Three JS setup
const scene = new THREE.Scene()
scene.background = new THREE.Color(0xbfd8f0);

const camera = new THREE.PerspectiveCamera(68, 1, 0.1, 850);
scene.add(camera);

const lighting = createLighting({scene});

// Street cam controller
const streetCam = createStreetCamera({camera, locations, entranceLocations, 

    onNavigate: () => playSound("click"),
    onEntranceStart: (location) => {if(interiors[location]?.path) transition.fadeToBlack();},
    onEntrance: (location) => {

        if(location === "about"){

            isDragging = false;
            dragged = false;

            activeStructureEntrance = "about";
            
            interiorCam.enterPOV();
            toggleVisibleBack(true);
            return;
        }

        if(location === "tools_platforms"){

            isDragging = false;
            dragged = false;

            activeStructureEntrance = "tools_platforms"

            toggleVisibleBack(true);
            return;
        }

        activeStructureEntrance = null;
        enterInterior(location);
    }
});

const sky = createSky({scene, camera, forward: streetCam.getForwardDirection()});

// Create interior cam
const interiorCam = createInteriorCamera({camera, canvas});

// Raycasting
const raycasting = createRaycasting({camera, canvas});
const locationKeys = Object.keys(locations).sort((a,b) => b.length - a.length);

// Hover
const hover = createHover({scene, camera});

// Free camera helper
const DEV_MODE = true;
const freeCamera = DEV_MODE ?  createFreeCamera({camera, canvas,

// Synchronise street camera with the current camera position
onDisable: () => {streetCam.syncPosition();}}) : null;

// INTERACT EVENT LISTENERS ------------------------------------------------------------------------------------------------------

// Wheel scrolling
window.addEventListener("wheel", (e) => {

    e.preventDefault();
    if(streetCam.isNavigating || freeCamera?.enabled || interiorCam.isPOV || modelManager.isInside || activeStructureEntrance || !experienceStarted) return;
    streetCam.scroll(e.deltaY);

}, {passive:false});

// Immediate Mouse/touch click
window.addEventListener("pointerdown", (e) => {

    if(streetCam.isNavigating || freeCamera?.enabled || interiorCam.isPOV || modelManager.isInside || activeStructureEntrance || !experienceStarted) return;

    dragged = false
    isDragging = true;

    startX = e.clientX;
    lastXPos = e.clientX;
});

// Mouse move
window.addEventListener("pointermove", (e) => {

    if(!experienceStarted){
        hover.setHovered(null);
        document.body.style.cursor = "default";
        return;
    }

    // Hover detection
    if(street && !isDragging && !streetCam.isNavigating && !freeCamera?.enabled && e.pointerType !== "touch"){

        const target = raycasting.detectHover(e, isRaycastAllowed);

        // Update hovered object
        hover.setHovered(target);
        document.body.style.cursor = target ? "pointer" : "default";
    }

    // Prevent unnecessary movement
    if(streetCam.isNavigating || freeCamera?.enabled || interiorCam.isPOV || modelManager.isInside || activeStructureEntrance || !isDragging) return;

    // Finger movement threshold
    const threshold = e.pointerType === "touch" ? 10 : 3;
    if(Math.abs(e.clientX - startX) > threshold) dragged =  true;

    const delta = lastXPos - e.clientX;
    const speed = e.pointerType === "touch" ? MOBILE_DRAG_SPEED : DRAG_SPEED;

    streetCam.drag(delta * speed);
    lastXPos = e.clientX;
});

// Immediate Mouse/touch release
window.addEventListener("pointerup", (e) => {

    if(!experienceStarted) return;

    isDragging = false;

    // None interior scene handling
    if(interiorCam.isPOV || activeStructureEntrance){
        
        const target = raycasting.detectHover(e, isRaycastAllowed);
        if(target) console.log("Clicked interior: ", target.name);

        return;
    }

    // Ignore invalid interactions
    if(!street || dragged || streetCam.isNavigating || freeCamera?.enabled || modelManager.isInside ) return;
    const target = raycasting.detectHover(e, isRaycastAllowed);

    if(e.pointerType === "touch"){

        setHoverSound(false);
        hover.setHovered(target);
        setHoverSound(true);
    }

    if(!target) return;

    const name = target.name.toLowerCase();
    const loc = locationKeys.find(k => name.startsWith(k));

    if(!loc) return;

    if(e.pointerType === "touch"){

        hoverHoldUntil = performance.now() + HOVER_HOLD;
        navTo(loc);
    }
    else{

        hover.setHovered(null);
        navTo(loc);
    }
});

// Drag reset for touch
window.addEventListener("pointercancel", () => {

    isDragging = false;
    dragged = false;
});

// Arrow keys
window.addEventListener("keydown", (e) => {

    // Prevent unnecessary movement
    if(streetCam.isNavigating || freeCamera?.enabled || interiorCam.isPOV || modelManager.isInside || activeStructureEntrance || !experienceStarted) return;

    if(e.key === "ArrowRight") streetCam.moveBy(1);
    if(e.key === "ArrowLeft") streetCam.moveBy(-1);

}, {passive:false});

// Day night listener
themeButton.addEventListener("click", () => {

    // Get current mode and switch
    const isNight = lighting.getMode() === "night";
    const newMode = isNight ? "day" : "night";

    const background = activeInteriorLocation ? interiors[activeInteriorLocation].background[newMode] : null;
    lighting.toggleLightMode(newMode, background);

    // Update icon
    themeButton.classList.toggle("night", newMode === "night");
    themeButton.setAttribute("aria-label", newMode === "night" ? "Switch to day mode" : "Switch to night mode");

    playSound("click");
});

// Set intial button to current mode
themeButton.classList.toggle('night', lighting.getMode() === "night");

// Prevent uncessary itnreactions
themeButton.addEventListener('pointerdown', (e) => e.stopPropagation());
themeButton.addEventListener('pointerup', (e) => e.stopPropagation());

// Return to street
backButton.addEventListener('click', async (e) => {

    e.stopPropagation();
    if(!backButton.classList.contains('visible') || transition.isTransitioning || streetCam.isNavigating || freeCamera?.enabled) return;

    playSound("click");

    if(activeStructureEntrance){

        const location = activeStructureEntrance;
        toggleVisibleBack(false);

        // Disable pov
        if(location === "about") interiorCam.exit();

        await streetCam.returnFromEntrance();
        activeStructureEntrance = null;
        
        isDragging = false;
        dragged = false;

        document.body.style.cursor = "default";
        return;
    }

    await transition.run(async () => {

        // Disable interior cam
        interiorCam.exit();

        // Restore exterior background while screen is black
        activeInteriorLocation = null;
        lighting.setExteriorBackground(0);

        // Remove interior, restore street
        modelManager.exitInterior();
        sky.setVisibility(true, lighting.getMode() === "night", true);

        // Restore street interaction
        hover.setActiveModel(street);
        raycasting.registerModel(street);

        // Reset street cam
        streetCam.setAtEntrance(false);

        // Reset pointer state
        isDragging = false;
        dragged = false;

        // Reset cursor
        document.body.style.cursor = "default";

        // Hide button
        toggleVisibleBack(false);
    });
});

// Prevent button clicks from triggering street interactions
backButton.addEventListener('pointerdown', (e) => e.stopPropagation());
backButton.addEventListener('pointerup', (e) => e.stopPropagation());


// VISUALS ----------------------------------------------------------------------------------------------------

const renderer = new THREE.WebGLRenderer({canvas, antialias: true, logarithmicDepthBuffer: true});

// Resize display port
function resize() {

    const rect = canvas.getBoundingClientRect();

    sizes.width = rect.width;
    sizes.height = rect.height;

    camera.aspect = sizes.width / sizes.height;
    camera.updateProjectionMatrix();

    // Cap the pixel ratio
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(sizes.width, sizes.height, false);
};

resize();
window.addEventListener("resize", resize);
window.visualViewport?.addEventListener("resize", resize);

// Loaders -----------------------------------------------------------------------------------------------------------------------

const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath("/draco/");

const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(dracoLoader);

// Model manager
const modelManager = createModelManager({scene, gltfLoader});

// Scene transition
const transition = createTransitions({duration: FADE_FROM_BLACK_TIME});

// Street  visuals etc ----------------------------------------------------------------------------------------------------------------------

gltfLoader.load('/world_models/Main_street.glb', (gltf) => {

    gltf.scene.updateMatrixWorld(true);

    // Hide hitboxes
    gltf.scene.traverse((obj) => {
        if (obj.isMesh && obj.name.includes("_Hitbox")) {
            obj.visible = false;
        }
    });

    const roadBox = new THREE.Box3();
    let foundRoad = false;

    gltf.scene.traverse((obj) => {
        if(obj.name.includes("Road_") && !obj.name.includes("Road_Paint")){

            const box = new THREE.Box3().setFromObject(obj);
            roadBox.union(box);
            foundRoad = true;
        }
    });

    if(!foundRoad){
        console.error("No found road");
        return;
    }
    const roadLen = roadBox.max.z - roadBox.min.z;
    streetCam.setModelBounds(roadBox.min.z, roadBox.max.z);

    street = createLoop(gltf.scene, roadLen);
    //street = gltf.scene;

    // Register clickable objects
    raycasting.registerModel(street);

    // Register street with model manager
    modelManager.setStreet(street);

    // Register street hover interactions
    hover.setStreet(street);
    loadingComplete = true;

}, (_) => {


}, (error) => {

    console.error('Failed to load main street', error);
    loadingStatus.textContent = 'LOADING FAILED';

});

// Start experience when button is clicked
startButton.addEventListener('click', () => {

    if (!loadingReady || startButton.disabled) return;
    experienceStarted = true;

    unlockAudio().then(() => playSound('click'));
    loadingScreen.classList.add('hidden');
});

// Render objects
function render() {

    // Time since last frame
    const now = performance.now();
    const dt = Math.min((now - lastFrameTime) / 1000, 0.05);

    updateLoadingScreen(dt);
    lastFrameTime = now;

    if(freeCamera?.enabled){

        freeCamera.update(dt);
    }
    else{

        // Update street camera movement
        streetCam.update(dt);
    }

    // Interior cam management
    if(modelManager.isInside) interiorCam.update(dt);

    sky.update(performance.now() / 1000, dt);
    sky.setVisibility(!modelManager.isInside, lighting.getMode() === "night");

    // Update hover animations and particles
    const hoverBlocked = (streetCam.isNavigating && performance.now() > hoverHoldUntil) || (isDragging && dragged) || freeCamera?.enabled;
    hover.update(hoverBlocked || !experienceStarted);

    renderer.render(scene, camera);
    requestAnimationFrame(render);
};

// Loading screen visuals -----------------------------------------------------------------------------------------------------------------

// Update loading screen
function updateLoadingScreen(dt){

    const elapsed = (performance.now() - loadingStartTime) / 1000;
    const timeProgress = Math.min(elapsed / LOAD_DURATION, 1);

    // Find current random progress milestones
    let targetProgress = 90;

    if(timeProgress < 1){

        let i = loadMilestones.findIndex((milestone, index) =>
            index < loadMilestones.length - 1 &&
            timeProgress >= milestone.time &&
            timeProgress < loadMilestones[index + 1].time
        );

        i = Math.max(0, i);

        const current = loadMilestones[i];
        const next = loadMilestones[i + 1];

        // Interpolate smoothly between milestones
        const t = (timeProgress - current.time) / (next.time - current.time);
        const eased = t * t * (3 - 2 * t);

        targetProgress = THREE.MathUtils.lerp(current.progress, next.progress, eased);
    }

    // Update progress until 90%
    if(finalProgressStart === null) displayedProgress = targetProgress;
    
    // Wait until duration and model loading are both complete
    if(loadingComplete && timeProgress >= 1 && finalProgressStart === null){

        finalProgressStart = performance.now();
        loadingStatus.textContent = 'FINALISING EXPERIENCE';
    }

    // Animate final 90–100%
    if(finalProgressStart !== null){

        const finalElapsed = (performance.now() - finalProgressStart) / 1000;
        const finalT = Math.min(finalElapsed / FINAL_PROGRESS_DURATION, 1);

        // Ease smoothly into 100%
        const eased = 1 - Math.pow(1 - finalT, 3);

        displayedProgress = THREE.MathUtils.lerp(90, 100, eased);

        if(finalT >= 1 && !loadingReady){

            loadingReady = true;
            displayedProgress = 100;

            loadingStatus.textContent = 'EXPERIENCE READY';

            startButton.disabled = false;
            loadingScreen.classList.add('ready');
            startButton.style.visibility = 'visible';
        }
    }

    // Update progress bar and percentage
    const progress = Math.floor(displayedProgress);

    loadingBarFill.style.width = `${progress}%`;
    loadingPercent.textContent = `${progress}%`;
};

const LOADING_ROTATION = 8;
const LOADING_PERSPECTIVE = 700;

// Spatial loading screen effect
loadingScreen.addEventListener('pointermove', (e) => {
    if (loadingScreen.classList.contains('ready')) return;

    const x = (e.clientX / window.innerWidth - 0.5) * 2;
    const y = (e.clientY / window.innerHeight - 0.5) * 2;

    loadingScene.style.transform = `perspective(${LOADING_PERSPECTIVE}px) rotateX(${-y * LOADING_ROTATION}deg) rotateY(${x * LOADING_ROTATION}deg)`;
});

// Reset when pointer leaves
loadingScreen.addEventListener('pointerleave', () => {loadingScene.style.transform = `perspective(${LOADING_PERSPECTIVE}px) rotateX(0deg) rotateY(0deg)`;});

render();
createShuttleAnimation();

// Gets entrance positions
function getEntrancePos(location){

    return {
        x: loc_entrance_coords.x,
        y: loc_entrance_coords.y,
        z: -locations[location] + loc_entrance_coords.zOffset
    }
};

// HELPERS ------------------------------------------------------------------------------------------------------------

// Create looping street
function createLoop(model, repeatDistance){

    const group = new THREE.Group();

    // Before, og, after
    const offsets = [repeatDistance, 0, -repeatDistance];
    offsets.forEach(offset => {

        const copy = offset === 0 ? model : model.clone(true);
        const section = new THREE.Group();

        section.position.z = offset;
        section.add(copy);

        group.add(section);
    });

    return group;
};

// Move camera to locations
window.navTo = function(location){

    if(freeCamera?.enabled){
        console.warn("Disable free camera before using navTo.");
        return;
    }

    streetCam.navigateTo(location);
};

// Enter interior
async function enterInterior(location){

    const interiorConfig = interiors[location];
    if(!interiorConfig || modelManager.isInside) return;

    try{

        // Load and display interior
        const interior = await modelManager.enterInterior(location, interiorConfig.path);
        activeInteriorLocation = location;
        lighting.setBackground(interiorConfig.background[lighting.getMode()], 0);

        // Register interior interactions without particles
        hover.registerModel(interior, {particles: false});
        hover.setActiveModel(interior);

        // Switch raycasting to interior
        raycasting.registerModel(interior);

        // Apply interior camera settings
        if(interiorConfig.camera.type === 'fixed'){
            interiorCam.enterFixed(interiorConfig.camera);
        }
        else{

            interiorCam.enter(interiorConfig.camera);
        }

        // Reveal interior
        await transition.fadeFromBlack();
        toggleVisibleBack(true);

        console.log('Entered interior:', location);
    }
    catch(error){
        console.error('Failed to enter interior:', error);

        activeInteriorLocation = null;
        lighting.setExteriorBackground(0);

        await transition.fadeFromBlack();
    }
};

// Check if can raycast object
function isRaycastAllowed(target){

    if(!target) return false;

    const name = target.name.toLowerCase();
    const isInterior = target.userData.isInteriorInteractable;

    // If inside LOADED interior allow interactable
    if(modelManager.isInside) return true;

    // Sushi and restaurant interior interaction
    if(activeStructureEntrance) return isInterior;

    // On streeet interior unavailable
    if(isInterior) return false;

    return true;
};

// Show / hide back button
function toggleVisibleBack(visible){
    backButton.classList.toggle('visible', visible);
};

// Enable / disable theme button
function setThemeButtonEnabled(enabled){
    themeButton.disabled = !enabled;
    themeButton.style.pointerEvents = enabled ? 'auto' : 'none';
};

// Handle mobile button press animations
if(window.matchMedia("(max-width: 600px)").matches){

    [backButton, themeButton].forEach(button => {

        let resetTimeout;
        button.addEventListener("pointerdown", () => {clearTimeout(resetTimeout);button.classList.add("pressed");});
        const reset = () => {resetTimeout = setTimeout(() => button.classList.remove("pressed"), 250);};

        button.addEventListener("pointerup", reset);
        button.addEventListener("pointercancel", reset);
        button.addEventListener("pointerleave", reset);
    });
};

// Cam position helper  -------------------------------------------------------------------------------------
const DEBUC_CAM = true;

if(DEBUC_CAM){

    setInterval(() => {

        if(!freeCamera?.enabled) return;

        console.log({

            x: Number(camera.position.x.toFixed(2)),
            y: Number(camera.position.y.toFixed(2)),
            z: Number(camera.position.z.toFixed(2)),
            rotationX: Number(THREE.MathUtils.radToDeg(camera.rotation.x).toFixed(2)),
            rotationY: Number(THREE.MathUtils.radToDeg(camera.rotation.y).toFixed(2)),
            rotationZ: Number(THREE.MathUtils.radToDeg(camera.rotation.z).toFixed(2))

        });

    }, 3000);
}




// 7:29:12,
// 7:40: 12 socials
// 7:56;00 fonts
