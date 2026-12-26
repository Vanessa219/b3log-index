import {
    DepthTexture,
    DoubleSide,
    LessEqualCompare,
    LinearFilter,
    Matrix4,
    OrthographicCamera,
    ShaderMaterial,
    Vector3,
    WebGLRenderTarget,
} from "three";

// 枝叶和投到路面的影子受同一阵风影响，枝梢比根部摆动得更明显。
const direction = [-0.37, 1.0, -2.47];
export const windGLSL = `
    uniform float clock;
    mat4 placement(){
        #ifdef USE_INSTANCING
            // 林木和鸥群直接写入世界变换，实例组本身不再变换。
            return instanceMatrix;
        #else
            return modelMatrix;
        #endif
    }
    vec3 wind(vec3 p,float amount){
        if(amount==0.)return vec3(0.);
        // 一阵风沿林间掠过，近地处有遮挡。枝梢主要顺风弯曲，风歇后轻微回弹。
        float travel=clock-dot(p.xz,vec2(.282,.107))+.081*p.y;
        float eddy=dot(p,vec3(-.36,.57,.84));
        float front=sin(travel*1.19)+.56*sin(travel*.73+eddy*.59);
        float gust=smoothstep(.04,1.31,front);
        float shelter=.64+.36*smoothstep(.14,3.8,p.y);
        float pressure=.086+.61*gust+.088*sin(travel*2.76+eddy);
        float recoil=.11*sin(travel*5.47+eddy*.72)*(.23+gust);
        // 短促的颤动只带动叶梢，固定点和相连的枝条使用同一份风场。
        float flutter=(.019+.075*gust)*sin(11.73*travel+4.72*eddy+2.71*p.x);
        float bend=shelter*(pressure+recoil)+flutter;
        return amount*vec3(bend,-.113*bend*bend+.24*flutter,.38*bend+.067*sin(2.13*clock+eddy));
    }
`;

// 在世界空间逐点衰减，前进和后退经过同一个位置时得到同一覆盖率。
export const coverageGLSL = `
    uniform float viewerZ;
    float coverage(vec3 world,float reach) {
        float d=viewerZ-world.z;
        float portion=reach>1.?1.-smoothstep(reach*.63,reach,d):1.;
        portion*=1.-(1.-smoothstep(-65.,-62.,world.z))*smoothstep(-54.,-36.,viewerZ);
        return portion;
    }
`;

export const ditherGLSL = `
    float threshold(vec2 pixel){
        return fract(52.982*fract(dot(pixel,vec2(.06711056,.00583715))));
    }
`;

// 低角度阳光下，远处的树冠也会在脚边投影。用光源相机的纵轴计算地块投影能覆盖的步程。
const toSun = new Vector3(...direction).normalize();
const lightUp = new Vector3(0, 1, 0).projectOnPlane(toSun).normalize();
const focusY = 0.83,
    forward = 6.15,
    halfWidth = 7.2,
    halfHeight = 5.4;
export function shadowReach(...batches) {
    let first = -Infinity;
    for (const {xyz} of batches) {
        for (let i = 0; i < xyz.length; i += 3) {
            first = Math.max(first, xyz[i] * lightUp.x + xyz[i + 1] * lightUp.y + xyz[i + 2] * lightUp.z);
        }
    }
    // 为枝梢随风摆动及投影栅格取整留出余量。
    return forward + (first - focusY * lightUp.y + halfHeight + 0.3) / lightUp.z;
}

