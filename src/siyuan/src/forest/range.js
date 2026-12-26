import {decodeBytes} from "./bytes.js";
import {BufferAttribute, BufferGeometry, Float32BufferAttribute, Mesh, ShaderMaterial} from "three";
import relief from "./maps/range.bin";
import {Patch, v} from "./geometry.js";
import {fir} from "./wood.js";
import {shoreZ} from "./route.js";
import {skyGLSL} from "./lake.js";

const vertexShader = `
    attribute vec3 illumination;
    attribute float hollow;
    varying float basin;
    varying vec3 point, slope;
    varying vec3 exposure;
    void main(){
        basin=clamp(hollow*normal.y,-.42,.42);
        point=position;
        slope=normal;
        exposure=illumination;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
    }
`;

// 山体表面沿岩层取样。裸岩、积雪和林线受海拔、坡度以及周围山脊的遮挡共同影响。
const fragmentShader = `
    ${skyGLSL}
    varying float basin;
    varying vec3 point,slope,exposure;

    // 相邻格点的波有各自的相位。余弦给出脊线高度，正弦给出横过脊线的坡度。
    vec2 groove(vec2 p,vec2 axis){
        vec2 base=floor(p);
        vec2 uv=fract(p);
        vec2 weight=uv*uv*(3.-2.*uv);
        vec2 result=vec2(0.);
        for(int j=0;j<2;j++)for(int i=0;i<2;i++){
            vec2 offset=vec2(float(i),float(j));
            vec2 w=mix(1.-weight,weight,offset);
            float seed=texelFetch(grain,ivec2(base+offset)&255,0).a;
            float phase=6.283*(seed+1.43*dot(uv-offset,axis));
            result+=w.x*w.y*vec2(cos(phase),sin(phase));
        }
        return result;
    }
    vec3 erosion(vec2 p,vec2 downhill){
        vec3 relief=vec3(0.);
        float amp=.34;
        float pixel=length(fwidth(p));
        mat2 rotation=mat2(1.);
        const mat2 turn=mat2(.8,.6,-.6,.8);
        // 细沟沿上一层的坡向分叉。低于像素宽度的沟纹逐渐消隐，避免转动视角时闪烁。
        for(int i=0;i<3;i++){
            vec2 dir=downhill+relief.xy;
            vec2 axis=vec2(dir.y,-dir.x)*inversesqrt(dot(dir,dir)+.001);
            vec2 wave=groove(p,rotation*axis);
            float scale=amp*(1.-smoothstep(.14,.41,pixel));
            float facet=wave.y*inversesqrt(.08+wave.y*wave.y);
            relief+=scale*vec3(facet*axis,wave.x);
            p=turn*p*2.18;
            rotation=turn*rotation;
            pixel*=2.18;
            amp*=.858;
        }
        return relief;
    }
    // 按法线混合三个投影，陡壁上的岩层也能保持与缓坡一致的尺度。
    vec3 strata(vec3 p,vec3 w){
        return w.x*texture2D(grain,p.zy).rgb+w.y*texture2D(grain,p.xz).rgb+w.z*texture2D(grain,p.xy).rgb;
    }
    void main(){
        vec3 dir=normalize(point-cameraPosition);
        float distanceToEye=length(point-cameraPosition);
        vec3 n=normalize(slope);
        float sun=exposure.r;
        float ao=exposure.g;
        vec3 ridge=texture2D(grain,point.xz*.0073).rgb;
        vec3 folds=texture2D(grain,point.xz*.023+.046*ridge.rb).rgb;
        vec3 w=n*n;
        w=w*w/dot(w,w);
        vec3 cuts=erosion(point.xz*.076+.134*folds.rb+.052*ridge.gb,n.xz);
        vec3 plane=point+vec3(.26*point.y,-.37*point.x+.28*point.z,-.21*point.y);
        vec3 fault=strata(plane*vec3(.083,.015,.09)+.085*folds,w);
        vec3 seam=strata(plane*vec3(.078,.315,.092)+.157*folds+.037*fault,w);
        vec3 grit=strata(point*.135+.026*seam,w);
        vec3 fissure=strata(plane*vec3(.441,.116,.51)+.104*fault,w);
        float height=point.y+14.*(ridge.r-.5)+7.*(folds.b-.5);
        float rift=1.-smoothstep(.02,.105,abs(fault.b-.5)+.2*(fissure.g-.5));
        float joint=smoothstep(.445,.55,.51*seam.r+.34*seam.b+.15*grit.g);
        float flake=smoothstep(.445,.55,fissure.b+.14*(grit.g-.5));
        float split=smoothstep(.42,.57,fault.b+.4*(fissure.b-.5)+.13*(seam.g-.5));
        float rough=.15*(flake-.5)+.49*(seam.g-.5)+.86*(grit.g-.5);
        vec3 detail=vec3(.46*(split-.5)+.43*(flake-.5),.24*(joint-.5)+.38*(seam.g-.5),grit.g-.5)+.5*(fissure-.5);
        vec3 wall=normalize(n+detail*.73+vec3(cuts.x,.18*cuts.z,cuts.y)*1.32);
        float up=clamp(wall.y,0.,1.);
        float openSky=clamp(.97-1.21*basin+.4*(ao-.8),.42,1.25);
        float west=dot(wall,normalize(vec3(-1.,.78,.07)));
        float bounce=.16+.96*max(0.,west)+.16*up;
        float crag=smoothstep(.18,.82,.55*ridge.b+.45*folds.r);
        vec3 cliff=mix(vec3(.294,.297,.314),vec3(.528,.488,.429),crag);
        float chip=texture2D(grain,vec2(plane.x+.42*plane.z,plane.y)*vec2(.022,.013)+.019*fault.rb).a;
        cliff*=max(.21,.91+.155*joint+rough-.15*rift+.184*(split-.5)+.32*cuts.z+.25*(chip-.5));

        // 林冠只覆盖较缓的坡面。雪沿沟谷堆积，迎风脊线和陡坡露出岩石。
        float treeline=23.+20.*(folds.b-.5)+10.*(fault.r-.5)+6.*(grit.g-.5)-6.*basin-5.*cuts.z;
        float forest=(1.-smoothstep(treeline-5.,treeline+2.,height))*smoothstep(.54,.75,n.y+.23*(fault.g-.5)+.23*(grit.g-.5));
        vec4 canopy=texture2D(grain,point.xz*vec2(.023,.016)+.013*folds.rb);
        float crowns=smoothstep(.25,.76,canopy.a+.65*(grit.g-.5));
        float stand=smoothstep(.29,.74,.34*folds.r+.23*canopy.g+.25*grit.g+.18*ridge.b);
        vec3 green=mix(vec3(.06,.116,.104),vec3(.198,.242,.173),stand);
        green*=max(.24,1.05+1.22*(canopy.g-.5)+.62*(crowns-.5)+1.1*(grit.g-.5)+.70*(fissure.g-.5));
        float ice=height+19.*(n.y-.67)+15.*basin-9.*cuts.z+18.*(fault.b-.5)+9.*(grit.g-.5)+5.*(seam.g-.5)+6.*(fissure.g-.5);
        float shelf=.37*up+.63*n.y+.13*basin-.23*cuts.z+.12*(chip-.5)+.45*(grit.g-.5)-.27*(fissure.g-.5);
        float snow=smoothstep(38.5,41.8,ice)*smoothstep(.45,.66,shelf);
        wall=normalize(mix(wall,n,.79*snow));
        up=max(0.,wall.y);
        vec3 color=mix(mix(cliff,green,forest),vec3(.94,.96,.99),snow);
        vec3 sky=vec3(.47,.56,.705)*mix(bounce,.37+.55*up-.23*wall.x,snow)*openSky;
        vec3 direct=vec3(2.61,2.16,1.68)*max(0.,dot(wall,light))*sun*smoothstep(-.34,.05,dot(n,light));
        vec3 radiance=color*color*(sky+direct);
        // 水道宽度以米计。水沿落差向下流，过岩坎时分成细股，在下方缓坡化成水雾。
        float edge=max(.046,fwidth(exposure.z)*.61);
        if(abs(exposure.z)<3. && point.z>-258. && point.y>16. && point.y<49.){
            float y=point.y;
            float reach=smoothstep(16.,24.,y)*(1.-smoothstep(41.,49.,y));
            float fall=smoothstep(26.,29.,y)*(1.-smoothstep(36.5,38.8,y));
            float foot=1.-smoothstep(.3,2.6,abs(y-27.7));
            float d=exposure.z+(.71-.48*fall)*(fault.g-.5)+.24*(grit.r-.5);
            d+=.12*sin(.87*y+.38*ridge.r)+.06*sin(2.07*y);
            float channel=abs(d);
            float width=(.122+.057*fall+.127*foot+.136*grit.g)*reach;
            width*=1.12-.36*smoothstep(28.,37.5,y);
            float bed=(1.-smoothstep(width,.99+foot,channel))*reach;
            vec3 foam=textureLod(grain,vec2(d*1.12,(y+clock*5.2)*.157),1.).rgb;
            float veil=1.-smoothstep(width-edge,width+edge,channel);
            float lip=1.-smoothstep(.0,3.5,abs(y-31.8));
            float thread=abs(d-.22-.39*lip);
            veil+=.56*lip*(1.-smoothstep(.084-edge,.084+edge,thread));
            float broken=mix(smoothstep(.35,.72,.54*grit.g+.46*seam.g),.83-.37*lip,fall);
            float flow=veil*broken*reach*(.21+.83*foam.r+.26*foam.g)*(.59+.72*grit.g);
            vec3 silver=vec3(.49,.625,.717)*(.43+.64*ao+.37*sun);
            radiance=mix(radiance,vec3(.016,.026,.037),.49*bed);
            radiance=mix(radiance,silver,clamp(flow,.0,.92));
            radiance+=silver*bed*(.043+.18*foot)*foam.b;
        }
        float thickness=.00119*max(0.,distanceToEye-34.)*(1.-.61*smoothstep(6.,54.,point.y));
        float glow=pow(max(0.,dot(dir,light)),9.);
        vec3 atmosphere=vec3(.465,.602,.768)+vec3(.17,.105,.04)*glow;
        radiance=mix(radiance,atmosphere*atmosphere,1.-exp(-thickness));
        vec3 moon=radiance*vec3(.056,.097,.17)+vec3(.001,.003,.008);
        // 山脚与远岸的树使用同一层水汽，保留林冠的明暗。
        float shore=1.-smoothstep(1.3,8.5+4.*folds.r+3.*cuts.z,point.y);
        vec3 air=vec3(.21,.28,.339);
        float mist=1.-exp(-.014*distanceToEye);
        // 山脚背阴处的水汽堆积在林冠后面，沿沟谷抬升。靠水的树梢仍有清晰的剪影。
        float vapor=mist*mix(.54,1.42,smoothstep(.24,.74,.64*ridge.r+.36*folds.b));
        float fringe=.38+.29*sin(.28*point.x+.27*point.z)+.3*cos(.51*point.z-.098*point.x);
        float rim=1.4+3.58*fringe+.67*(grit.r-.5);
        float floorLight=smoothstep(rim-1.7,rim+1.5,point.y);
        float hollowMist=vapor*smoothstep(1.4,5.8,point.y)*(1.-smoothstep(5.,16.,point.y+4.*cuts.z));
        radiance=mix(radiance,air*air*mist+green*green*.19*bounce,shore);
        moon=mix(moon,vec3(.0023,.0083,.0216)*mist+green*green*.024,shore);
        radiance=mix(radiance*.73,radiance+vec3(.024,.035,.046)*hollowMist,floorLight);
        moon=mix(moon*.81,moon+vec3(.002,.004,.008)*hollowMist,floorLight);
        vec3 lit=expose(mix(radiance,moon,night));
        float reveal=opening();
        if(reveal<1.)lit=mix(skyColor(dir),lit,reveal);
        gl_FragColor=vec4(lit,1.);
    }
`;

