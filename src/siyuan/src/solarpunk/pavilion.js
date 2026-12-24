import {CatmullRomCurve3, Group} from "three";
import {Block, v} from "./geometry.js";
import {tau, random} from "../forest/math.js";

const {cos, sin, pow} = Math;

// 伞沿的缺刻、口腕和触须来自同一个极坐标系，收缩时触须的根部随伞缘一起内收。
function medusa() {
    const bell = new Block(), fronds = new Block();
    const rim = a => 0.302 * (1 + 0.047 * cos(12 * a));
    const depth = a => 0.034 + 0.017 * cos(12 * a);
    bell.loft(41, 144, (i, j) => {
        const a = j * tau / 144, t = i / 40;
        const radius = i === 0 ? 0 : (0.289 + (rim(a) - 0.289) * t ** 4) * sin(1.638 * t);
        return v(radius * cos(a), 0.301 * cos(1.638 * t) + depth(a) * t ** 5, radius * sin(a));
    }, () => [0xa9fcfc, 1], i => i / 40);
    // 从伞柄下方垂下卷边口腕，每条边的波数不同。
    for (let j = 0; j < 8; j++) {
        const a = tau * j / 8;
        fronds.loft(48, 10, (i, k) => {
            const t = i / 47, u = k * tau / 10;
            const flare = t + 0.123 * sin(26.74 * t + a);
            const width = i === 47 ? 0 : 0.054 * pow(1 - t, 0.61);
            const r = 0.047 + 0.081 * flare + width * (0.617 * sin(u) + 0.169 * cos(u + t * 48));
            const turn = a + 1.792 * t + 0.217 * cos(16 * t + j) + width * cos(u) * 6;
            return v(r * cos(turn), 0.114 - t * (0.521 + 0.079 * sin(a)), r * sin(turn));
        }, () => [j % 3 === 0 ? 0xffae61 : 0xffdfab, 2], i => i / 47);
    }
    const rng = random(8031);
    for (let j = 0; j < 42; j++) {
        const a = j * tau / 42;
        const end = 0.312 + rng() * 0.367;
        const c = j % 4 === 0 ? 0xffedb4 : 0x65f2ff;
        const width = 0.0018 + rng() * 0.0037;
        fronds.loft(26, 5, (i, k) => {
            const t = i / 25, u = k * tau / 5;
            const r = rim(a) * (0.984 - 0.174 * t);
            const thickness = width * (1 - 0.79 * t);
            return v(r * cos(a) + thickness * cos(u), depth(a) - 0.016 - end * t, r * sin(a) + thickness * sin(u));
        }, () => [c, 3], i => i / 25);
    }
    return {bell, fronds};
}

const drift = `
    float beat=time*2.38;
    float pulse=.5+.5*sin(beat);
    float spread=.938-.113*pulse;
    local.xz*=spread;
    local.y+=max(0.,position.y)*.141*pulse;
    if(tint.a!=1.){
        float d=st.y;
        float a=atan(position.z,position.x);
        local.x+=d*(.063+.069*sin(time*1.446-8.17*d+1.12*sin(a))+.016*sin(15.*d-1.73*time));
        local.z+=d*(.091*sin(a*2.+d*6.-1.56*time)+.038*cos(4.28*d+time));
        local.y+=d*d*.066*sin(beat-3.*d);
    }
`;
const opaline = `
    void main(){
        vec3 V=normalize(sight);
        vec3 n=normalize(normalV);
        float rim=1.-clamp(abs(dot(n,V)),0.,1.);
        float t=st.y;
        float radial=st.x*tau;
        float fold=.5+.5*cos(12.*radial+.415*sin(t*4.));
        float filament=pow(.5+.5*cos(48.*radial+.851*cos(12.*t)),23.);
        float wave=halo(21.*(t-fract(time*.377)));
        float edge=smoothstep(.93,.988,t);
        vec3 c=mix(vec3(.008,.217,.404),vec3(.471,.961,.892),rim);
        c+=vec3(.328,.871,.977)*(.46*fold+.413*filament+.47*wave);
        c+=vec3(.998,.691,.209)*(pow(fold,16.)+edge*.82);
        c+=vec3(.671,.894,1.)*pow(rim,3.);
        gl_FragColor=light(c,clamp(.286+.537*rim+.321*fold+edge+.266*wave,.3,1.));
    }
`;
const silk = `
    void main(){
        float edge=1.-abs(dot(normalize(normalV),normalize(sight)));
        float pulse=.46+.2*cos(18.*st.y-time*2.38);
        vec3 c=pigment.rgb*(.38+pulse+.743*edge);
        if(pigment.a==2.)c+=vec3(.109,.062,.022)*cos(54.*st.y+4.*st.x);
        gl_FragColor=light(c,1.);
    }
`;

