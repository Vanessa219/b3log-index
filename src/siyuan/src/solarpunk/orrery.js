import {Group, MathUtils, PlaneGeometry, SphereGeometry} from "three";
import {Block, v} from "./geometry.js";
import {tau} from "../forest/math.js";

// 四条实体环带随赤道倾斜，远弧被球体遮住，近弧的影子落在行星上。
const globe = `
    void main(){
        vec3 n=normalize(local);
        vec3 V=normalize(sight);
        vec3 N=normalize(normalV);
        float rim=1.-clamp(dot(V,N),0.,1.);
        float lat=n.y;
        float east=atan(n.x,n.z)+time*.146;
        float wind=cloud(vec2(sin(east)*4.+lat*17.,lat*62.));
        float bands=lat+.011*wind+.007*sin(17.*lat+2.*east)+.002*cos(east*11.+33.*lat);
        float storms=.13*cos(29.*bands)+.177*sin(41.*bands)+.098*cos(127.*bands)+.081*wind;
        float veil=cloud(vec2(3.*sin(east)+.681*time,28.*bands));
        vec3 sand=mix(vec3(.646,.323,.163),vec3(1.23,1.061,.771),.458+storms+.285*veil);
        sand+=vec3(.021,.136,.221)*smoothstep(.24,.82,abs(lat));
        vec3 L=normalize(vec3(-.876,.357,.369));
        float lambert=dot(n,L);
        vec3 u=n-L*(n.y/L.y);
        float ringShadow=smoothstep(1.14,1.33,length(u))*(1.-smoothstep(1.52,1.97,length(u)));
        float lum=1.-.42*ringShadow*step(n.y,0.);
        vec3 c=sand*(vec3(.089,.071,.115)+lum*pow(max(0.,lambert+.21),.739));
        c+=vec3(.193,.359,.546)*rim*rim+vec3(.61,.405,.12)*pow(rim,5.);
        // 夜场的月面掩过光球，掠射光从一侧收窄到一颗钻石。
        float angle=atan(N.y,N.x)+.533*time;
        float bite=.5+.5*cos(time*.41);
        float flare=pow(clamp(.5+.5*cos(angle),0.,1.),5.);
        float edge=pow(clamp(rim,0.,1.),2.+7.*bite);
        vec3 umbra=vec3(.016,.005,.028)+vec3(.077,.014,.007)*rim;
        umbra+=vec3(1.,.396,.08)*edge*(.52+flare*2.8);
        gl_FragColor=light(mix(c,umbra,night),1.);
    }
`;
const dust = `
    void main(){
        float r=length(local.xy);
        float t=atan(local.y,local.x);
        float small=sin(247.*r+cos(64.*r))*.13+.084*sin(77.*r)+.04*sin(r*731.);
        float belts=cloud(vec2(45.*r,sin(t-.36*time)));
        float bands=.71+small+.415*belts;
        float lit=1.-.84*smoothstep(-.02,.11,local.x)*smoothstep(.314,1.,local.y);
        vec3 color=mix(vec3(.906,.572,.302),vec3(.95,.872,.714),belts);
        color+=vec3(.221,.276,.311)*halo(93.*(r-1.337));
        gl_FragColor=light(color*lit*bands*(.91+.13*sin(t+.27*time)),1.);
    }
`;
const satellite = `
    void main(){
        vec3 n=normalize(local);
        float albedo=cloud(11.*n.xy)+.475*cloud(35.*n.yz);
        vec3 N=normalize(normalV);
        float sun=max(0.,dot(N,normalize(vec3(-.824,.374,.499))));
        gl_FragColor=light(vec3(1.,.898,.696)*(.56+.368*albedo)*(.187+sun),1.);
    }
`;
const corona = `
    void main(){
        float r=length(local.xy);
        float angle=atan(local.y,local.x);
        float roll=angle+time*.533;
        float fringe=.031*sin(31.*angle+1.67*time)+.019*cos(55.*angle-time*1.457);
        float star=pow(clamp(.5+.5*cos(roll),0.,1.),47.);
        float edge=halo(21.*(r-1.012-fringe));
        float plume=halo((r-1.01)*(4.2+1.77*sin(23.*angle+time)));
        float point=star*halo((r-1.04)*11.);
        float fade=smoothstep(.89,1.009,r)*(1.-smoothstep(1.32,1.62,r));
        vec3 c=vec3(1.,.173,.019)*plume+vec3(1.,.619,.086)*edge+vec3(1.6,1.3,.84)*point;
        gl_FragColor=light(c,night*fade*min(1.,.738*edge+.931*plume+point));
    }
`;
export function planetarium(stage, add) {
    const pivot = new Group();
    stage.add(pivot);
    const system = new Group();
    pivot.add(system);
    const globeMesh = add(system, new SphereGeometry(1, 96, 64), globe);
    globeMesh.scale.y = 0.938;
    const equator = new Group();
    system.add(equator);
    const rings = [[1.136, 1.27], [1.295, 1.723], [1.782, 2.043], [2.084, 2.113]];
    // 四组环带共用一次绘制，留空的环缝沿物理半径断开。
    const bands = new Block();
    const up = v(0, 0, 1);
    for (const pair of rings) {
        const start = bands.xyz.length / 3;
        const count = 192;
        for (let j = 0; j < count; j++) {
            const a = tau * j / count;
            for (const r of pair) bands.point(v(r * Math.cos(a), r * Math.sin(a), 0), up, 0xffffff, 0, 0, 0);
            const i = start + 2 * j, k = start + 2 * ((j + 1) % count);
            bands.faces.push(i, i + 1, k, k, i + 1, k + 1);
        }
    }
    add(equator, bands.geometry(), dust).rotation.x = -Math.PI / 2;
    const satellites = [0.118, 0.073].map(r => add(equator, new SphereGeometry(r, 24, 16), satellite));
    const flare = add(pivot, new PlaneGeometry(3.31, 3.31), corona, true);
    const eye = v();
    flare.onBeforeRender = (renderer, scene, camera) => {
        // 日冕面向实际视线，斜望楼角时也保持在月球轮廓上。
        flare.lookAt(camera.getWorldPosition(eye));
        flare.updateMatrixWorld();
    };
    pivot.scale.setScalar(0.157);
    return (t, night) => {
        pivot.position.set(0.012 + 0.018 * Math.sin(t * 0.36), -0.031 + 0.012 * Math.cos(t * 0.475), 0.064);
        system.rotation.set(0.452 + 0.095 * Math.sin(t * 0.33), 0, 0.285 + 0.11 * Math.cos(t * 0.248), "ZXY");
        globeMesh.scale.y = 0.938 + 0.062 * night;
        flare.visible = night > 0.003;
        equator.visible = night < 0.8;
        if (!equator.visible) return;
        equator.scale.setScalar(1 - 0.692 * MathUtils.smoothstep(night, 0.06, 0.785));
        satellites.forEach((mesh, i) => {
            const a = i ? -0.501 * t + 2.12 : 0.364 * t;
            const radius = i ? 2.194 : 2.297;
            mesh.position.set(radius * Math.cos(a), 0.371 * Math.sin(a + i * 6.1), radius * Math.sin(a));
        });
    };
}
