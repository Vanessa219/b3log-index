import {CanvasTexture, ShaderMaterial, Shape, Vector4} from "three";
import {Block, finish, v} from "./geometry.js";
import {random, tau} from "../forest/math.js";
import {shopCenters} from "./retail.js";
import {cast, lettering} from "./lettering.js";

const {metal, timber, lamp, signFace, inscription, glazedTile, perforated, stoneLetter} = finish;
const brass = 0xc88d4c, gilt = 0xf3c77c, copper = 0x9c562d, ivory = 0xffe4af;
const steel = 0x818f95, dark = 0x17232b, ice = 0x7ee9fa;
const {sin, cos} = Math;

export class Fascia extends Block {
    constructor(id, x, y, width, height, base, halo) {
        super();
        this.x = x;
        this.y = y;
        this.z = shopCenters[id];
        this.width = width;
        this.height = height;
        this.halo = halo;
        this.panel(0, 0, -0.135, width, height, 0.203, base, metal, 0.026);
    }

    at(u, y, d) {
        return v(this.x - d, this.y + y, this.z + u);
    }

    panel(u, y, d, width, height, depth, tint, type = metal, r = 0.004) {
        this.casing(this.x - d, this.y + y, this.z + u, depth, height, width, r, tint, type);
    }

    stud(u, y, d, color) {
        const p = this.at(u, y, d);
        this.ball(p.x, p.y, p.z, 0.009, 0.014, 0.014, color, metal, 9);
        this.panel(u, y, d + 0.009, 0.015, 0.0024, 0.002, 0x453023);
    }

    title(word, u, y, h, tracking, depth, tint, edge, type = signFace) {
        const shapes = lettering(word, u, y, h, tracking);
        cast(this, shapes, depth, h * 0.0083, tint, edge, type);
    }

    mount() {
        this.firstLetter = this.faces.length;
        for (const u of [-1.7, 0, 1.7])
            this.light(this.at(u, -0.327, 0.062), this.halo, 1.66, 0.627, v(-0.526, -1, 0));
    }
}

// 黄铜轨道绕过咖啡豆，环在前后交错。最靠外的点嵌进一颗小卫星。
function orbit(b) {
    const x = -0.948, y = -0.014;
    const bean = new Shape();
    bean.moveTo(x - 0.019, y - 0.136);
    bean.bezierCurveTo(x - 0.171, y - 0.111, x - 0.089, y + 0.132, x + 0.048, y + 0.133);
    bean.bezierCurveTo(x - 0.067, y + 0.024, x + 0.037, y - 0.077, x - 0.019, y - 0.136);
    const half = new Shape();
    half.moveTo(x - 0.004, y - 0.138);
    half.bezierCurveTo(x + 0.094, y - 0.136, x + 0.183, y + 0.101, x + 0.062, y + 0.129);
    half.bezierCurveTo(x - 0.025, y + 0.045, x + 0.09, y - 0.042, x - 0.004, y - 0.138);
    cast(b, [bean, half], 0.089, 0.0047, gilt, copper, inscription);
    for (const [angle, phase, width, color] of [[0.426, 0, 0.014, gilt], [2.086, 1.431, 0.011, brass]]) {
        const curve = (a, r = 0) => {
            const u = (0.318 + r) * cos(a), v0 = (0.171 + r) * sin(a);
            return b.at(x + cos(angle) * u - sin(angle) * v0, y + sin(angle) * u + cos(angle) * v0,
                0.089 + 0.053 * cos(a + phase));
        };
        b.loft(97, 10, (i, j) => {
            const a = i * tau / 96, t = j * tau / 10;
            const p = curve(a, cos(t) * width);
            p.x += sin(t) * width;
            return p;
        }, () => [color, metal]);
        for (const a of [0, Math.PI]) {
            const p = curve(a);
            b.rod(b.at(p.z - b.z, p.y - b.y, -0.011), p, 0.009, copper, metal, 0.007, 8);
        }
        if (!phase) {
            const p = curve(0.497);
            b.ball(p.x, p.y, p.z, 0.039, 0.039, 0.039, ivory, signFace, 17);
        }
    }
}