// 镜头静止时仍低频更新树影。
// 枝叶使用和主画面一致的镂空轮廓，不能让一整张矩形投下阴影。
export function daylight(scene, renderer, uniforms) {
    // 低角度日光下，近处路面在光源视口里是横向长条。裁掉上下两端，保持两个方向的像素等宽。
    const width = innerWidth < 720 ? 768 : 1024;
    const height = width * 0.75;
    const target = new WebGLRenderTarget(width, height);
    const depth = new DepthTexture(width, height);
    depth.compareFunction = LessEqualCompare;
    depth.minFilter = depth.magFilter = LinearFilter;
    target.depthTexture = depth;
    const eye = new OrthographicCamera(-halfWidth, halfWidth, halfHeight, -halfHeight, 0.2, 88);
    eye.layers.set(1);
    const transform = new Matrix4();
    const focus = new Vector3();
    const offset = toSun.clone().multiplyScalar(60);
    uniforms.lightSpace = {value: transform};
    uniforms.shadowSpan = {value: new Vector3(halfWidth, halfHeight, eye.far - eye.near)};
    uniforms.canopyDepth = {value: depth};
    const silhouette = new ShaderMaterial({
        side: DoubleSide,
        colorWrite: false,
        uniforms: {
            leaves: uniforms.leaves,
            flora: uniforms.flora,
            clock: uniforms.clock,
        },
        vertexShader: `
            ${windGLSL}
            attribute vec4 effect;
            varying vec3 mask;
            void main(){
                vec4 p=placement()*vec4(position,1.);
                p.xyz+=wind(p.xyz,effect.y);
                mask=vec3(uv,effect.z);
                gl_Position=projectionMatrix*viewMatrix*p;
            }
        `,
        fragmentShader: `
            uniform sampler2D leaves, flora;
            varying vec3 mask;
            void main(){
                if(mask.z>15.5){
                    float a=mask.z>23.5?texture2D(flora,mask.xy).a:texture2D(leaves,mask.xy).a;
                    if(a<.58)discard;
                }
                gl_FragColor=vec4(1.);
            }
        `,
    });
    let last = Infinity,
        stamp = -1;
    function shadows(z, force, shrubs, economical) {
        const near = Math.abs(last - z) < (economical ? 2.15 : 0.86);
        if (!force && near && uniforms.clock.value - stamp < (economical ? 0.18 : 0.092)) return false;
        stamp = uniforms.clock.value;
        last = z;
        focus.set(0, focusY, z - forward);
        eye.matrixWorldAutoUpdate = true;
        eye.position.copy(focus).add(offset);
        eye.lookAt(focus);
        eye.updateMatrixWorld();
        // 让采样栅格贴合世界坐标，避免相机向前走时阴影边缘抖动。
        const cell = (eye.right - eye.left) / width;
        const m = eye.matrixWorldInverse.elements;
        m[12] = Math.round(m[12] / cell) * cell;
        m[13] = Math.round(m[13] / cell) * cell;
        eye.matrixWorld.copy(eye.matrixWorldInverse).invert();
        eye.matrixWorldAutoUpdate = false;
        transform.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
        shrubs(z, eye);
        scene.overrideMaterial = silhouette;
        renderer.setRenderTarget(target);
        renderer.render(scene, eye);
        renderer.setRenderTarget(null);
        scene.overrideMaterial = null;
        return true;
    }
    return {shadows, silhouette};
}

// 保持相机曝光一致。直射光、透射光和空气散射共用同一个方向。
export const lightGLSL = `
    const vec3 light = normalize(vec3(${direction.map((v) => v.toFixed(3)).join(",")}));
    vec3 expose(vec3 flux) {
        vec3 c=sqrt(max(vec3(0.),flux));
        vec3 peak=max(c-.685,vec3(0.));
        return (c-peak)+peak/(1.+3.06*peak);
    }
`;

