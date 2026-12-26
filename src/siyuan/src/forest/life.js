import {Group, Points, ShaderMaterial, BufferGeometry, Float32BufferAttribute} from "three";
import {Patch, v} from "./geometry.js";
import {random, yieldToPage} from "./math.js";
import {beach, bend, bridge, clearing, span, streamWidth, streamZ, trailWidth} from "./route.js";
import {ground} from "./ground.js";
import {nocturnal} from "./nocturnal.js";
import {lakeFrogs} from "./frogs.js";
import {animalVoices} from "./recordings.js";
import {lakeBirds} from "./gulls.js";
import {grazers} from "./grazers.js";
import {school} from "./koi.js";
import {monkeys} from "./monkeys.js";
import {visitors} from "./visitors.js";
import {insects} from "./insects.js";

function swallow(scene, mat) {
    const group = new Group();
    const ink = 0x253d51;
    const body = new Patch(11);
    body.oval(v(0, 0, 0), 0.21, 0.073, 0.069, ink);
    body.oval(v(0.06, -0.024, 0), 0.144, 0.058, 0.057, 0xfff9ec);
    body.limb(v(0.15, 0.02, 0), v(0.29, 0.018, 0), 0.047, 0, ink);
    for (const d of [-1, 1]) body.face(v(-0.36, 0.04, d * 0.093), v(-0.111, 0, 0.05), v(-0.118, 0, -0.05), ink);
    group.add(body.mesh(mat));
    const wings = [-1, 1].map((s) => {
        const wing = new Patch(12);
        // 燕翼前缘呈弧形，稍长的外侧飞羽向后掠。
        for (let k = 0; k <= 22; k++) {
            const t = k / 22;
            const x = 0.088 + 0.44 * t - 0.776 * t * t;
            const width = (0.225 + 0.025 * Math.sin(k * 2.3)) * Math.pow(1 - t, 0.78);
            for (let j = 0; j < 4; j++) {
                const a = j / 3;
                const p = v(x - width * a, 0.134 * Math.sin(3.13 * t) - 0.039 * a * a, s * t * 0.623);
                const index = wing.solid.vertex(
                    p,
                    v(0, 0.87, 0.25 * s),
                    t,
                    a,
                    j === 3 ? 0x354655 : ink,
                    0.76 + 0.18 * t,
                    0,
                    0,
                    0
                );
                if (j && k) wing.solid.quad(index - 5, index - 4, index - 1, index);
            }
        }
        const mesh = wing.mesh(mat);
        group.add(mesh);
        return mesh;
    });
    group.traverse((object) => object.layers.disable(1));
    scene.add(group);
    return {group, wings};
}

// 萤火虫的活动范围固定在林地里。桥两端和湖滨沿水线聚集，小路上只在路肩的草丛间零星出现。
function fireflies(rand) {
    const lights = [];
    const place = (x, z) => {
        const y = Math.max(0, ground(x, z)) + 0.35 + 1.08 * rand() ** 1.6;
        lights.push(x, y, z);
    };
    for (let i = 0; i < 84; i++) {
        const x = (i % 2 ? -1 : 1) * (1.6 + 5.7 * rand() ** 1.3);
        const bank = streamZ(x) + (i % 4 < 2 ? -1 : 1) * streamWidth(x);
        place(x, bank + (rand() - 0.5) * 2.55);
    }
    for (let i = 0; i < 68; i++) {
        const x = (i % 2 ? -1 : 1) * (0.78 + 7.1 * rand());
        place(x, beach(x) + (rand() - 0.45) * 3.5);
    }
    for (let z = clearing - 1; z > -65; z -= 0.85 + 1.9 * rand()) {
        if (Math.abs(z - bridge) < span) continue;
        const side = rand() < 0.5 ? -1 : 1;
        place(bend(z) + side * (trailWidth(z) + 0.15 + 1.45 * rand()), z);
    }
    return new Float32BufferAttribute(lights, 3);
}

// 白天的花粉和燕子只留在林缘以内。夜间萤火虫仍沿岸飞行。
const forestEdge = -61;