function roasters() {
    const b = new Fascia(1, 3.056, 3.013, 4.624, 0.898, 0x34251f, 0xffaf60);
    const rand = random(8851);
    // 带拼缝的深胡桃木、双层金属收口与埋头螺钉。
    for (let i = -24; i <= 24; i++) {
        const wood = [0x603d2c, 0x5a392a, 0x66422e, 0x55392b][Math.floor(rand() * 4)];
        b.panel(i * 0.092, 0, -0.017 - 0.0018 * rand(), 0.089, 0.821, 0.038, wood, timber, 0.0043);
    }
    for (const side of [-1, 1]) {
        b.panel(0, side * 0.419, -0.007, 4.606, 0.054, 0.078, 0x77422b, metal, 0.011);
        b.panel(0, side * 0.392, 0.036, 4.584, 0.012, 0.017, brass);
        b.panel(0, side * 0.366, 0.007, 4.472, 0.005, 0.009, brass);
        b.panel(side * 2.276, 0, 0.004, 0.044, 0.802, 0.067, 0x905734, metal, 0.011);
        b.panel(side * 2.235, 0, 0.007, 0.008, 0.737, 0.011, gilt);
        b.panel(side * 1.675, -0.026, 0.012, 0.558, 0.008, 0.023, brass);
        for (const y of [-0.33, 0.33]) b.stud(side * 2.202, y, 0.009, gilt);
    }
    b.panel(0, 0.385, 0.026, 4.402, 0.007, 0.014, ivory, lamp);
    b.mount();
    orbit(b);
    b.title("Orbit", 0.341, -0.153, 0.429, 0.057, 0.081, ivory, 0xb37742);
    b.title("COFFEE  ROASTERS", 0.363, -0.306, 0.078, 0.0227, 0.024, gilt, copper, inscription);
    return b;
}

function studio() {
    const b = new Fascia(0, 3.349, 3.062, 5.537, 0.794, dark, 0x6ae7fc);
    b.panel(0, 0, -0.021, 5.391, 0.729, 0.042, 0x24313d, perforated);
    for (const side of [-1, 1]) {
        b.panel(0, side * 0.369, -0.006, 5.503, 0.047, 0.081, steel, metal, 0.013);
        b.panel(side * 2.711, 0, -0.014, 0.097, 0.714, 0.136, 0x354650, metal, 0.019);
        for (let i = 0; i < 17; i++)
            b.panel(side * (1.896 + i * 0.045), 0, 0.022, 0.021, 0.677, 0.103, i % 5 ? 0x455a66 : steel);
        for (const y of [-0.28, 0.28]) b.stud(side * 2.714, y, 0.058, steel);
    }
    for (const t of [-1, 1])
        b.panel(0.375 + t * 0.746, -0.243, 0.014, 0.213, 0.009, 0.019, ice, lamp);
    b.mount();
    // 三块不同进深的折角型材合围成开口三角形，留出一条透光缝。
    const mark = (pts, depth, color) => {
        const shape = new Shape();
        shape.moveTo(pts[0][0], pts[0][1]);
        for (const p of pts.slice(1)) shape.lineTo(...p);
        shape.closePath();
        cast(b, [shape], depth, 0.005, color, steel, signFace);
    };
    mark([[-1.487, -0.23], [-1.225, 0.243], [-1.125, 0.243], [-1.393, -0.23]], 0.122, 0x70cef0);
    mark([[-1.091, 0.221], [-0.837, -0.23], [-0.942, -0.23], [-1.145, 0.135]], 0.074, 0xe0f7ff);
    mark([[-1.278, -0.15], [-1.041, -0.15], [-0.996, -0.23], [-1.323, -0.23]], 0.093, 0x49b4d1);
    b.title("AXIOM", 0.374, -0.114, 0.363, 0.044, 0.073, 0xc3effe, 0x637984);
    b.title("ROBOTICS / SERVICE", 0.375, -0.276, 0.066, 0.021, 0.026, 0x7ed9ee, steel, inscription);
    return b;
}


