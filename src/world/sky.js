import * as THREE from 'three';

const STAR_COUNT = 2400;
const STAR_RADIUS =  20000; 
const STAR_FORWARD_OFFSET = STAR_RADIUS;

// Starfield sections
const SECTION_COUNT = 4;
const SECTION_LENGTH = STAR_RADIUS;
const STARS_PER_SECTION = Math.floor(STAR_COUNT / SECTION_COUNT);
const RECYCLE_THRESHOLD = 0.5;
const STAR_SPREAD_LENGTH = SECTION_LENGTH * 2;

// Sky move between copies
const TELEPORT_FACTOR = 12;
const MIN_TELEPORT_STEP = 40;

const HORIZON_FADE = 0.1;
const CLUSTER = 0.1;
const MAX_POINT_SIZE = 8;
const MIN_POINT_SIZE = 2;

// RADIUS x DRIFT ERROR needs to be above  street len

const clusterNormal = new THREE.Vector3(0.35, 0.85, 0.4).normalize();
const clusterAxisA = new THREE.Vector3(1, 0, 0).cross(clusterNormal).normalize();
const clusterAxisB = clusterNormal.clone().cross(clusterAxisA).normalize();

export function createSky({scene, camera, forward}){

    const starField = createStarField(scene, camera, forward);

    // Stars past camera
    const neededFar = (STAR_RADIUS * 2 + SECTION_LENGTH * 2) * 1.05;

    if(camera.far < neededFar){
        
        camera.far = neededFar;
        camera.updateProjectionMatrix();
    }

    // Called every frame 
    function update(elapsedTime){
        starField.update(elapsedTime);
    };

    // Stars only show at night
    function setVisibility(isExterior, isNight){
        starField.group.visible = isExterior && isNight;
    };

    return {update, setVisibility, group: starField.group};
};

// Helpers ---------------------------------------------------------------------------------------------------------------

// Create stars
function createStarField(scene, camera, forward){

    const group = new THREE.Group();
    group.name = "StarField";
    scene.add(group);

    const material = createStarMaterial();
    const sections = [];

    // Create starfield sections
    for(let i = 0; i < SECTION_COUNT; i++){

        const section = new THREE.Group();
        section.position.z = (i - 1.5) * SECTION_LENGTH;

        const geometry = createStarGeometry(STARS_PER_SECTION, forward);
        const points = new THREE.Points(geometry, material);

        points.frustumCulled = false;
        section.add(points);

        group.add(section);
        sections.push(section);
    }

    const camPos = new THREE.Vector3();
    const lastCamPos = new THREE.Vector3();
    const jump = new THREE.Vector3();

    let hasCamPos = false;
    let travelStep = 0;
    let teleportStreak = 0;

    function update(elapsedTime){

        material.uniforms.uTime.value = elapsedTime;
        camera.getWorldPosition(camPos);

        if(!hasCamPos){

            group.position.copy(camPos);
            lastCamPos.copy(camPos);
            hasCamPos = true;

            return;
        }

        // Jump to next street copy
        jump.copy(camPos).sub(lastCamPos);
        const teleportDist = Math.max(MIN_TELEPORT_STEP, travelStep * TELEPORT_FACTOR);

        if(jump.length() > teleportDist && teleportStreak < 2){

            group.position.add(jump);
            teleportStreak++;
        }
        else{

            teleportStreak = 0;
            travelStep += (jump.length() - travelStep) * 0.15;
            recycleSections();
        }

        lastCamPos.copy(camPos);
    };

    // Recycle sections behind the camera
    function recycleSections(){

        const cameraLocalZ = camPos.z - group.position.z;
        const threshold = SECTION_LENGTH * RECYCLE_THRESHOLD;

        sections.sort((a, b) => a.position.z - b.position.z);

        // Moving towards negative Z
        while(cameraLocalZ < sections[1].position.z - threshold){

            sections[3].position.z = sections[0].position.z - SECTION_LENGTH;
            sections.sort((a, b) => a.position.z - b.position.z);
        }

        // Moving towards positive Z
        while(cameraLocalZ > sections[2].position.z + threshold){

            sections[0].position.z = sections[3].position.z + SECTION_LENGTH;
            sections.sort((a, b) => a.position.z - b.position.z);
        }
    };

    return {group, update};
};

