import * as THREE from 'three';

export const interiors = {
    projects: {
        path: '/world_models/Interiors/arcade_interior.glb',
        camera: {
            position: new THREE.Vector3(4.83, 2.56, 6.1),
            target: new THREE.Vector3(-0.87, 0.5, -1.11),
        },
        background: {
            day: 0x9bb8c9,
            night: 0x17243b
        }
    },

    experience: {
        path: '/world_models/Interiors/music_interior.glb',
        camera: {
            position: new THREE.Vector3(-5.24, 2.64, 6.26),
            target: new THREE.Vector3(0.87, 0.13, -1.11)
        },
        background: {
            day: 0xc5a58b,
            night: 0x302438
        }
    },

    skills: {
        path: '/world_models/Interiors/badminton_interior.glb',
        camera: {
            position: new THREE.Vector3(-5.21, 2.36, 5.57),
            target: new THREE.Vector3(1.83, 0.07, -1.22)
        },
        background: {
            day: 0xa8c4b0,
            night: 0x1b302d
        }
    },

    contact: {
        path: '/world_models/Interiors/telephone_interior.glb',
        camera: {
            type: 'fixed',
            position: new THREE.Vector3(0.00, 1.32, 0.9),
            target: new THREE.Vector3(0.098, 0.807, -6.444)
        },
        background: {
            day: 0xc5b6a0,
            night: 0x292c3d
        }
    }
};