export const sunGLSL =
    lightGLSL +
    `
    uniform highp sampler2DShadow canopyDepth;
    uniform mat4 lightSpace;
    uniform vec3 shadowSpan;
    float penumbraRow(vec3 uv,vec2 stepSize,vec2 slope,vec3 dx,float dy,vec3 weights){
        vec3 column=uv+vec3(0.,dy*stepSize.y,dy*slope.y);
        vec3 stepX=vec3(stepSize.x,0.,slope.x);
        return dot(weights, vec3(
            texture(canopyDepth,column+stepX*dx.x),
            texture(canopyDepth,column+stepX*dx.y),
            texture(canopyDepth,column+stepX*dx.z)
        ));
    }
    // 路面分辨率高于树影贴图。让权重随小数位置连续移动，用九次双线性深度比较覆盖 6×6 个纹素。
    float penumbra(vec3 uv,vec3 normal){
        vec2 size=vec2(textureSize(canopyDepth,0));
        vec2 stepSize=1./size;
        vec2 f=fract(uv.xy*size-.5);
        vec2 a=4.-3.*f,c=1.+3.*f;
        vec2 left=-2.+(3.-2.*f)/a-f;
        vec2 middle=(3.+f)/7.-f;
        vec2 right=2.+f/c-f;
        vec3 dx=vec3(left.x,middle.x,right.x);
        vec3 weights=vec3(a.x,7.,c.x);
        // 每个方向的权重之和都是 12。按接收面的坡度修正深度，避免地面给自己投影。
        vec2 plane=(mat3(lightSpace)*normal).xy*shadowSpan.xy;
        vec2 slope=plane*(2.*shadowSpan.xy*stepSize)/(shadowSpan.z*max(.21,dot(normal,light)));
        float sum=a.y*penumbraRow(uv,stepSize,slope,dx,left.y,weights)
                + 7.*penumbraRow(uv,stepSize,slope,dx,middle.y,weights)
                + c.y*penumbraRow(uv,stepSize,slope,dx,right.y,weights);
        return sum/144.;
    }
    float sunLit(vec3 world,vec3 ground) {
        vec3 uv=(lightSpace*vec4(world,1.)).xyz*.5+.5;
        float edge=max(abs(uv.x-.5),abs(uv.y-.5));
        float farLight=smoothstep(.39,.49,edge);
        float openness=smoothstep(17.,28.,world.z)+1.-smoothstep(-68.,-60.,world.z);
        float distant=mix(.38,1.,openness);
        if(farLight>=1.)return distant;
        vec2 d=vec2(.00119,.00062);
        uv.z-=.00045;
        if(ground.y>.0)return mix(penumbra(uv,ground),distant,farLight);
        float sum=texture(canopyDepth,uv+vec3(d,0.))+texture(canopyDepth,uv-vec3(d,0.))
                  +texture(canopyDepth,uv+vec3(-d.y,d.x,0.))+texture(canopyDepth,uv+vec3(d.y,-d.x,0.));
        return mix(sum*.25,distant,farLight);
    }
    float sunLit(vec3 world){return sunLit(world,vec3(0.));}
`;

// 日照下的空气偏暖，远处树影保留冷色。近景不叠白雾。
export const airGLSL = `
    vec3 atmosphere(vec3 radiance, vec3 dir,float distanceToEye,vec3 point, float density) {
        float forward=max(0.,dot(dir,light));
        float facing=pow(forward,6.);
        float extinction=mix(.010,.013,night)+.012*exp(-max(0.,point.y)*.47);
        vec3 air=haze*mix(.522,.85,night)+mix(vec3(.554,.435,.28),vec3(.072,.093,.145),night)*facing;
        // 树林里的金色逆光到岸边渐隐，岬角与对岸同受湖面的冷色天光照明。
        float shore=1.-smoothstep(-77.,-68.,point.z);
        air=mix(air,mix(vec3(.21,.28,.339),vec3(.048,.091,.147),night),shore);
        float distant=shore*smoothstep(38.,79.,distanceToEye);
        air*=1.+distant*(.43*density-.287+.24*smoothstep(1.3,5.4,point.y));
        float mist=1.-exp(-extinction*max(0.,distanceToEye-3.)*(1.-.23*distant));
        return mix(radiance*(1.-.61*shore),air*air,mist);
    }
`;
