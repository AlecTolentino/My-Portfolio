import * as THREE from 'three';

export function createSky({scene, camera}){

    const sky = new THREE.Group();
    camera.add(sky);

    // Helpers --------------------------------------------------------------------------------------
    
    // Create stars
    function createStars(){

        const starCount = 600;
        const positions = []

        // Twinkling
        const phases = [];
        const speeds = [];

        // Position randomly
        for(let i = 0; i < starCount; i++){

            const x = (Math.random() - 0.5) * 1400;
            const y = (Math.random() - 0.5) * 800;
            const z = -500;

            // Add starts and twinkle
            positions.push(x, y, z);
            phases.push(Math.random() * Math.PI * 2);
            speeds.push(0.5 + Math.random() * 2);
        }

        // Create star positions and twinkle
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
        geometry.setAttribute("aPhase", new THREE.Float32BufferAttribute(phases, 1));
        geometry.setAttribute("aSpeed", new THREE.Float32BufferAttribute(speeds, 1));

        // Create stars
        const material = new THREE.ShaderMaterial({
            uniforms: {
                uTime: {value: 0}
            },

            vertexShader: `
                attribute float aPhase;
                attribute float aSpeed;

                uniform float uTime;

                varying float vBrightness;

                void main() {

                    float twinkle = sin(uTime * aSpeed + aPhase);
                    vBrightness = 0.5 + 0.5 * twinkle;

                    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);

                    gl_Position = projectionMatrix * mvPosition;
                    gl_PointSize = 3.0;
                }
            `,

            fragmentShader: `
                varying float vBrightness;

                void main() {

                    float distanceFromCentre = distance(gl_PointCoord, vec2(0.5));
                    if(distanceFromCentre > 0.5) discard;

                    gl_FragColor = vec4(vec3(1.0), vBrightness);
                }
            `,

            transparent: true,
            depthTest: true,
            depthWrite: false
        });

        const starPoints = new THREE.Points(geometry, material);

        sky.add(starPoints);
        return {material, points: starPoints};
    };

    const starSystem = createStars();

    // Live stars
    function update(elapsedTime){
        starSystem.material.uniforms.uTime.value = elapsedTime;
    };

    // Set star visibillity
    function setVisibility(isExterior, isNight){
        starSystem.points.visible = isExterior && isNight;
    };

    return {update, setVisibility}
}