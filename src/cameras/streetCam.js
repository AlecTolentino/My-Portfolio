
import * as THREE from 'three';
import gsap from 'gsap';

export function createStreetCamera({camera,locations,entranceLocations,
    onNavigate = () => {},
    onEntranceStart = () => {},
    onEntrance = () => {}
}){

    // Camera settings
    const PITCH = THREE.MathUtils.degToRad(12);
    const YAW = THREE.MathUtils.degToRad(0.85);

    let curCamPos = 315;
    let targetCamPos = 315;

    // Movement settings
    const SMOOTH = 3.6;
    const SCROLL_SPEED = 0.3;
    const KEY_MOVE = 40;

    let roadStart = 0;
    let roadEnd = 0;
    let roadLen = 1;
    let roadBoundsReady = false;

    const forward = new THREE.Vector3(
        -Math.cos(PITCH) * Math.cos(YAW),
        -Math.sin(PITCH),
        -Math.cos(PITCH) * Math.sin(YAW)
    );

    // Navigation state
    let isNavigating = false;
    let isEntranceMove = false;
    let isAtEntrance = false;

    let stage1Pos = null;

    let navDest = 0;
    const navTrip = {pos: 0};

    const ENTRANCE_FADE_DELAY = 0.4;

    // Controls --------------------------------------------------------------------------------

    // Scroll along the street
    function scroll(deltaY){

        gsap.killTweensOf(navTrip);
        targetCamPos = wrapPosition(targetCamPos + deltaY * SCROLL_SPEED)
    };

    // Drag along the street
    function drag(delta){
        targetCamPos = wrapPosition(targetCamPos + delta);
    };

    // Move using arrow keys
    function moveBy(direction){

        gsap.killTweensOf(navTrip);
        targetCamPos = wrapPosition(targetCamPos + direction * KEY_MOVE)
    };

    // Helpers -------------------------------------------------------------------------------------

    // Camera movement easing
    const camEase = (t) => {
        const c = 0.35;
        if(t < c) return 0.5 * (t / c) ** 2;

        const s = (t - c) / (1 - c);
        return 0.5 + 0.5 * (1 - (1 - s) ** 2.1);
    };

    // Update normal street camera position
    function update(dt){

        // Dont update while navigating or inside structure
        if(!roadBoundsReady || isNavigating || isEntranceMove || isAtEntrance) return;

        // Move to target using shortest dist
        const delta = getShortestDir(curCamPos, targetCamPos);
        curCamPos = wrapPosition(curCamPos + delta * (1 - Math.exp(-SMOOTH *  dt)));

        // Update cam pos + view dir
        camera.position.set(210, 72, -curCamPos);
        const lookTarget = camera.position.clone().addScaledVector(forward, 100);

        camera.lookAt(lookTarget);
    };

    // Synchronise after free camera is disabled
    function syncPosition(){

        curCamPos = wrapPosition(-camera.position.z);
        targetCamPos = curCamPos;

        camera.rotation.order = "XYZ";
    };

    // Navigate to a location
    function navigateTo(location){

        if(isNavigating || isEntranceMove || isAtEntrance) return;
        onNavigate();

        isNavigating = true;
        isAtEntrance = false;
        isEntranceMove = false;

        // Reset camera
        camera.position.set(210, 72, -curCamPos);

        // Get destination
        navDest = wrapPosition(locations[location]);
        navTrip.pos = curCamPos;

        const navShortest = getShortestDir(curCamPos, navDest);
        const navEnd = curCamPos + navShortest;

        gsap.killTweensOf(navTrip);
        gsap.killTweensOf(camera.position);

        // Base travel duration
        const distance = Math.abs(navShortest);
        const duration = Math.max(0.5, distance / 450);

        // Skip stage 1 if already at the destination
        if(Math.abs(navShortest) < 0.5){

            curCamPos = navDest;
            targetCamPos = navDest;

            startEntrance(location);
            return;
        }

        // Stage 1 travel
        gsap.to(navTrip, {pos: navEnd, duration, ease: camEase,

            onUpdate: () => {

                curCamPos = wrapPosition(navTrip.pos);
                camera.position.z = -curCamPos;
            },
            onComplete: () => {

                curCamPos = navDest;
                targetCamPos = navDest;

                // Start stage 2 zoom
                startEntrance(location);
            }
        });
    };

    // Approach structure
    function startEntrance(location){

        if(isEntranceMove || isAtEntrance) return;
        const entrance = entranceLocations[location];

        // Cancel if no entrance exists
        if(!entrance){
            isNavigating = false;
            return;
        }

        // Reset camera pos + view
        camera.position.set(210, 72, -curCamPos);

        const lookTarg = camera.position.clone().addScaledVector(forward, 100);
        camera.lookAt(lookTarg);

        // Save stage 1 position
        stage1Pos = {position: camera.position.clone(), quaternion: camera.quaternion.clone()};

        const startRotation = camera.quaternion.clone();

        // Calculate target camera rotation
        const targetCamera = camera.clone();
        targetCamera.position.set(entrance.x, entrance.y, entrance.z);

        targetCamera.lookAt(entrance.x + forward.x * 100, entrance.y + forward.y * 100, entrance.z + forward.z * 100);
        const endRotation = targetCamera.quaternion.clone();

        isEntranceMove = true;

        const entranceTimeline = gsap.timeline({
            onComplete: () => {
                
                isEntranceMove = false;
                isAtEntrance = true;
                isNavigating = false;

                onEntrance(location);
            }
        });

        // Move cam to entrance while rotating
        entranceTimeline.to(camera.position, {

            x: entrance.x,
            y: entrance.y,
            z: entrance.z,

            duration: 1,
            ease: "power2.inOut",

            onUpdate: function(){

                const progress = this.progress();
                camera.quaternion.copy(startRotation).slerp(endRotation, progress);
            }
        });

        // Transition
        entranceTimeline.call(() => onEntranceStart(location), [], ENTRANCE_FADE_DELAY);
    };

    // Reverse stage 2:
    function returnFromEntrance(){

        if(!isAtEntrance || !stage1Pos) return Promise.resolve();

        isNavigating = true;
        isEntranceMove = true;

        // Current camera pos (important for sushi POV rotation)
        const startPosition = camera.position.clone();
        const startRotation = camera.quaternion.clone();

        const returnTrip = {progress: 0};

        return new Promise(resolve => {

            gsap.to(returnTrip, {

                progress: 1,
                duration: 1,
                ease: "power2.inOut",

                onUpdate: () => {

                    // Reverse camera position
                    camera.position.lerpVectors(startPosition, stage1Pos.position, returnTrip.progress);

                    // Reverse camera rotation
                    camera.quaternion.slerpQuaternions(startRotation, stage1Pos.quaternion, returnTrip.progress);
                },

                onComplete: () => {

                    // Ensure exact stage 1 pose
                    camera.position.copy(stage1Pos.position);
                    camera.quaternion.copy(stage1Pos.quaternion);

                    // Restore normal street camera rotation order
                    camera.rotation.order = "XYZ";

                    isEntranceMove = false;
                    isAtEntrance = false;
                    isNavigating = false;

                    stage1Pos = null;

                    resolve();
                }
            });
        });
    };

    // Wrap position around street
    function wrapPosition(pos){
        return roadStart + THREE.MathUtils.euclideanModulo(pos - roadStart, roadLen)
    };

    // Find shortest direction between 2 points
    function getShortestDir(from, to){

        let delta = to - from;

        if(delta > roadLen / 2) delta -= roadLen;
        else if(delta < -roadLen / 2) delta += roadLen;

        return delta;
    };

    // Set model boundaries
    function setModelBounds(minZ, maxZ){

        // Convert coords to cam coords
        roadStart = -maxZ;
        roadEnd = -minZ;
        roadLen = roadEnd - roadStart;

        roadBoundsReady = true;

        curCamPos = wrapPosition(curCamPos);
        targetCamPos = curCamPos;

        console.log('Street camera boundaries:', {start: roadStart, end: roadEnd,length: roadLen});
    }

    // Return public controls
    return {
        update,
        scroll,
        drag,
        moveBy,
        navigateTo,
        syncPosition,
        returnFromEntrance,
        setModelBounds,

        get isNavigating(){
            return isNavigating;
        },

        get isAtEntrance(){
            return isAtEntrance;
        },

        getForwardDirection(){
            return forward.clone();
        },

        setAtEntrance(value){
            isAtEntrance = value;

            if(!value){
                targetCamPos = curCamPos;
            }
        }
    };
}