// 前后翅分别沿各自的外缘向胸节收拢。纹理坐标取自翅的展开位置，上下拍动不拉伸鳞片。
function wing(side, upper) {
    const outline = upper ? [
        [0.53, 0.446], [0.661, 0.369], [0.837, 0.314], [0.968, 0.301], [0.981, 0.33],
        [0.944, 0.381], [0.914, 0.435], [0.884, 0.477], [0.795, 0.481], [0.551, 0.49],
    ] : [
        [0.575, 0.484], [0.773, 0.49], [0.867, 0.517], [0.883, 0.557], [0.852, 0.597],
        [0.837, 0.637], [0.802, 0.644], [0.722, 0.669], [0.637, 0.649], [0.564, 0.598], [0.527, 0.535],
    ];
    const edge = new CatmullRomCurve3(outline.map(([x, y]) => v(x, y, 0)));
    const b = new Block();
    const surface = (t, p) => {
        const x = (0.018 + t * (p.x - 0.518)) * side;
        const y = 2 * (0.483 - p.y) * t;
        return v(x, y, 0.054 * sin(3.14 * t) + 0.007 * t * cos(y * 34) + (upper ? 0.01 : 0));
    };
    for (let i = 0; i < 44; i++) {
        const p = edge.getPoint(i / 44), q = edge.getPoint((i + 1) / 44);
        for (let j = 0; j < 9; j++) {
            const a = (j + 0.01) / 9.01, z = (j + 1.01) / 9.01;
            b.quad(surface(a, p), surface(a, q), surface(z, q), surface(z, p), 0x88b9fe, 1);
        }
        b.rod(surface(1, p), surface(1, q), 0.0029, 0x75dcff, 2, 0.0029, 5);
    }
    return b.geometry();
}

function thorax() {
    const b = new Block();
    b.ball(0, -0.063, 0, 0.023, 0.129, 0.021, 0x25448b, 2, 18);
    b.ball(0, 0.03, 0, 0.033, 0.069, 0.028, 0x1e3566, 2, 18);
    for (const side of [-1, 1]) {
        let last = v(0, 0.069, 0);
        for (let k = 1; k <= 14; k++) {
            const t = k / 14;
            const a = v(side * (0.045 + t * 0.112) * t, 0.069 + 0.194 * t, 0.053 * sin(1.99 * t));
            b.rod(last, a, 0.0026, 0x62c6e2, 2, 0.0025, 5);
            last = a;
        }
        b.ball(last.x, last.y, last.z, 0.007, 0.009, 0.008, 0xace6ff, 2);
        const tip = v(side * 0.407, -0.482, 0.033);
        b.rod(v(side * 0.293, -0.296, 0.019), tip, 0.0046, 0x735dde, 2);
        b.ball(tip.x, tip.y, tip.z, 0.012, 0.025, 0.01, 0x4d9ddf, 2);
    }
    return b.geometry();
}

const scales = `
    void main(){
        vec3 V=normalize(sight);
        vec3 n=normalize(normalV);
        float rim=1.-clamp(abs(dot(n,V)),0.,1.);
        vec3 c=pigment.rgb;
        if(pigment.a==1.){
            vec2 uv=vec2(2.5+local.x,2.517+.5*local.y);
            vec3 lattice=texture2D(nightAds,uv/3.,-.48).rgb;
            c=mix(lattice,lattice.bgr,.64*rim)*vec3(1.183,1.127,1.117);
            c+=vec3(.209,.314,.677)*rim;
        }else c+=vec3(.303,.359,.476)*rim;
        gl_FragColor=light(c,1.);
    }
`;

export function pavilion(stage, add) {
    const sea = new Group(), garden = new Group();
    stage.add(sea, garden);
    const {bell, fronds} = medusa();
    add(sea, fronds.geometry(), silk, false, drift);
    add(sea, bell.geometry(), opaline, true, drift);
    add(garden, thorax(), scales);
    const wings = [];
    for (const side of [-1, 1])
        for (const upper of [true, false]) {
            const mesh = add(garden, wing(side, upper), scales);
            wings.push({mesh, side, upper});
        }

    return (t, night) => {
        sea.visible = night < 0.608;
        garden.visible = night > 0.392;
        if (sea.visible) {
            sea.scale.setScalar(0.928 * (1 - night / 0.608));
            sea.position.set(-0.076 + 0.066 * cos(t * 0.614), 0.208 + 0.043 * sin(t * 1.19), 0.184);
            sea.rotation.z = 0.146 * sin(t * 1.07);
        }
        if (garden.visible) {
            garden.scale.setScalar(0.903 * (night - 0.392) / 0.608);
            garden.position.set(-0.087 + 0.088 * sin(t * 1.021), 0.102 + 0.067 * sin(t * 1.367), 0.192 + 0.071 * cos(t * 0.784));
            garden.rotation.set(0.069 + 0.113 * sin(t), -0.344 + 0.158 * cos(t * 1.021), -0.271 * cos(t * 1.367));
            for (const {mesh, side, upper} of wings) {
                const phase = t * 5.142 + 0.74 * sin(t * 2.03) + (upper ? 0.24 : 0);
                mesh.rotation.y = -side * (0.089 + (upper ? 0.941 : 0.783) * (0.5 + 0.5 * cos(phase)));
            }
        }
    };
}
