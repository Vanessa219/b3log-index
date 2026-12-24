import {CatmullRomCurve3} from "three";
import {Block, v} from "./geometry.js";
import {tau} from "../forest/math.js";

const {cos, sin} = Math;

// 座头鲸从吻端到尾柄的截面。横向张开的尾鳍和两侧长胸鳍接在同一条可弯曲的脊线上。
function humpback() {
    const b = new Block();
    const lateral = new CatmullRomCurve3([
        [-1, 0, 0], [-0.98, 0.076, 0.07], [-0.91, 0.126, 0.115], [-0.765, 0.169, 0.152],
        [-0.56, 0.196, 0.174], [-0.366, 0.209, 0.178], [-0.22, 0.221, 0.161], [0.04, 0.193, 0.144],
        [0.196, 0.151, 0.116], [0.408, 0.106, 0.071], [0.656, 0.066, 0.038], [0.791, 0.027, 0.043],
        [0.88, 0, 0],
    ].map(p => v(...p)));
    const spine = x => 0.028 * sin(3.98 * x) + 0.047 * x * x;
    const section = (t, u) => {
        const {x, y, z} = lateral.getPoint(t);
        const height = t === 0 || t === 1 ? 0 : y * cos(u);
        const across = t === 0 || t === 1 ? 0 : z * sin(u);
        return v(x, spine(x) + height, across);
    };
    const ice = 0xb6edff;
    b.loft(79, 52, (i, j) => section(i / 78, j * tau / 52), () => [ice, 1]);
    for (const side of [-1, 1]) {
        // 下颌线从吻端延伸至眼前，上颚的结节沿线排列。
        let last = section(0.01, side * 1.264);
        for (let j = 1; j <= 30; j++) {
            const t = j / 30;
            const u = side * (1.264 + 0.214 * t + 0.09 * sin(t * 3.24));
            const q = section(0.01 + 0.355 * t, u);
            b.rod(last, q, 0.0045, 0x012243, 6, 0.004, 6);
            if (j % 3 === 0) {
                const n = section(0.014 + 0.254 * t, u * 0.79);
                b.ball(n.x, n.y, n.z, 0.009, 0.007, 0.008, ice, 5);
            }
            last = q;
        }
        const eye = section(0.373, side * 1.624);
        b.ball(eye.x, eye.y, eye.z, 0.021, 0.016, 0.012, 0x00152b, 6, 16);
        b.ball(eye.x - 0.004, eye.y + 0.004, eye.z + side * 0.011, 0.006, 0.005, 0.005, 0xc9feff, 7, 12);
        // 窄柄过渡到后掠的尾叶，外缘逐渐变薄。胸鳍前缘有不等大的结节。
        for (const fluke of [false, true]) {
            b.loft(41, 14, (i, j) => {
                const t = i / 40;
                const a = j * tau / 14;
                const s = i === 0 || i === 40 ? 0 : Math.pow(sin(Math.PI * t), 0.638);
                if (fluke) {
                    const x = 0.798 + 0.232 * t * t + 0.109 * s * cos(a);
                    return v(x, 0.051 + 0.022 * s * sin(a) + 0.085 * t * t, side * 0.368 * t);
                }
                const ridge = 0.008 * sin(t * 61) * s * Math.max(0, -cos(a));
                const x = -0.341 + 0.351 * t + 0.101 * cos(a) * s + ridge;
                return v(x, -0.059 - 0.124 * t - 0.094 * s + 0.024 * s * sin(a),
                    side * (0.134 + 0.446 * t));
            }, () => [ice, fluke ? 2 : 3]);
        }
    }
    b.loft(15, 12, (i, j) => {
        const t = i / 14;
        const size = i === 14 ? 0 : (1 - t) ** 1.49;
        return v(0.255 + t * 0.166 + size * cos(j * tau / 12) * 0.126,
            0.135 + t * 0.086, size * sin(j * tau / 12) * 0.041);
    }, () => [ice, 4]);
    return b.geometry();
}