// Set star placement
function createStarGeometry(count, forward){

    const positions = new Float32Array(count * 3);
    const colours = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const speeds = new Float32Array(count);
    const sizes = new Float32Array(count);
    const brightness = new Float32Array(count);

    const direction = new THREE.Vector3();
    const colour = new THREE.Color();

    let i = 0;

    // Keep generating until the section has enough stars
    while(i < count){

        // Clump stars
        if(Math.random() < CLUSTER){

            direction.copy(clusterStars());
            if(direction.y < HORIZON_FADE) direction.copy(spreadStars());
        }
        else{
            direction.copy(spreadStars());
        }

        // Random position within section
        const z = (Math.random() - 0.5) * STAR_SPREAD_LENGTH;

        // Position stars further forward
        const x = direction.x * STAR_RADIUS + forward.x * STAR_FORWARD_OFFSET;
        const y = direction.y * STAR_RADIUS + forward.y * STAR_FORWARD_OFFSET;
        const starZ = z + forward.z * STAR_FORWARD_OFFSET;

        // Store position
        positions[i * 3 + 0] = x;
        positions[i * 3 + 1] = y;
        positions[i * 3 + 2] = starZ;

        // Make some stars big
        const magnitude = Math.pow(Math.random(), 2.6);
        sizes[i] = THREE.MathUtils.lerp(MIN_POINT_SIZE, MAX_POINT_SIZE, magnitude);
        brightness[i] = THREE.MathUtils.lerp(0.5, 1, magnitude) * smoothstep(0, HORIZON_FADE, direction.y);

        // Random start + speed twinkle
        phases[i] = Math.random() * Math.PI * 2;
        speeds[i] = 0.6 + Math.random() * 1.9;

        // Create colour and store
        colour.copy(randomStarColour());
        colours[i * 3 + 0] = colour.r;
        colours[i * 3 + 1] = colour.g;
        colours[i * 3 + 2] = colour.b;

        i++;
    }

    const geometry = new THREE.BufferGeometry();

    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("aColour", new THREE.BufferAttribute(colours, 3));
    geometry.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
    geometry.setAttribute("aSpeed", new THREE.BufferAttribute(speeds, 1));
    geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute("aBrightness", new THREE.BufferAttribute(brightness, 1));

    return geometry;
};

// Spread stars
function spreadStars(){
    const y = Math.random();
    const radius = Math.sqrt(1 - y * y);
    const angle = Math.random() * Math.PI * 2;

    return new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
};

// Cluster stars
function clusterStars(){

    const angle = Math.random() * Math.PI * 2;
    const spread = (Math.random() + Math.random() + Math.random() - 1.5) * 0.28;

    return new THREE.Vector3()
        .addScaledVector(clusterAxisA, Math.cos(angle))
        .addScaledVector(clusterAxisB, Math.sin(angle))
        .addScaledVector(clusterNormal, spread)
        .normalize()
};

// Random star colour
function randomStarColour(){

    const roll = Math.random();
    const colour = new THREE.Color();

    if(roll < 0.2) colour.setRGB(1.0, 0.86, 0.7);
    else if(roll < 0.55) colour.setRGB(0.78, 0.88, 1.0);
    else colour.setRGB(1, 1, 1);

    return colour;
};

// Star material --
function createStarMaterial(){
    return new THREE.ShaderMaterial({
        uniforms: {
            uTime: {value: 0},
            uPixelRatio: {value: Math.min(window.devicePixelRatio || 1, 2)}
        },

        vertexShader: `
            #include <common>
            #include <logdepthbuf_pars_vertex>

            uniform float uTime;
            uniform float uPixelRatio;

            attribute vec3 aColour;
            attribute float aPhase;
            attribute float aSpeed;
            attribute float aSize;
            attribute float aBrightness;

            varying vec3 vColour;
            varying float vBrightness;

            void main(){

                float t = uTime * aSpeed + aPhase;
                float twinkle = 0.55 + 0.3 * sin(t) + 0.15 * sin(t * 2.17 + aPhase);
                float brightness = aBrightness * clamp(twinkle, 0.2, 1.0);

                vBrightness = brightness;
                vColour = aColour;

                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                #include <logdepthbuf_vertex>

                // Brighter stars larger
                gl_PointSize = aSize * uPixelRatio * (0.9 + 0.2 * brightness);
            }
        `,

        fragmentShader: `
            #include <common>
            #include <logdepthbuf_pars_fragment>

            varying vec3 vColour;
            varying float vBrightness;

            void main(){
                #include <logdepthbuf_fragment>

                vec2 offset = gl_PointCoord - 0.5;
                float distanceFromCentre = length(offset) * 2.0;
                if(distanceFromCentre > 1.0) discard;

                float core = smoothstep(1.0, 0.0, distanceFromCentre);
                core *= core;

                float halo = smoothstep(1.0, 0.55, distanceFromCentre) * 0.22;
                float alpha = (core + halo) * vBrightness;
                if(alpha < 0.004) discard;

                gl_FragColor = vec4(vColour, alpha);
            }
        `,

        // Additive blending 
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthTest: true,
        depthWrite: false
    });
};

// Transiton between 2 edges
function smoothstep(edge0, edge1, x){
    const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
};


