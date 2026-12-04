import * as THREE from 'three';
import gsap from 'gsap';

let curMode = "night";

export function createLighting({scene}){

    // Add exterior lights
    const exterior = createExteriorLighting();
    scene.add(exterior.ambient, exterior.sunlight);

    // Initial background
    scene.background = new THREE.Color(0x080b1a);

    function toggleLightMode(mode){

        curMode = mode;

        const isDay = mode === "day";
        const duration = 1.5;
        const ease = "power2.inOut";

        // Background transition
        const backgroundColour = new THREE.Color(isDay ? 0xbfd8f0 : 0x080b1a);
        gsap.to(scene.background, {r: backgroundColour.r, g: backgroundColour.g, b: backgroundColour.b,duration, ease, overwrite: "auto"});

        // Ambient sky + ground col transition
        const ambientColour = new THREE.Color(isDay ? 0xeaf4ff : 0x303b65);
        const groundColour = new THREE.Color(isDay ? 0x77717a : 0x17131f);

        gsap.to(exterior.ambient.color, {r: ambientColour.r, g: ambientColour.g, b: ambientColour.b, duration, ease, overwrite: "auto"});
        gsap.to(exterior.ambient.groundColor, {r: groundColour.r, g: groundColour.g, b: groundColour.b, duration, ease, overwrite: "auto"});

        // Ambient + sun light intensity transtiion
        gsap.to(exterior.ambient, {intensity: isDay ? 1.3 : 0.35, duration, ease, overwrite: "auto"});
        gsap.to(exterior.sunlight, {intensity: isDay ? 1.8 : 0, duration, ease, overwrite: "auto"});

    };
    
    // Default mode
    toggleLightMode("night");
    return {toggleLightMode, getMode: () => curMode};

    // Helpers ------------------------------------------------------------------------------------------------------------------------

    // Create exterior lighting
    function createExteriorLighting(){

        // Sky col, Ground col, intensity
        const ambient = new THREE.HemisphereLight(0x303b65, 0x17131f,  0.35);
        const sunlight = new THREE.DirectionalLight(0xffe2b5, 0);

        sunlight.position.set(100, 200, 80)
        return {ambient, sunlight};
    };


}