const swim = `
    float w=smoothstep(-.347,1.06,position.x);
    float phase=time*1.59-3.04*w;
    local.y+=.209*w*sin(phase);
    local.z+=.077*w*cos(phase);
    float slope=3.36*sqrt(max(0.,w*(1.-w)));
    n.x-=slope*(.209*n.y*(sin(phase)-3.04*w*cos(phase))+.077*n.z*(cos(phase)+3.04*w*sin(phase)));
    // 尾柄的扭转逐渐传到尾叶根部，远近两叶不会同时变成一道细线。
    float roll=smoothstep(.46,.846,position.x)*(.539+.181*cos(phase));
    mat2 fluke=mat2(cos(roll),sin(roll),-sin(roll),cos(roll));
    local.yz+=(fluke*(position.yz-vec2(.061,0.))-(position.yz-vec2(.061,0.)));
    n.yz=fluke*n.yz;
    if(tint.a==3.){
        float fin=smoothstep(.129,.61,abs(position.z));
        local.y+=.117*fin*sin(time*1.59+1.466*sign(position.z));
    }
`;

const skin = `
    void main(){
        vec3 V=normalize(sight);
        vec3 n=normalize(normalV);
        n=faceforward(n,-V,n);
        float rim=1.-clamp(dot(V,n),0.,1.);
        float top=dot(n,normalize(vec3(.158,.83,.385)));
        float depth=clamp(.52+.87*local.z,.1,.99);
        float low=smoothstep(-.31,.19,n.y);
        vec3 c=mix(vec3(.087,.667,.891),vec3(.009,.091,.202),low);
        float wave=cloud(vec2(5.*local.x+time*.12,17.*local.y+local.z*3.7));
        float scale=cloud(local.xy*vec2(59.,117.));
        float v=local.x+.31*local.z;
        float caustic=sin(21.*v+time*.75+wave*3.)+cos(27.*local.y+2.084*wave+time);
        if(pigment.a<1.5){
            // 喉褶沿身体前半段向后收束。
            float throat=(.061-.139*min(0.,local.x+.631)-local.y);
            float angle=atan(abs(local.z),throat+.007);
            float groove=pow(.5+.5*cos(48.*angle+local.x*3.6),3.);
            float belly=(1.-smoothstep(-.49,.119,local.x))*smoothstep(.031,.143,throat);
            c=mix(c,vec3(.481,.928,1.)*(.819-.51*groove),belly);
        }
        c*=.536+.14*wave+.23*scale+.295*max(top,0.)+.21*depth;
        c+=vec3(.242,.726,1.)*halo(5.1*caustic)*(.163+.411*max(0.,top));
        vec2 speck=vec2(local.x+local.z*.619,local.y)*vec2(89.,107.);
        float dots=smoothstep(.867,.988,grain(floor(speck)))*halo(5.*length(fract(speck)-.5));
        c+=vec3(.479,.921,1.)*(.65*dots+.551*rim*rim);
        c+=vec3(.029,.12,.237)*smoothstep(.7,.928,scale);
        if(pigment.a>4.5)c=pigment.rgb*(pigment.a==5.?.617:1.);
        gl_FragColor=light(c,1.);
    }
`;

export function aquarium(stage, add) {
    const whale = add(stage, humpback(), skin, false, swim);
    // 随尾击略微抬胸，向玻璃前探身，回落时胸鳍掠过鱼群。
    return (t, night) => {
        const appear = 1 - Math.min(1, night * 1.76);
        whale.visible = appear > 0.01;
        if (!whale.visible) return;
        const a = t * 0.459;
        const breath = sin(1.59 * t);
        whale.scale.setScalar(appear * 0.368);
        whale.position.set(-0.059 - 0.056 * sin(a), 0.003 + 0.024 * cos(a) - 0.009 * breath, 0.132 * appear);
        whale.rotation.set(0.318 + 0.265 * sin(a), -0.048 + 0.167 * cos(a), -0.067 - 0.112 * cos(a) + 0.043 * breath, "YZX");
    };
}
