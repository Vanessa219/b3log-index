import {Block, v} from "./geometry.js";
import {random} from "../forest/math.js";

const {cos, sin} = Math;

function latte() {
    const b = new Block(), rng = random(734);
    const clear = 0xbadfff;
    b.lathe(0, 0, [
        [0, -0.244, clear, 1], [0.117, -0.244, clear, 1], [0.129, -0.239, clear, 1],
        [0.135, -0.225, 0x7d3824, 2], [0.143, -0.159, 0x7d3824, 2],
        [0.168, 0.136, 0x7d3824, 2], [0.17, 0.175, 0xffebc1, 3],
        [0.174, 0.203, 0xffebc1, 3], [0.176, 0.212, clear, 1], [0.173, 0.219, clear, 1],
        [0.165, 0.219, 0xffebc1, 3], [0.158, 0.213, 0xffebc1, 3], [0, 0.224],
    ], 80);
    for (let j = 0; j < 121; j++) {
        const p = 0.15 * Math.sqrt(rng()), a = j * 2.4, r = 0.008 + rng() * 0.009;
        b.ball(p * cos(a), 0.222 - p * 0.041, p * sin(a), r, r * 0.8, r, 0xffe7bf, 3, 7);
    }
    return b.geometry();
}

// 从液体中缓慢析出的焦糖色云纹。竖棱折光同杯体一起转动，杯沿和泡沫使用不同的高光宽度。
const crema = `
    void main(){
        float rim=1.-clamp(abs(dot(normalize(sight),normalize(normalV))),0.,1.);
        float a=tau*st.x;
        float h=local.y+.22;
        float air=cloud(vec2(5.*sin(a)+local.z*18.+h*3.1,h*17.+time*.262));
        float crest=cloud(vec2(cos(a)*9.,local.y*11.+air*.66-time*.644));
        float milk=.057+.092*cos(time*.664)+.109*air+.034*crest;
        float shadow=.72+.203*cos(2.*a+.738);
        vec3 c;
        if(pigment.a==2.){
            vec3 cocoa=mix(vec3(.424,.126,.025),vec3(.922,.436,.095),.68*air+.29*crest);
            c=mix(cocoa,vec3(1.096,.895,.621),1.-smoothstep(milk-.057,milk+.056,h));
            c*=shadow+.116*cos(32.*a);
        }else if(pigment.a==3.){
            c=pigment.rgb*(1.03+.137*air-.172*rim);
        }else c=vec3(.913,.926,.889)*(.64+.311*cos(24.*a)+.346*rim);
        vec3 R=reflect(-normalize(sight),normalize(normalV));
        float glint=halo(11.*(R.x+.72))+.479*halo(21.*(R.x-.42));
        c+=vec3(.97,.91,.827)*(.387*glint+.281*rim);
        gl_FragColor=light(c,1.);
    }
`;

// 瓶肩、底棱、磨口与切面塞分层倒角，金属铭牌在瓶身外。
function flacon() {
    const b = new Block();
    const gold = 0xeab75d, glass = 0xffdf91;
    const cut = (y, w, d, k) => [
        [-w + k, d], [w - k, d], [w, d - k], [w, -d + k],
        [w - k, -d], [-w + k, -d], [-w, -d + k], [-w, d - k],
    ].map(([x, z]) => v(x, y, z));
    function facets(levels) {
        let last;
        for (const [y, w, d, k, tone, kind] of levels) {
            const loop = cut(y, w, d, k);
            for (let j = 0; j < 8; j++) {
                const next = (j + 1) % 8;
                if (last) b.quad(last[j], last[next], loop[next], loop[j], tone, kind);
                if (!last || y === levels[levels.length - 1][0]) {
                    const mid = v(0, y, 0);
                    b.quad(mid, loop[j], loop[next], mid, glass, 1);
                }
            }
            last = loop;
        }
    }
    facets([
        [-0.222, 0.131, 0.084, 0.02],
        [-0.199, 0.157, 0.106, 0.036, glass, 1],
        [-0.182, 0.158, 0.107, 0.036, glass, 1],
        [0.071, 0.158, 0.107, 0.038, 0xfc7c11, 2],
        [0.099, 0.126, 0.087, 0.029, glass, 1],
        [0.114, 0.059, 0.047, 0.025, glass, 1],
    ]);
    b.lathe(0, 0, [
        [0.043, 0.108, gold, 3], [0.054, 0.117, gold, 3], [0.054, 0.141, 0x5e2509, 3],
        [0.055, 0.145, gold, 3], [0.046, 0.167, gold, 3], [0.037, 0.179],
    ], 28);
    facets([
        [0.161, 0.049, 0.049, 0.023],
        [0.208, 0.114, 0.084, 0.04, glass, 1],
        [0.228, 0.106, 0.073, 0.032, glass, 1],
        [0.25, 0.086, 0.061, 0.025, glass, 1],
    ]);
    b.box(0, -0.025, 0.109, 0.103, 0.116, 0.005, gold, 3);
    b.box(0, -0.025, 0.113, 0.09, 0.103, 0.004, 0x341711, 0);
    b.box(-0.02, -0.025, 0.117, 0.008, 0.074, 0.004, gold, 3);
    for (const i of [-1, 0, 1]) b.box(-0.002, -0.025 + i * 0.033, 0.117, 0.043, 0.006, 0.003, gold, 3);
    return b.geometry();
}

const amber = `
    void main(){
        vec3 eye=normalize(sight), n=normalize(normalV);
        vec3 R=reflect(-eye,n);
        float edge=1.-abs(dot(eye,n));
        vec2 q=vec2(.521,.528)+R.xy*.381;
        vec3 room=texture2D(nightAds,vec2(q.x,1.-q.y)/3.,.75).rgb;
        float spec=halo(37.*(R.x-.543))+.392*halo(15.*(R.x+.396));
        vec3 c=pigment.rgb;
        if(pigment.a==1.){
            c=c*(.218+1.221*room+.366*edge)+spec+.189*edge;
        }else if(pigment.a==2.){
            vec2 p=local.xy;
            float sun=halo(6.*length(p-vec2(.118*cos(time*.93),-.167)));
            float ray=halo(132.*(p.y+.663*p.x+.164-.091*cos(.66*time)));
            float bevel=halo(143.*(abs(p.x)-.111));
            c=mix(vec3(.204,.034,.006),vec3(1.186,.414,.022),sun);
            c+=vec3(1.,.683,.168)*(ray*.748+bevel*.629+edge*.461);
            c+=room*.34+spec*.311;
        }else if(pigment.a==3.)c=c*(.664+.98*spec+.617*edge);
        gl_FragColor=light(c,1.);
    }
`;

export function windowDisplay(stage, add) {
    const drink = add(stage, latte(), crema);
    const perfume = add(stage, flacon(), amber);
    return (t, night) => {
        drink.visible = night < 0.515;
        perfume.visible = night > 0.485;
        if (drink.visible) {
            drink.position.set(-0.058, 0.048 + 0.012 * cos(1.55 * t), 0.195);
            drink.rotation.set(0.382, 0.346 * t, -0.163 + 0.137 * sin(t * 0.946), "ZXY");
            drink.scale.setScalar(0.974 * (1 - night / 0.515));
        }
        if (perfume.visible) {
            perfume.position.set(0.043, 0.101 + 0.011 * sin(0.862 * t), 0.21);
            perfume.rotation.set(-0.045, 0.284 + 0.596 * sin(0.728 * t), 0.056 * cos(t * 0.618));
            perfume.scale.setScalar((night - 0.485) / 0.515);
        }
    };
}
