import * as THREE from 'three';
import { JoltPhysics } from 'three/examples/jsm/Addons.js';

let lastInteriorTarget = null;

export function createRaycasting({camera, canvas}){

    // Raycast vars
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector3();
    const  rayCastObjects = [];

    // Detect mouse hover on interactables
    function detectHover(e, filter = () => true){

        const rect = canvas.getBoundingClientRect();

        mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(mouse, camera);

        const hits = raycaster.intersectObjects(rayCastObjects, true);

        // Find  first hit that is allowed to be interacted with
        const hit = hits.find(hit => filter(hit.object.userData.target));

        if(!hit){

            lastInteriorTarget = null;
            return null;
        }

        const target = hit.object.userData.target || null;

        // Detetc interior
        if(target?.name.endsWith("_I")){
            if(target !== lastInteriorTarget){
                console.log('Interior interactable:', target.name);
            }

                lastInteriorTarget = target;
        }
        else{
            lastInteriorTarget = null;
        }

        return target;
    };

    // Detect raycast objects from model
    function registerModel(model){

        // Clear objects of previous model
        rayCastObjects.length = 0;

        model.traverse((child) => {
            
            if(child.name.includes("Raycaster")){
                rayCastObjects.push(child);

                child.traverse((part) => {
                    part.userData.target = child;
                });
            }
        });
    };

    return{detectHover, registerModel};
};