// 两侧的橄榄枝由弯曲铜带锻成；中央脊线和卷起的叶尖都在字面前方。
function sprig(b, side) {
    const at = (t) => b.at(side * (1.133 + 0.694 * t), -0.211 + t * t * 0.359, 0.062 + 0.011 * cos(4 * t));
    for (let k = 0; k < 24; k++) b.rod(at(k / 24), at((k + 1) / 24), 0.0069 - k * 0.00019, gilt, metal);
    for (let j = 0; j < 11; j++) {
        const p = at((j + 1) / 12), odd = j % 2;
        const angle = odd ? 1.355 + j * 0.052 : -0.225 + j * 0.069;
        const f = v(-0.139, sin(angle), side * cos(angle));
        const lateral = v(0, cos(angle), -side * sin(angle));
        const length = 0.134 + 0.052 * sin((j + 1) * 0.619);
        const coord = (i, u) => {
            const t = i / 7, width = 0.039 * sin(t * Math.PI);
            const q = p.clone().addScaledVector(f, length * t).addScaledVector(lateral, width * (u + 0.372));
            q.x += width * (0.506 * Math.abs(u) - 0.727);
            return q;
        };
        for (const u of [-1, 1])
            for (let i = 0; i < 7; i++)
                b.quad(coord(i, 0), coord(i + 1, 0), coord(i + 1, u), coord(i, u), u < 0 ? 0xc39457 : gilt, metal);
        if (!odd) b.ball(p.x - 0.004, p.y, p.z, 0.026, 0.026, 0.026, ivory, inscription, 9);
    }
}

function florist() {
    const b = new Fascia(2, 3.243, 3.107, 5.536, 0.709, 0x19332f, 0xffda86);
    const rand = random(30398);
    for (let i = -32; i <= 32; i++) {
        const tint = [0x1a4c46, 0x184b43, 0x24534c, 0x234942][Math.floor(rand() * 4)];
        b.panel(i * 0.0832, 0, -0.02, 0.081, 0.655, 0.041, tint, glazedTile, 0.0152);
    }
    for (const sign of [-1, 1]) {
        b.panel(0, sign * 0.333, -0.009, 5.531, 0.041, 0.096, 0x6e5543, metal, 0.011);
        b.panel(0, sign * 0.317, 0.038, 5.452, 0.011, 0.015, gilt);
        b.panel(sign * 2.714, 0, -0.001, 0.047, 0.671, 0.056, brass);
        for (const y of [-0.273, 0.273]) b.stud(sign * 2.716, y, 0.028, gilt);
    }
    b.mount();
    for (const side of [-1, 1]) sprig(b, side);
    b.title("VERDE", 0, -0.117, 0.335, 0.088, 0.075, 0xffeec4, 0xb08947, stoneLetter);
    b.title("FLOWERS + PRODUCE", 0, -0.254, 0.067, 0.022, 0.024, gilt, 0xb79355, inscription);
    return b;
}

export function storefronts(place) {
    for (const make of [studio, roasters, florist]) place(make());
}

