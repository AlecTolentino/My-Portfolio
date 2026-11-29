import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';

// Cam settings
const ROTATE_SPEED = 0.2;
const HORIZONTAL_LIM = 45;
const VERTICAL_LIM = 8;
const MIN_DIST = 6.5;

const RETURN_SPEED = 2;
const RETURN_THRESHOLD = 0.001;

export function createOrbitCamera({camera, canvas}){

    const controls = new OrbitControls(camera, canvas);

    controls.enabled = false;
    controls.enableDamping = false;

    // Cam movement resistance
    controls.rotateSpeed = ROTATE_SPEED;

    // Prevent the camera from moving sideways
    controls.enablePan = false;

    // Allow zooming
    controls.enableZoom = true;
    controls.minDistance = MIN_DIST;

    let startAngle = 0;
    let startPolar = 0;
    let returning = false;

    // Detect when dragging
    controls.addEventListener('start', () =>{
        returning = false;
    });

    controls.addEventListener('end', () => {
        returning = true;
    });

    // Use orbit cam
    function enter(config){

        returning = false;

        camera.position.copy(config.position);
        controls.target.copy(config.target);

        controls.update();

        // Prevent zoom out
        controls.maxDistance = camera.position.distanceTo(controls.target);
        controls.minDistance = MIN_DIST;

        // Store original cam angles
        startAngle = controls.getAzimuthalAngle();
        startPolar = controls.getPolarAngle(); 

        // Restrict horiztonal rotation
        const angleLim = THREE.MathUtils.degToRad(HORIZONTAL_LIM);
        controls.minAzimuthAngle= startAngle - angleLim;
        controls.maxAzimuthAngle = startAngle + angleLim;

        // Restrict vertical rotation around start angle
        const verticalLim = THREE.MathUtils.degToRad(VERTICAL_LIM);
        controls.minPolarAngle = startPolar - verticalLim;
        controls.maxPolarAngle = startPolar + verticalLim;

        // Apply restrictions 
        controls.update();
        controls.enabled = true;
    };

    // Disable orbit control + exit interior
    function exit(){
        controls.enabled = false;

        // Remove horizontal rotation
        controls.minAzimuthAngle = -Infinity;
        controls.maxAzimuthAngle = Infinity;
    };

    // Uses fixed camera
    function enterFixed(config){

        controls.enabled = false;
        returning = false;

        camera.position.copy(config.position);
        camera.lookAt(config.target);
    };

    // POV cam

    // Update damping
    function update(dt){
        if(!controls.enabled) return;

        if(!returning){

            controls.update();
            return;
        }

        const camOffset = camera.position.clone().sub(controls.target);
        const camAngles = new THREE.Spherical().setFromVector3(camOffset);

        // Calculate horizontal diff + speed
        const horizontalDiff = Math.atan2(Math.sin(startAngle - camAngles.theta), Math.cos(startAngle - camAngles.theta));
        const returnSp = 1 - Math.exp(-RETURN_SPEED * dt);

        // Slowly return to start
        camAngles.theta += horizontalDiff * returnSp;
        camAngles.phi += (startPolar - camAngles.phi) * returnSp;

        camOffset.setFromSpherical(camAngles);
        camera.position.copy(controls.target).add(camOffset);
        camera.lookAt(controls.target);

    // Stop when close
    if(Math.abs(horizontalDiff) < RETURN_THRESHOLD && Math.abs(startPolar - camAngles.phi) <  RETURN_THRESHOLD){
        returning = false;
    }
    };

    return {enter, enterFixed, exit, update, controls};
};