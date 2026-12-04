import * as THREE from 'three';

let curMode = "night";

export function createLighting({scene}){

    // Add exterior lights
    const exterior = createExteriorLighting();
    scene.add(exterior.ambient, exterior.sunlight);

    function toggleLightMode(mode){

        curMode = mode;

        if(mode === "day"){

            // Background
            scene.background = new THREE.Color(0xbfd8f0);
            exterior.ambient.color.setHex(0xeaf4ff);
            exterior.ambient.groundColor.setHex(0x77717a);
            exterior.ambient.intensity = 1.3;

            exterior.sunlight.intensity = 1.8;
        }
        else if(mode === "night"){

            // Background
            scene.background = new THREE.Color(0x080b1a);
            exterior.ambient.color.setHex(0x303b65);
            exterior.ambient.groundColor.setHex(0x17131f);
            exterior.ambient.intensity = 0.35;

            exterior.sunlight.intensity = 0;
        }
    };
    
    // Initial mode
    toggleLightMode("night");
    return {toggleLightMode, getMode: () => curMode};

    // Helpers ------------------------------------------------------------------------------------------------------------------------

    // Create exterior lighting
    function createExteriorLighting(){

        // Sky col, Ground col, intensity
        const ambient = new THREE.HemisphereLight(0x303b65, 0x17131f,  0.35);
        const sunlight = new THREE.DirectionalLight(0xffe2b5, 2);

        sunlight.position.set(100, 200, 80)
        return {ambient, sunlight};
    };


}