// 仅将实体字与浮雕投到背板上生成遮挡场。红通道控制接触暗部和夜间背光，绿通道沿阳光方向投影。
// 取同一场的不同层级获得软边，侧视、仰视时仍与几何轮廓吻合。
function occluders(b, sun) {
    const canvas = document.createElement("canvas");
    canvas.width = 2048;
    canvas.height = 512;
    const g = canvas.getContext("2d");
    g.translate(canvas.width / 2, canvas.height / 2);
    g.scale(canvas.width / b.width, -canvas.height / b.height);
    g.globalCompositeOperation = "lighter";
    const u = [], y = [], {xyz} = b;
    for (const lit of [false, true]) {
        g.beginPath();
        for (let i = b.firstLetter; i < b.faces.length; i += 3) {
            for (let j = 0; j < 3; j++) {
                const k = b.faces.array[i + j] * 3;
                const d = lit ? (b.x - xyz[k]) / sun.x : 0;
                u[j] = xyz[k + 2] - b.z + sun.z * d;
                y[j] = xyz[k + 1] - b.y + sun.y * d;
            }
            if ((u[1] - u[0]) * (y[2] - y[0]) <= (y[1] - y[0]) * (u[2] - u[0])) continue;
            g.moveTo(u[0], y[0]);
            g.lineTo(u[1], y[1]);
            g.lineTo(u[2], y[2]);
            g.closePath();
        }
        g.fillStyle = lit ? "#00ff00" : "#ff0000";
        g.fill();
    }
    return new CanvasTexture(canvas);
}

export function fasciaMaterial(options, b) {
    return new ShaderMaterial({
        ...options,
        fragmentShader: relief,
        uniforms: {
            ...options.uniforms,
            shadeMap: {value: occluders(b, options.uniforms.sun.value)},
            board: {value: new Vector4(b.z, b.y, b.width, b.height)},
            backing: {value: b.x},
            halo: {value: v(b.halo >> 16, (b.halo >> 8) & 255, b.halo & 255).divideScalar(255)},
        },
    });
}

