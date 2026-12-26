import {DoubleSide, ShaderMaterial, Vector4} from "three";
import {Patch, v} from "./geometry.js";
import {tau} from "./math.js";
import {streamZ} from "./route.js";

// 鱼身靠近头部较圆，尾柄收细。鳍与尾部跟身体共用同一条摆动曲线。
function koi(index, material) {
    const body = new Patch(index + 29);
    const orange = [0xffae42, 0xf66b29, 0xf2942d, 0xf75e27][index];
    const cream = 0xfff7dc;
    const bands = [0.2, 0.32, 0.49, 0.69, 0.86, 0.97, 1, 0.96, 0.87, 0.66, 0.39, 0.025];
    const n = 16;
    bands.forEach((r, i) => {
        const t = i / (bands.length - 1);
        for (let j = 0; j <= n; j++) {
            const a = (j / n) * tau;
            const y = Math.cos(a),
                z = Math.sin(a);
            const p = v(-0.154 + 0.33 * t, 0.059 * r * y, 0.047 * r * z);
            const normal = v((t - 0.5) * 0.9, y, z).normalize();
            const mark = Math.sin(16 * t + z * 1.84 + index * 3) + 0.52 * Math.cos(y * 6 + t * 9 + index);
            const k = body.solid.vertex(p, normal, t, j / n, mark > 0.62 || y < -0.45 ? cream : orange, 1, 0, 0, 0);
            if (i && j) body.solid.quad(k - n - 2, k - n - 1, k - 1, k);
        }
    });
    for (const s of [-1, 1]) {
        body.oval(v(0.116, 0.019, 0.032 * s), 0.009, 0.008, 0.007, 0x332b2b);
        const root = v(-0.132, 0, 0);
        const notch = v(-0.208, 0, 0);
        const edge = v(-0.246, 0.048 * s, 0.037 * s);
        body.face(root, notch, edge, orange);
        body.face(root, edge, v(-0.19, 0.033 * s, 0.023 * s), cream);
        const fin = v(0.047, -0.006, s * 0.029);
        const tip = v(-0.031, -0.019, s * 0.096);
        body.face(fin, tip, v(-0.042, -0.017, s * 0.053), cream);
        body.face(fin, v(0.012, -0.022, s * 0.082), tip, orange);
    }
    body.face(v(-0.097, 0.031, 0), v(-0.048, 0.073, 0), v(0.056, 0.043, 0), cream);
    const mesh = body.mesh({solid: material});
    mesh.layers.disable(1);
    mesh.scale.setScalar([0.95, 1.16, 0.84, 0.91][index]);
    return mesh;
}

// 同一条轨迹也用于回推上次摆尾时的位置，滚动或暂停不会改变已经散开的波心。
function swim(p, t, i, lake) {
    // 每侧两尾错开经过转弯处。以同一相位控制前进和转身，避免横纵周期漂移后相撞或突然掉头。
    const u = t * 0.41 + i * 1.29 + 1.84 + 0.32 * Math.sin(t * 0.632 + i) + 0.12 * Math.sin(t * 0.953 - i);
    const side = i % 2 ? -1 : 1;
    const s = Math.sin(u), c = Math.cos(u);
    const x = side * (2.218 + 0.682 * s + 0.078 * Math.cos(2 * u + i));
    const center = lake ? -72.62 + side * 0.69 : streamZ(x);
    const radius = lake ? 0.876 : 0.683;
    p.set(x, -0.106 + 0.017 * Math.sin(t * 1.83 + i), center + radius * c);
    const dx = side * (0.682 * c - 0.156 * Math.sin(2 * u + i));
    const slope = lake ? 0 : (streamZ(x + 0.05) - streamZ(x - 0.05)) * 10;
    return Math.atan2(radius * s - slope * dx, dx) + 0.067 * Math.sin(t * 6 + i);
}

// 沿视线将鱼的虚像投到水面，保留岸边、桥栏和浮叶的遮挡。颜色仍取决于真实水深。
export function school(scene, uniforms) {
    const material = new ShaderMaterial({
        uniforms,
        transparent: true,
        side: DoubleSide,
        forceSinglePass: true,
        vertexShader: `
            attribute vec3 pigment;
            uniform float clock;
            varying vec3 color,world;
            void main(){
                vec3 p=position;
                float phase=clock*7.4+modelMatrix[3].x+.19*modelMatrix[3].z;
                p.z+=.064*pow(max(0.,.44-p.x*2.25),2.)*sin(phase+p.x*9.);
                world=(modelMatrix*vec4(p,1.)).xyz;
                color=pigment*(.85+.23*normal.y);
                vec3 apparent=world*vec3(1.,.75,1.);
                float f=clamp((cameraPosition.y-.002)/max(.001,cameraPosition.y-apparent.y),0.,1.);
                gl_Position=projectionMatrix*viewMatrix*vec4(mix(cameraPosition,apparent,f),1.);
            }
        `,
        fragmentShader: `
            uniform float night,clock;
            uniform sampler2D grain;
            varying vec3 color,world;
            void main(){
                if(cameraPosition.y<0.)discard;
                float sun=texture2D(grain,world.xz*.52+vec2(clock*.026,0.)).g;
                vec3 tint=mix(color,vec3(.13,.31,.28),.23);
                tint*=mix(vec3(1.),vec3(.48,.64,.8),night);
                float depth=smoothstep(-.17,-.042,world.y);
                gl_FragColor=vec4(tint*(.8+.42*sun),(.063+.46*depth)*(1.-smoothstep(8.,15.,length(cameraPosition-world))));
            }
        `,
    });
    const fish = Array.from({length: 4}, (_, i) => koi(i, material));
    scene.add(...fish);
    const tail = v();
    uniforms.rings = {value: fish.map(() => new Vector4())};
    return (t, z) => {
        const lake = z < -40;
        fish.forEach((mesh, i) => {
            mesh.rotation.y = swim(mesh.position, t, i, lake);
            mesh.visible = z > mesh.position.z - 4 && z < mesh.position.z + 16;
            const ring = uniforms.rings.value[i];
            if (!mesh.visible) return ring.set(99, 99, 0, 0);
            const age = (t * 7.4 / (2 * tau) + i * 0.382) % 1;
            const yaw = swim(tail, t - age * (2 * tau) / 7.4, i, lake);
            const span = 0.21 * mesh.scale.x;
            ring.set(tail.x - span * Math.cos(yaw), tail.z + span * Math.sin(yaw),
                0.57 * age, (1 - age) * (1 + 15 * (tail.y + 0.106)));
        });
    };
}
