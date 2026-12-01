import * as THREE from 'three';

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

        if(!hit) return null;

        return hit.object.userData.target || null;
    };

    // Detect raycast objects from model
    function registerModel(model){

        // Clear objects of previous model
        rayCastObjects.length = 0;

        model.traverse((child) => {
            
            if(child.name.includes("Raycaster")){

                rayCastObjects.push(child);
                let interiorHitboxName = null;
                
                function inspect(part){

                    // Don't inspect other raycast hierarchy
                    if(part !== child && part.name.includes("Raycaster")) return;
                    part.userData.target = child;

                    if(part.isMesh && part.name.toLowerCase().includes("hitbox_i")) interiorHitboxName = part.name.toLowerCase();
                    part.children.forEach(inspect);
                }

                inspect(child);

                // Store if raycaster is interior
                child.userData.isInteriorInteractable = interiorHitboxName !== null;
                child.userData.interiorHitboxName = interiorHitboxName;
            }
        });
    };

    return{detectHover, registerModel};
};