const relief = `
    varying vec3 point, norm;
    varying vec2 st;
    varying vec4 paint;
    uniform highp sampler2DShadow depthMap;
    uniform sampler2D wood,shadeMap;
    uniform vec4 board;
    uniform vec3 sun,halo;
    uniform float night,backing;
    uniform mat4 lightSpace;
    float n2(vec2 p){
        vec3 a=fract(p.xyx*vec3(.103,.127,.984));
        a+=dot(a,a.yzx+19.143);
        return fract(a.x*a.y+a.z);
    }
    float dust(vec2 p){
        vec2 x=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        float a=mix(n2(x),n2(x+vec2(1.,0.)),f.x);
        float b=mix(n2(x+vec2(0.,1.)),n2(x+vec2(1.)),f.x);
        return mix(a,b,f.y);
    }
    float sunlit(vec3 N){
        if(night>=1.||dot(N,sun)<.001)return 0.;
        vec3 p=(lightSpace*vec4(point+.009*N,1.)).xyz*.5+.5;
        p.z-=.000084;
        vec3 u=vec3(.000361,.000133,0.),w=u*vec3(-1.,1.,0.);
        return .25*(texture(depthMap,p+u)+texture(depthMap,p-u)+texture(depthMap,p+w)+texture(depthMap,p-w));
    }
    void main(){
        int kind=int(paint.a+.5);
        vec3 N=normalize(norm);
        vec3 V=normalize(cameraPosition-point);
        if(dot(N,V)<0.)N=-N;
        vec3 R=reflect(-V,N);
        vec2 local=point.zy-board.xy;
        vec2 coord=local/board.zw+.5;
        vec2 plane=abs(N.x)>.55?local:vec2(point.x,abs(N.y)>.707?point.z:point.y);
        float d=backing-point.x;
        float sky=clamp(.591+.384*N.y-.332*N.x,.032,1.);
        float incident=sunlit(N)*max(0.,dot(N,sun));
        vec3 key=vec3(1.,.853,.647);
        vec3 day=mix(vec3(.283,.22,.177),vec3(.647,.706,.733),sky)+key*incident*.619;
        vec3 lamp=mix(vec3(.175,.196,.263),vec3(.274,.339,.43),sky)+halo*(.141+.19*max(.0,-N.y));
        vec3 light=mix(day,lamp,night);
        float flecks=dust(plane*461.)-.5;
        float stroke=dust(plane*vec2(21.,682.))-.5;
        float rim=pow(1.-clamp(dot(N,V),0.,1.),3.);
        float soft=pow(max(.0,dot(R,vec3(-.379,.847,-.37))),11.);
        float sill=pow(max(.0,dot(R,vec3(-.596,-.71,.371))),13.);
        float ribbon=pow(max(0.,1.-abs(R.y-.327)),26.);
        vec3 glint=vec3(.699,.853,1.)*(.31*soft+.094*ribbon)+halo*(.18*sill+.117*rim);
        vec3 albedo=paint.rgb;
        vec3 color=albedo*light;
        if(kind==28 || kind==88 || kind==89){
            vec2 shadow=textureLod(shadeMap,coord,2.42).rg;
            vec2 wrap=textureLod(shadeMap,coord,4.27).rg;
            float pool=textureLod(shadeMap,coord,5.41).r;
            float shelter=.53*shadow.r+.41*wrap.r+.136*pool;
            float lip=smoothstep(.312,.518,abs(coord.y-.5));
            float contact=clamp(1.-shelter-.446*lip,.137,1.);
            if(kind==28){
                vec2 q=local*vec2(.392,1.681);
                vec3 timber=textureGrad(wood,.009+.478*fract(q),dFdx(q)*.478,dFdy(q)*.478).rgb;
                float streak=dust(local*vec2(566.,19.));
                albedo*=.572+.732*timber+.152*streak+.057*flecks;
            }else if(kind==88){
                float patina=dust(local*vec2(38.,11.));
                albedo*=.857+.312*patina+.071*flecks;
                albedo+=vec3(.103,.176,.159)*pow(abs(N.z),3.);
            }else{
                vec2 q=local*61.93;
                q.x+=.5*mod(floor(q.y),2.);
                float aa=max(.027,min(.177,length(fwidth(local))*36.));
                float opening=1.-smoothstep(.198-aa,.198+aa,length(fract(q)-.5));
                albedo*=(1.-.556*opening)+.14*stroke;
            }
            float sunShadow=.622*shadow.g+.37*wrap.g;
            float ao=mix(contact,1.-.28*lip,night*.716);
            color=albedo*light*ao*(1.-sunShadow*(.357+.31*incident)*(1.-night));
            color+=glint*(kind==88?.416:.117)*ao;
            color+=halo*(.224*wrap.r+.514*pool+.112*shadow.r)*(.014+night);
            color+=halo*pow(smoothstep(.811,1.,coord.y),3.)*.126*night;
        }else if(kind==5){
            color=albedo*(.99+.217*night);
        }else if(kind==90 || kind==92){
            float stone=kind==92?.143:.032;
            float noise=stone*(.54*flecks+.46*(dust(plane*186.)-.5));
            vec3 surface=light*.397+vec3(.637)+vec3(noise);
            vec3 glow=kind==90?vec3(1.11)+halo*.093:vec3(.841)+halo*.143;
            color=albedo*mix(surface,glow,night)+glint*.137;
        }else{
            float satin=.896+.097*stroke+.054*flecks;
            float sheen=.26+.44*pow(abs(R.y),2.)+.207*pow(max(.0,-R.x),4.);
            float contact=smoothstep(.001,.043,d);
            color=albedo*(light+sheen*vec3(.241,.233,.207))*satin*(.72+.28*contact);
            color+=glint*(.58+.267*contact)+albedo*(.102*rim+.061*stroke);
            if(kind==91)color+=albedo*(.204+.349*night);
            if(d>.005)color+=halo*night*(.048+.134*(1.-contact));
        }
        float fog=1.-exp(-max(0.,length(cameraPosition-point)-5.)*.0032);
        color=mix(color,mix(vec3(.661,.762,.836),vec3(.138,.14,.271),night),fog);
        float peak=max(max(color.r,color.g),color.b);
        float excess=max(0.,peak-.794);
        color*=1.-excess*excess/(max(.001,peak)*(.368+excess));
        gl_FragColor=vec4(color,1.);
    }
`;
