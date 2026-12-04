
import * as THREE from 'three';
import gsap from 'gsap';

const STAR_COUNT = 2400;
const STAR_RADIUS = 20000;
const STAR_FORWARD_OFFSET = STAR_RADIUS;

// Starfield sections
const SECTION_COUNT = 4;
const SECTION_LENGTH = STAR_RADIUS;
const STARS_PER_SECTION = Math.floor(STAR_COUNT / SECTION_COUNT);
const RECYCLE_THRESHOLD = 0.5;
const STAR_SPREAD_LENGTH = SECTION_LENGTH * 2;

// Sky movement between copies
const TELEPORT_FACTOR = 12;
const MIN_TELEPORT_STEP = 40;

const HORIZON_FADE = 0.1;
const CLUSTER = 0.1;
const MAX_POINT_SIZE = 8;
const MIN_POINT_SIZE = 2;

const clusterNormal = new THREE.Vector3(0.35, 0.85, 0.4).normalize();
const clusterAxisA = new THREE.Vector3(1, 0, 0).cross(clusterNormal).normalize();
const clusterAxisB = clusterNormal.clone().cross(clusterAxisA).normalize();

export function createSky({scene, camera, forward}){

    const starField = createStarField(scene, camera, forward);
    const daySky = createDaySky(scene, camera, forward);
    let visibilityState = null;

    const neededFar = (STAR_RADIUS * 2 + SECTION_LENGTH * 2) * 1.05;

    if(camera.far < neededFar){
        camera.far = neededFar;
        camera.updateProjectionMatrix();
    }

    // Update sky animations
    function update(elapsedTime){

        starField.update(elapsedTime);
        daySky.update(elapsedTime);
    };

    // Set sky visibility on switches
    function setVisibility(isExterior, isNight, instant = false){

        const state = `${isExterior}-${isNight}`;
        if(state === visibilityState && !instant) return;
        visibilityState = state;

        // Determine whcih sky should be visible
        const starOpacity = isExterior && isNight ? 1 : 0;
        const dayOpacity = isExterior && !isNight ? 1 : 0;

        // Cancel previous fades to prevent overlapping transitions
        gsap.killTweensOf(starField.material.uniforms.uOpacity);
        gsap.killTweensOf(daySky.material.uniforms.uOpacity);

        // Hide sky completely inside interiors
        if(!isExterior || instant){

            starField.group.visible = starOpacity > 0;
            daySky.group.visible = dayOpacity > 0;

            starField.material.uniforms.uOpacity.value = starOpacity;
            daySky.material.uniforms.uOpacity.value = dayOpacity;

            return;
        }

        // Fade between the daytime and nighttime skies
        const duration = 1.5;
        const ease = "power2.inOut";

        if(starOpacity > 0) starField.group.visible = true;
        if(dayOpacity > 0) daySky.group.visible = true;

        // Night animation
        gsap.to(starField.material.uniforms.uOpacity, {
            value: starOpacity, duration, ease,

            onComplete: () => {
                if(visibilityState === state && starOpacity === 0) starField.group.visible = false;
            }
        });

        // Day animation
        gsap.to(daySky.material.uniforms.uOpacity, {
            value: dayOpacity, duration, ease,

            onComplete: () => {
                if(visibilityState === state && dayOpacity === 0) daySky.group.visible = false;
            }
        });
    };

    return {update, setVisibility,
        group: {
            starField: starField.group,
            daySky: daySky.group
        }
    };
};

// Shared camera tracking and teleport compensation
function createCameraTracker(camera, group){

    const camPos = new THREE.Vector3();
    const lastCamPos = new THREE.Vector3();
    const jump = new THREE.Vector3();

    let hasCamPos = false;
    let travelStep = 0;
    let teleportStreak = 0;

    function update(){

        camera.getWorldPosition(camPos);

        if(!hasCamPos){

            group.position.copy(camPos);
            lastCamPos.copy(camPos);
            hasCamPos = true;

            return false;
        }

        jump.copy(camPos).sub(lastCamPos);
        const teleportDist = Math.max(MIN_TELEPORT_STEP, travelStep * TELEPORT_FACTOR);
        const teleported = jump.length() > teleportDist && teleportStreak < 2;

        if(teleported){

            group.position.add(jump);
            teleportStreak++;
        }
        else{

            teleportStreak = 0;
            travelStep += (jump.length() - travelStep) * 0.15;
        }

        lastCamPos.copy(camPos);
        return teleported;
    };

    return {update, camPos};
};

