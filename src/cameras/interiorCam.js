import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export function createOrbitCamera({camera, canvas}){

    const controls = new OrbitControls(camera, canvas);

    controls.enabled = false;
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;

    // Prevent the camera from moving sideways
    controls.enablePan = false;

    // Allow zooming
    controls.enableZoom = true;
    controls.minDistance = 2;
    controls.maxDistance = 9;

    // Limit vertical rotation
    controls.minPolarAngle = 0.4;
    controls.maxPolarAngle = 1.8;

    function enter(config){

        camera.position.set.copy(config.position);
        controls.target.copy(config.target);

        controls.enabled = true;
        controls.update();
    };

    function exit(){
        controls.enabled = false;
    };

    function update(){
        if(controls.enabled) controls.update();
    };

    return {enter, exit, update, controls};
};