function driftingLights(scene, uniforms) {
    const rand = random(342);
    const motes = [];
    for (let i = 0; i < 260; i++) motes.push((rand() - 0.5) * 21, rand() * 8, -rand() * 19);
    const points = new BufferGeometry();
    const pollen = new Float32BufferAttribute(motes, 3);
    const firefly = fireflies(rand);
    points.setAttribute("position", pollen);
    const sparks = new Points(
        points,
        new ShaderMaterial({
            uniforms,
            transparent: true,
            depthWrite: false,
            vertexShader: `
            uniform float clock, night;
            uniform highp sampler2DShadow canopyDepth;
            uniform mat4 lightSpace;
            varying float alpha;
            void main(){
                vec3 p=position;
                float phase=8.3*p.x+2.6*p.y;
                float pulse=.5+.5*sin(clock*(1.6+.62*sin(phase))+phase);
                if(night>.5){
                    p.x+=.22*sin(.83*clock+phase);
                    p.y+=.12*sin(1.33*clock+phase*1.27);
                    p.z+=.183*cos(.57*clock+phase);
                    float distanceToEye=length(p-cameraPosition);
                    alpha=smoothstep(.9,2.,distanceToEye)*(1.-smoothstep(7.4,12.2,distanceToEye));
                    alpha*=.045+.94*pulse*pulse;
                }else{
                    float z=mod(cameraPosition.z-p.z,19.);
                    p.z=cameraPosition.z-z;
                    float height=mod(p.y-clock*.048*(1.+.4*fract(phase)),8.);
                    p.y=height+max(0.,cameraPosition.y-2.1)*.85;
                    p.x+=sin(.51*clock+phase)*.28+cos(clock+phase*.3)*.18;
                    alpha=smoothstep(.94,3.,z)*(1.-smoothstep(13.,18.8,z))*smoothstep(.16,.65,height);
                    // 按每颗花粉的世界坐标淡出，镜头还在林中时也不会把远处的花粉画在湖面上。
                    alpha*=smoothstep(${forestEdge.toFixed(1)},-54.,p.z);
                    vec3 uv=(lightSpace*vec4(p,1.)).xyz*.5+.5;
                    float edge=max(abs(uv.x-.5),abs(uv.y-.5));
                    float lit=texture(canopyDepth,uv)*(1.-smoothstep(.32,.49,edge));
                    alpha*=(.035+lit*(.25+.48*pulse))*(1.-smoothstep(7.2,8.,height));
                }
                vec4 view=viewMatrix*vec4(p,1.);
                gl_PointSize=clamp((28.+104.*night)/max(1.,-view.z),1.,52.);
                gl_Position=projectionMatrix*view;
            }
        `,
            fragmentShader: `
            uniform float night;
            varying float alpha;
            void main(){
                vec2 p=gl_PointCoord-.5;
                float d=dot(p,p);
                float glow=night;
                float spot=exp(-d*mix(31.,341.,glow))+.33*glow*exp(-d*23.);
                gl_FragColor=vec4(vec3(.98,.912,.627),spot*alpha);
            }
        `,
        })
    );
    sparks.frustumCulled = false;
    scene.add(sparks);
    return (night, z) => {
        sparks.visible = night || z > forestEdge;
        const positions = night ? firefly : pollen;
        if (points.attributes.position !== positions) points.setAttribute("position", positions);
    };
}

// 同一页面切换静态背景后重建场景时，已逃走的动物也不再出现。
const fled = new Set();

export async function wildlife(scene, mat, uniforms, lilyPads, signal) {
    const day = new Group();
    const night = new Group();
    scene.add(day, night);
    const graze = grazers(day, mat, fled);
    await yieldToPage(signal);
    const pause = visitors(scene, mat, day, fled);
    await yieldToPage(signal);
    const swing = monkeys(scene, mat, day, fled);
    const gulls = lakeBirds(day, mat);
    const flock = Array.from({length: 3}, () => swallow(day, mat));
    await yieldToPage(signal);
    const visit = insects(scene, mat, uniforms);
    const swim = school(day, uniforms);
    await yieldToPage(signal);
    const forage = nocturnal(scene, mat, night);
    const frogs = lakeFrogs(night, mat, lilyPads);
    const lights = driftingLights(scene, uniforms);
    let climbing = false;
    function animate(t, z, arrival) {
        night.visible = uniforms.night.value > 0;
        day.visible = !night.visible;
        lights(night.visible, z);
        const swinging = swing(t, z);
        forage(t, z);
        frogs.animate(t, z);
        visit(t, z);
        if (night.visible) {
            climbing = false;
            return false;
        }
        graze(t, z);
        climbing = pause(t, z);
        gulls(t, z);
        flock.forEach(({group, wings}, i) => {
            group.visible = z > forestEdge;
            if (!group.visible) return;
            const x = ((t * 0.078 + 0.263 - i * 0.058) % 1) * 2 - 1;
            group.scale.setScalar((0.43 - i * 0.061) * Math.min(1, 7 * (1 - Math.abs(x))));
            group.position.set(
                x * 16.5,
                4.56 + arrival * arrival * 28 + Math.sin(t * 0.67 + i) * 0.42 + 0.32 * i,
                z - 11.5 - i * 0.75 + 1.8 * Math.sin(t * 0.46)
            );
            group.rotation.set(0.32 * Math.cos(t + i), 0.24 * Math.cos(t * 0.46), 0.133 * Math.cos(t * 0.67 + i));
            const beat = Math.sin(12 * t + i) * (0.48 + 0.42 * Math.cos(1.2 * t + i));
            wings[0].rotation.x = 0.22 + 0.89 * beat;
            wings[1].rotation.x = -wings[0].rotation.x;
        });
        swim(t, z);
        return swinging;
    }
    return {
        animate,
        get climbing() { return climbing; },
        voices: {...animalVoices, frogs: frogs.voices},
    };
}