// Helpers ---------------------------------------------------------------------------------------------------------------

// Create stars
function createStarField(scene, camera, forward){

    const group = new THREE.Group();
    group.name = "StarField";
    group.visible = true;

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

    const tracker = createCameraTracker(camera, group);
    function update(elapsedTime){

        material.uniforms.uTime.value = elapsedTime;

        const teleported = tracker.update();

        if(!teleported){
            recycleSections();
        }
    };

    // Recycle sections behind the camera
    function recycleSections(){

        const cameraLocalZ = tracker.camPos.z - group.position.z;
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

    return {group, update, material};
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

    while(i < count){

        // Clump stars
        if(Math.random() < CLUSTER){

            direction.copy(clusterStars());

            if(direction.y < HORIZON_FADE){
                direction.copy(spreadStars());
            }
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

        positions[i * 3 + 0] = x;
        positions[i * 3 + 1] = y;
        positions[i * 3 + 2] = starZ;

        // Make some stars big
        const magnitude = Math.pow(Math.random(), 2.6);

        sizes[i] = THREE.MathUtils.lerp(MIN_POINT_SIZE, MAX_POINT_SIZE, magnitude);
        brightness[i] = THREE.MathUtils.lerp(0.5, 1, magnitude) *
            smoothstep(0, HORIZON_FADE, direction.y);

        // Random start + speed twinkle
        phases[i] = Math.random() * Math.PI * 2;
        speeds[i] = 0.6 + Math.random() * 1.9;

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
        .normalize();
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

// Star material
function createStarMaterial(){

    return new THREE.ShaderMaterial({

        uniforms: {uTime: {value: 0}, uPixelRatio: {value: Math.min(window.devicePixelRatio || 1, 2)}, uOpacity: {value: 0}},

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

                gl_PointSize = aSize * uPixelRatio * (0.9 + 0.2 * brightness);
            }
        `,

        fragmentShader: `
            #include <common>
            #include <logdepthbuf_pars_fragment>

            varying vec3 vColour;
            varying float vBrightness;
            uniform float uOpacity;

            void main(){

                #include <logdepthbuf_fragment>

                vec2 offset = gl_PointCoord - 0.5;
                float distanceFromCentre = length(offset) * 2.0;

                if(distanceFromCentre > 1.0) discard;

                float core = smoothstep(1.0, 0.0, distanceFromCentre);
                core *= core;

                float halo = smoothstep(1.0, 0.55, distanceFromCentre) * 0.22;
                float alpha = (core + halo) * vBrightness * uOpacity;

                if(alpha < 0.004) discard;

                gl_FragColor = vec4(vColour, alpha);
            }
        `,

        transparent: true,
        blending: THREE.AdditiveBlending,
        depthTest: true,
        depthWrite: false
    });
};

// Daytime ------------------------------------------------------------------------------

// Daytime sky
function createDaySky(scene, camera, forward){

    const group = new THREE.Group();
    group.name = "DaySky";
    group.visible = true;

    scene.add(group);

    const forwardDir = forward.clone().normalize();
    const dome = createSkyDome(forwardDir);
    group.add(dome);

    const tracker = createCameraTracker(camera, group);
    const lastCamPos = new THREE.Vector3();
    const continuousCamPos = new THREE.Vector3();
    let hasPosition = false;

    function update(elapsedTime){

        const teleported = tracker.update();
        group.position.copy(tracker.camPos);

        if(!hasPosition){
            continuousCamPos.copy(tracker.camPos);
            hasPosition = true;
        }
        else if(!teleported){
            continuousCamPos.add(tracker.camPos.clone().sub(lastCamPos));
        }

        lastCamPos.copy(tracker.camPos);

        dome.material.uniforms.uCameraPosition.value.copy(continuousCamPos);
        dome.material.uniforms.uTime.value = elapsedTime;
    };

    return {group, update, material: dome.material};
};

// Create sky dome
function createSkyDome(forward){

    const geometry = new THREE.SphereGeometry(10000, 64, 48);
    const material = new THREE.ShaderMaterial({

        uniforms: {uTime: {value: 0}, uForward: {value: forward.clone()}, uCameraPosition: {value: new THREE.Vector3()}, uOpacity: {value: 0}},

        vertexShader: `
            varying vec3 vWorldDirection;

            #include <common>
            #include <logdepthbuf_pars_vertex>

            void main(){

                vWorldDirection = normalize(mat3(modelMatrix) * position);
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);

                #include <logdepthbuf_vertex>
            }
        `,

        fragmentShader: `
            varying vec3 vWorldDirection;
            uniform vec3 uForward;
            uniform vec3 uCameraPosition;

            uniform float uTime;
            uniform float uOpacity;

            #include <logdepthbuf_pars_fragment>

            // Random value from a 3D position
            float hash(vec3 p){

                p = fract(p * 0.3183099 + vec3(0.1));
                p *= 17.0;

                return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
            }

            // Smooth 3D noise
            float noise(vec3 p){

                vec3 i = floor(p);
                vec3 f = fract(p);

                f = f * f * (3.0 - 2.0 * f);

                return mix(
                    mix(
                        mix(hash(i), hash(i + vec3(1,0,0)), f.x),
                        mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x),
                        f.y
                    ),
                    mix(
                        mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                        mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x),
                        f.y
                    ),
                    f.z
                );
            }

            // Layer multiple noise frequencies
            float fbm(vec3 p){

                float value = 0.0;
                float amplitude = 0.5;

                for(int i = 0; i < 5; i++){

                    value += noise(p) * amplitude;

                    p *= 2.0;
                    amplitude *= 0.5;
                }

                return value;
            }

            void main(){

                #include <logdepthbuf_fragment>

                vec3 direction = normalize(vWorldDirection);

                // Fade clouds towards the sides and behind the forward direction
                float forwardFade = smoothstep(-0.1, 0.4, dot(direction, normalize(uForward)));

                // Base sky gradient
                float height = max(direction.y, 0.0);

                vec3 horizon = vec3(0.75, 0.86, 0.98);
                vec3 zenith = vec3(0.12, 0.48, 0.85);

                vec3 skyColour = mix(horizon, zenith, pow(height, 0.65));

                // Cloud positioning and movement
                vec3 cloudPosition = (direction * 10000.0 + uCameraPosition * 0.35) * vec3(0.0009, 0.0016, 0.0018);

                // Uniform movement right
                vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), normalize(uForward)));
                cloudPosition += right * uTime * 125.0 * vec3(0.0009, 0.0016, 0.0018);

                cloudPosition.x += uTime * 0.3;
                cloudPosition.z += uTime * 0.1;

                // Distort the cloud shapes
                float distortion = fbm(cloudPosition * 0.5);
                cloudPosition += vec3(distortion * 1.8, distortion * 0.5, distortion * 1.8);

                // Main cloud formations
                float cloudNoise = fbm(cloudPosition);

                // Cloud coverage - Decrease vals for more
                float clouds = smoothstep(0.45, 0.55, cloudNoise);

                // Restrict clouds mostly to lower and middle sky
                float cloudHeight = smoothstep(-0.15, 0.05, direction.y) * (1.0 - smoothstep(0.75, 0.95, direction.y));
                clouds *= cloudHeight * forwardFade;

                // Cloud shading
                vec3 cloudShadow = vec3(0.72, 0.79, 0.88);
                vec3 cloudWhite = vec3(1.0, 0.99, 0.96);
                vec3 cloudColour = mix(cloudShadow, cloudWhite, smoothstep(0.58, 0.78, cloudNoise));

                // Blend clouds into the sky
                skyColour = mix(skyColour, cloudColour, clouds * 0.9);
                gl_FragColor = vec4(skyColour, uOpacity);
            }
        `,

        side: THREE.BackSide,
        depthTest: true,
        depthWrite: false,
        transparent: true
    });

    const mesh = new THREE.Mesh(geometry, material);

    mesh.frustumCulled = false;
    mesh.renderOrder = -1000;

    return mesh;
};

// Other -------------------------------------------------------------------------------------------

// Transition between 2 edges
function smoothstep(edge0, edge1, x){

    const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
};