// 沿主峰左坡由低到高取样的沟谷中心（扇形网格的行、列），低处的流水掩入林线。
const gully = [
    [60, 233],
    [65, 234],
    [69, 240.6],
    [72, 239.4],
    [75, 241.6],
    [78, 243.3],
    [82, 242.7],
    [85, 243.15],
    [88, 247.4],
    [91, 248.7],
    [94, 250],
];

function channel(row) {
    if (row < gully[0][0]) return gully[0][1];
    for (let i = 1; i < gully.length; i++) {
        const [b, right] = gully[i];
        if (row > b) continue;
        const [a, left] = gully[i - 1];
        return left + ((right - left) * (row - a)) / (b - a);
    }
    return gully[gully.length - 1][1];
}

// 高程点由近到远铺成扇形网格，近岸采样更密。反射相机使用同一组顶点、法线和山谷阴影。
export function mountains(scene, uniforms, trees) {
    const bytes = decodeBytes(relief);
    const [width, height, start, end, angle] = new Uint16Array(bytes.buffer, 0, 6);
    const count = width * height;
    const heights = new Uint16Array(bytes.buffer, 12, count);
    const shadows = new Uint8Array(bytes.buffer, 12 + 2 * count);
    const hollow = new Float32Array(count);
    const bend = (k, d) => heights[k + d] + heights[k - d] - 2 * heights[k];
    const positions = new Float32Array(count * 3);
    const light = new Float32Array(count * 3);
    const indices = new Uint32Array(6 * (width - 1) * (height - 1));
    const forest = new Patch(3845, undefined, 0, trees);
    const geometry = new BufferGeometry();
    let index = 0;
    for (let i = 0; i < height; i++) {
        const f = i / (height - 1);
        const radius = (start + (end - start) * f * (0.49 + f * 0.51)) / 28;
        const depth = ((end - start) * (0.49 + 1.02 * f)) / ((height - 1) * 28);
        const course = channel(i);
        const spacing = (radius * angle * Math.PI) / ((width - 1) * 90);
        for (let j = 0; j < width; j++) {
            const k = i * width + j;
            const a = ((j / (width - 1) - 0.5) * angle * Math.PI) / 90;
            const x = Math.sin(a) * radius,
                z = shoreZ - Math.cos(a) * radius;
            const base = (heights[k] / 25 - 2) * 0.039;
            const y =
                base < 0
                    ? base * 14
                    : base +
                      (0.13 * Math.sin(0.94 * x + z * 1.54) + 0.41 * (forest.rand() - 0.5)) *
                          Math.min(1, Math.max(0, base * 0.082));
            // 比较近、远两层邻域的坡度变化，区分沟底和脊线。沿圆弧和半径分别按实际间距归一化。
            if (base > 0 && i >= 5 && i + 5 < height && j >= 5 && j + 5 < width) {
                const across = (bend(k, 2) / 2 + bend(k, 5) / 5) / spacing;
                const along = (bend(k, 2 * width) / 2 + bend(k, 5 * width) / 5) / depth;
                hollow[k] = (across + along) * (0.039 / 25 / 4);
            }
            positions[k * 3] = x;
            positions[k * 3 + 1] = y;
            positions[k * 3 + 2] = z;
            light[3 * k] = (shadows[k] >> 4) / 15;
            light[3 * k + 1] = (shadows[k] & 15) / 15;
            light[3 * k + 2] = (j - course) * spacing;
            if (i && j) {
                indices[index++] = k - width - 1;
                indices[index++] = k - width;
                indices[index++] = k - 1;
                indices[index++] = k - width;
                indices[index++] = k;
                indices[index++] = k - 1;
            }
            if (y > 0.04 && y < 5 && radius < 128 && i && j) {
                const cover = 0.38 + 0.29 * Math.sin(0.28 * x + 0.27 * z) + 0.3 * Math.cos(0.51 * z - 0.098 * x);
                if (y > 1.4 + 3.58 * cover || forest.rand() > 1.29 - cover * 0.26 - y * 0.124) continue;
                const u = forest.rand(),
                    s = forest.rand() * (1 - u);
                const p = v(x, y, z);
                p.lerp(v().fromArray(positions, (k - 1) * 3), u);
                p.lerp(v().fromArray(positions, (k - width) * 3), s);
                if (p.y < 0.06) continue;
                // 山脚林地连成大小不一的树丛。向岩坡和水边过渡时逐渐露出地表。
                const stand = 0.74 + 0.6 * cover + 0.14 * Math.sin(p.x * 0.95 - p.z * 0.59);
                const height = (0.52 + forest.rand() * 0.91) * stand * (1 - 0.078 * y);
                p.y -= 0.13;
                fir(forest, p, height);
            }
        }
    }
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("illumination", new Float32BufferAttribute(light, 3));
    geometry.setIndex(new BufferAttribute(indices, 1));
    geometry.computeVertexNormals();
    geometry.setAttribute("hollow", new BufferAttribute(hollow, 1));
    // 先用整个曲面计算法线，再跳过水下网格和行进范围内一定被山脊遮住的网格，保留轮廓处的光照。
    const visibility = new Uint8Array(bytes.buffer, 12 + 3 * count);
    let size = 0;
    for (let i = 0; i < indices.length; i += 6) {
        const k = indices[i + 4];
        if (!(visibility[k >> 3] & (1 << (k & 7)))) continue;
        for (let j = 0; j < 6; j++) indices[size++] = indices[i + j];
    }
    geometry.setIndex(new BufferAttribute(indices.subarray(0, size), 1));
    const mountain = new Mesh(geometry, new ShaderMaterial({uniforms, vertexShader, fragmentShader}));
    scene.add(mountain);
    return (z) => {
        mountain.visible = z < -36;
    };
}
