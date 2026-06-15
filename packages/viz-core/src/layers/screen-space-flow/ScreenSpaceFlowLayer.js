import { Delaunay } from 'd3-delaunay';
import earcut from 'earcut';
import { flatten } from 'earcut'
import * as dat from 'dat.gui'
import mapboxgl from 'mapbox-gl';

/**
 * ScreenSpaceFlowLayer.js — 屏幕空间粒子拖尾流场图层
 * 用法示例：
 *   import ScreenSpaceFlowLayer from './ScreenSpaceFlowLayer.js';
 *
 *   const layer = new ScreenSpaceFlowLayer({
 *     id          : 'wind-flow',
 *     geojsonUrl  : '/data/boundary.geojson',  // 掩膜多边形 GeoJSON
 *     stationUrl  : '/data/stations.bin',       // 站点坐标二进制（Float32，lng/lat 交替）
 *     uvUrls      : ['/data/uv_0.bin', '/data/uv_1.bin', ...], // 风速/流速帧列表
 *     binPrefix   : '',                         // uvUrls / stationUrl 的 URL 前缀
 *     particleNum : 65536,
 *     velocityFactor: 10.0,
 *     aaWidth     : 1.0,
 *     fillWidth   : 2.0,
 *     fadeFactor  : 0.97,
 *     framePerStep: 120,
 *   });
 *
 *   map.addLayer(layer);
 */

// ---------------------------------------------------------------------------
// 内联 GLSL Shaders
// ---------------------------------------------------------------------------
const SHADERS = {
    delaunayVert: `#version 300 es
in vec2 a_position;
in vec2 a_velocity_from;
in vec2 a_velocity_to;
uniform float progressRatio;
uniform vec4 u_flowExtent;
uniform mat4 u_matrix;
out vec2 v_velocity;
const float PI = 3.141592653f;
vec2 lnglat2Mercator(float lng, float lat) {
    float x = (180.0f + lng) / 360.0f;
    float y = (180.0f - (180.0f / PI) * log(tan(PI / 4.0f + (lat * PI) / 360.0f))) / 360.0f;
    return vec2(x, y);
}
void main() {
    vec2 mercator = lnglat2Mercator(a_position.x, a_position.y);
    v_velocity = mix(a_velocity_from, a_velocity_to, progressRatio);
    gl_Position = u_matrix * vec4(mercator, 0.0f, 1.0f);
}`,

    delaunayFrag: `#version 300 es
precision highp float;
in vec2 v_velocity;
uniform sampler2D u_maskTexture;
out vec2 fragColor;
void main() {
    vec2 fragCoord = gl_FragCoord.xy;
    vec2 screenSize = vec2(textureSize(u_maskTexture, 0));
    vec2 uv = fragCoord / screenSize;
    float valid = texture(u_maskTexture, uv).r;
    if(valid == 0.0f) { fragColor = vec2(0.0f); return; }
    fragColor = v_velocity;
}`,

    finalVert: `#version 300 es
out vec2 v_texCoord;
const vec2[4] vertices = vec2[4](vec2(-1.0,-1.0),vec2(-1.0,1.0),vec2(1.0,-1.0),vec2(1.0,1.0));
const vec2[4] texCoords = vec2[4](vec2(0.0,0.0),vec2(0.0,1.0),vec2(1.0,0.0),vec2(1.0,1.0));
void main(){
    gl_Position = vec4(vertices[gl_VertexID], 0.0, 1.0);
    v_texCoord = texCoords[gl_VertexID];
}`,

    finalFrag: `#version 300 es
precision highp float;
uniform sampler2D showTexture;
uniform sampler2D uvTexture;
in vec2 v_texCoord;
out vec4 fragColor;
void main() {
    vec4 color = texture(showTexture, v_texCoord).rgba;
    fragColor = vec4(color);
}`,

    historyTrajectoryVert: `#version 300 es
out vec2 v_texCoord;
const vec2[4] vertices = vec2[4](vec2(-1.0,-1.0),vec2(-1.0,1.0),vec2(1.0,-1.0),vec2(1.0,1.0));
const vec2[4] texCoords = vec2[4](vec2(0.0,0.0),vec2(0.0,1.0),vec2(1.0,0.0),vec2(1.0,1.0));
void main(){
    gl_Position = vec4(vertices[gl_VertexID], 0.0, 1.0);
    v_texCoord = texCoords[gl_VertexID];
}`,

    historyTrajectoryFrag: `#version 300 es
precision highp float;
uniform sampler2D showTexture;
uniform sampler2D uv_texture;
uniform float fadeFactor;
in vec2 v_texCoord;
out vec4 fragColor;
void main() {
    vec4 color = texture(showTexture, v_texCoord);
    fragColor = color * fadeFactor;
}`,

    polygonVert: `#version 300 es
layout(location = 0) in vec4 a_position;
uniform mat4 u_matrix;
void main() {
    gl_Position = u_matrix * a_position;
}`,

    polygonFrag: `#version 300 es
precision highp float;
out vec4 FragColor;
void main() {
    FragColor = vec4(1.0f, 0.0f, 0.0f, 1.0f);
}`,

    segmentVert: `#version 300 es
in vec4 a_positionInfo;
in float a_velocity;
uniform mat4 u_matrix;
uniform mat4 u_centerOffsetMatrix;
uniform vec2 u_centerHigh;
uniform vec2 u_centerLow;
uniform vec2 u_canvasSize;
uniform float aaWidth;
uniform float fillWidth;
out float velocity;
out float opacity;
const float PI = 3.14159265359f;
vec2 lnglat2Mercator(float lng, float lat) {
    float x = (180.0f + lng) / 360.0f;
    float y = (180.0f - (180.0f / PI) * log(tan(PI / 4.0f + (lat * PI) / 360.0f))) / 360.0f;
    return vec2(x, y);
}
vec4 getClipSpacePosition(vec2 pos) {
    vec2 mercatorPos = lnglat2Mercator(pos.x, pos.y);
    return u_matrix * vec4(mercatorPos, 0.0f, 1.0f);
}
void main() {
    vec2 fromPos = vec2(a_positionInfo.x, a_positionInfo.y);
    vec2 toPos   = vec2(a_positionInfo.z, a_positionInfo.w);
    int parity = gl_VertexID % 2;
    vec4 currentNodeCS = getClipSpacePosition(fromPos);
    vec4 nextNodeCS    = getClipSpacePosition(toPos);
    vec4 currentNodeSS = currentNodeCS / currentNodeCS.w;
    vec4 nextNodeSS    = nextNodeCS    / nextNodeCS.w;
    vec2 fromToVector  = normalize(nextNodeSS.xy - currentNodeSS.xy);
    vec3 view = vec3(0.0f, 0.0f, 1.0f);
    vec2 offsetVector  = normalize(cross(vec3(fromToVector, 0.0f), view).xy)
                         * (parity == 0 ? 1.0f : -1.0f);
    float ssOffset = (fillWidth + aaWidth * 2.0f) * 0.5f;
    vec4 basePositionSS = (gl_VertexID / 2 == 0) ? currentNodeSS : nextNodeSS;
    vec2 offsetedPositionSS = basePositionSS.xy + offsetVector * ssOffset / u_canvasSize;
    float w = (gl_VertexID / 2 == 0) ? currentNodeCS.w : nextNodeCS.w;
    gl_Position = vec4(offsetedPositionSS, 0.0f, 1.0f) * w;
    velocity = a_velocity;
    opacity  = abs(2.0f * float(parity) - 1.0f);
}`,

    segmentFrag: `#version 300 es
precision highp float;
in float velocity;
in float opacity;
uniform float maxSpeed;
uniform float aaWidth;
uniform float fillWidth;
const float PI = 3.14159265359f;
out vec4 fragColor;
const vec3 color2[8] = vec3[8](
    vec3(0.20f,0.21f,0.74f),vec3(0.40f,0.77f,0.65f),
    vec3(0.66f,0.87f,0.65f),vec3(0.90f,0.97f,0.59f),
    vec3(0.99f,0.93f,0.72f),vec3(0.98f,0.67f,0.38f),
    vec3(0.96f,0.42f,0.26f),vec3(0.83f,0.24f,0.31f)
);
vec3 getColor(float v) {
    float normalV = clamp(v / max(maxSpeed, 0.001f), 0.0f, 1.0f);
    int ceilIndex  = min(int(ceil(normalV  * 7.0f)), 7);
    int floorIndex = min(int(floor(normalV * 7.0f)), 7);
    float interval = normalV * 7.0f - float(floorIndex);
    return mix(color2[floorIndex], color2[ceilIndex], interval);
}
float getAlpha(float param) {
    if(aaWidth == 0.0f) return 1.0f;
    return 1.0f - sin(clamp(
        (param * (0.5f * fillWidth + aaWidth) - 0.5f * fillWidth) / aaWidth,
        0.0f, 1.0f) * 2.0f / PI);
}
void main() {
    float alpha = getAlpha(opacity);
    vec3 color  = getColor(velocity);
    fragColor = vec4(color, 1.0f);
}`,

    showingVert: `#version 300 es
in vec4 a_pos;
in vec2 a_texCoord;
out vec2 v_texCoord;
void main() {
    v_texCoord = a_texCoord;
    gl_Position = a_pos * vec4(1,-1,1,1);
}`,

    showingFrag: `#version 300 es
precision highp float;
in vec2 v_texCoord;
uniform sampler2D showingTexture;
out vec4 fragColor;
const vec3 color2[8] = vec3[8](
    vec3(0.20f,0.21f,0.74f),vec3(0.40f,0.77f,0.65f),
    vec3(0.66f,0.87f,0.65f),vec3(0.90f,0.97f,0.59f),
    vec3(0.99f,0.93f,0.72f),vec3(0.98f,0.67f,0.38f),
    vec3(0.96f,0.42f,0.26f),vec3(0.83f,0.24f,0.31f)
);
const float maxV = 2.5f;
vec3 getColor(vec2 velocity) {
    float magnitude = length(velocity);
    float normalized = clamp(magnitude / maxV, 0.0f, 1.0f);
    int indexFloor = min(int(floor(normalized * 7.0f)), 7);
    int indexCeil  = min(int(ceil(normalized  * 7.0f)), 7);
    float factor = normalized * 7.0f - float(indexFloor);
    return mix(color2[indexFloor], color2[indexCeil], factor);
}
void main() {
    vec2 velocityUV = texture(showingTexture, v_texCoord).rg;
    if(velocityUV == vec2(0.0f)) { fragColor = vec4(0.0f); return; }
    fragColor = vec4(getColor(velocityUV), 1.0f);
}`,

    simulateVert: `#version 300 es
in vec4 a_particleInfo;
uniform vec4 mapExtent;
uniform vec4 flowExtent;
uniform mat4 u_matrix;
uniform float maxSpeed;
uniform float randomSeed;
uniform int   particleNum;
uniform float dropRate;
uniform float dropRateBump;
uniform float speedFactor;
uniform sampler2D uvTexture;
out vec4  out_particleInfo;
out float out_verlocity;
const float PI = 3.14159265359f;
const float EARTH_RADIUS = 6371000.0f;
vec2 lnglat2Mercator(float lng, float lat) {
    float x = (180.0f + lng) / 360.0f;
    float y = (180.0f - (180.0f / PI) * log(tan(PI / 4.0f + (lat * PI) / 360.0f))) / 360.0f;
    return vec2(x, y);
}
float rand(vec2 co) {
    vec3 rc = vec3(12.9898f, 78.233f, 4375.85453f);
    float t = dot(rc.xy, co);
    return abs(fract(sin(t) * (rc.z + t)));
}
bool validExtent(vec4 r1, vec4 r2) {
    return !(r1.x >= r2.z || r1.z <= r2.x || r1.y >= r2.w || r1.w <= r2.y);
}
vec4 currentExtent() {
    return vec4(max(flowExtent.x,mapExtent.x), max(flowExtent.y,mapExtent.y),
                min(flowExtent.z,mapExtent.z), min(flowExtent.w,mapExtent.w));
}
float drop(vec2 velocity, vec2 seed) {
    float speedRate = length(velocity) / max(maxSpeed, 0.001f);
    float drop_rate = dropRate + speedRate * dropRateBump;
    return step(1.0f - drop_rate, rand(seed));
}
vec2 calculateDisplacedLonLat(float lon, float lat, float offsetX, float offsetY) {
    float latRad = radians(lat);
    float newLatRad = latRad + (offsetY / EARTH_RADIUS);
    float newLat = degrees(newLatRad);
    float radiusAtLat = EARTH_RADIUS * cos(latRad);
    float newLonRad = radians(lon) + (offsetX / radiusAtLat);
    return vec2(degrees(newLonRad), newLat);
}
vec4 getRebirthPos(vec2 nowPos, vec4 cExtent) {
    vec2 seed = randomSeed * nowPos;
    vec2 rp = vec2(rand(seed + randomSeed), rand(seed - randomSeed));
    float x = mix(cExtent.x, cExtent.z, rp.x);
    float y = mix(cExtent.y, cExtent.w, rp.y);
    return vec4(x, y, x, y);
}
bool validExtentCheck(vec2 pos, vec4 extent) {
    return !(pos.x <= extent.x || pos.x >= extent.z || pos.y <= extent.y || pos.y >= extent.w);
}
vec2 getVelocity(vec2 uv) {
    vec2 dim = vec2(textureSize(uvTexture, 0));
    vec2 uvC = clamp(uv, vec2(0.0f), dim - vec2(1.0f));
    return texture(uvTexture, uvC).rg;
}
void main() {
    vec4 cExtent = currentExtent();
    vec2 nowPos  = a_particleInfo.zw;
    if(!validExtent(flowExtent, mapExtent)) {
        out_particleInfo = getRebirthPos(nowPos, flowExtent);
        out_verlocity = 0.0f; return;
    }
    if(!validExtentCheck(nowPos, cExtent)) {
        out_particleInfo = getRebirthPos(nowPos, cExtent);
        out_verlocity = 0.0f; return;
    }
    vec2 mercatorPos = lnglat2Mercator(nowPos.x, nowPos.y);
    vec4 posinCS  = u_matrix * vec4(mercatorPos, 0.0f, 1.0f);
    vec2 posInSS  = posinCS.xy / posinCS.w;
    vec2 uv       = (posInSS + 1.0f) / 2.0f;
    vec2 uvSpeed  = getVelocity(uv);
    vec2 newPos   = calculateDisplacedLonLat(nowPos.x, nowPos.y,
                        uvSpeed.x * speedFactor, uvSpeed.y * speedFactor);
    newPos = clamp(newPos, cExtent.xy, cExtent.zw);
    vec2 seed = randomSeed * nowPos;
    if(drop(uvSpeed, seed) == 1.0f ||
       all(lessThan(abs(uvSpeed), vec2(0.000001f))) ||
       !validExtentCheck(newPos, cExtent)) {
        out_particleInfo = getRebirthPos(nowPos, cExtent);
        out_verlocity = 0.0f;
    } else {
        out_particleInfo = vec4(nowPos.x, nowPos.y, newPos.x, newPos.y);
        out_verlocity = length(uvSpeed);
    }
}`,

    simulateFrag: `#version 300 es
precision highp float;
void main() { discard; }`,
};

// ---------------------------------------------------------------------------
// WebGL 工具函数（内联自原 util 模块）
// ---------------------------------------------------------------------------
const GLUtils = {
    createShader(gl, type, source) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            console.error('Shader compile error:', gl.getShaderInfoLog(shader));
            gl.deleteShader(shader);
            return null;
        }
        return shader;
    },

    createProgram(gl, vs, fs) {
        const program = gl.createProgram();
        gl.attachShader(program, vs);
        gl.attachShader(program, fs);
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            console.error('Program link error:', gl.getProgramInfoLog(program));
            return null;
        }
        return program;
    },

    createProgram2(gl, vs, fs, varyings) {
        const program = gl.createProgram();
        gl.attachShader(program, vs);
        gl.attachShader(program, fs);
        gl.transformFeedbackVaryings(program, varyings, gl.SEPARATE_ATTRIBS);
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            console.error('Program link error:', gl.getProgramInfoLog(program));
            return null;
        }
        return program;
    },

    createVBO(gl, data) {
        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
        return buf;
    },

    createIBO(gl, data) {
        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(data), gl.STATIC_DRAW);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
        return buf;
    },

    /** 创建与画布同尺寸的纹理 */
    createCanvasSizeTexture(gl, format = 'RGBA8') {
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        const w = gl.canvas.width;
        const h = gl.canvas.height;
        if (format === 'RG32F') {
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, w, h, 0, gl.RG, gl.FLOAT, null);
        } else {
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        }
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.bindTexture(gl.TEXTURE_2D, null);
        return tex;
    },

    /** 双精度浮点数分解（用于 Mercator 精度补偿） */
    encodeFloatToDouble(value) {
        const result = new Float32Array(2);
        result[0] = value;
        const delta = value - result[0];
        result[1] = delta;
        return result;
    },
};

// ---------------------------------------------------------------------------
// 辅助：获取地图可视范围
// ---------------------------------------------------------------------------
function getMapExtent(map) {
    const bounds = map.getBounds();
    const arr = bounds.toArray();
    return [arr[0][0], arr[0][1], arr[1][0], arr[1][1]];
}

// ---------------------------------------------------------------------------
// ScreenSpaceFlowLayer 主类
// ---------------------------------------------------------------------------
export class ScreenSpaceFlowLayer {
    // ---- Mapbox Custom Layer 必需 ----
    id = '';
    type = 'custom';

    // ---- 配置 ----
    geojsonUrl = '';
    stationUrl = '';
    binPrefix = '';
    uvUrls = [];

    // ---- WebGL 状态 ----
    ready = false;
    map = null;
    GL = null;

    // ---- 掩膜 Pass ----
    program_mask = null;
    Locations_mask = {};
    maskTexture = null;
    maskFbo = null;
    vao_mask = null;
    maskPosBuffer = null;
    maskIndexBuffer = null;
    maskIndexLength = 0;

    // ---- Delaunay 插值 Pass ----
    programe_delaunay = null;
    Locations_delaunay = {};
    indexLength_delaunay = 0;
    vertexData_station = null;
    indexData_station = null;
    velocityData_Array = [];
    velocityData_from = null;
    velocityData_to = null;
    totalResourceCount = 0;
    uvResourcePointer = 1;
    particleRandomInitData = [];
    velocityEmptyInitData = [];
    vao_delaunay = null;
    stationBuffer = null;
    stationIndexBuffer = null;
    velocityBuffer_from = null;
    velocityBuffer_to = null;
    uvTexture = null;
    fbo_delaunay = null;

    // ---- UV 预览 Pass ----
    Locations_showing = {};
    program_showing = null;
    vao_showing = null;
    positionBuffer_showing = null;
    texCoordBuffer_showing = null;

    // ---- 模拟 Pass（Transform Feedback）----
    Locations_simulate = {};
    program_simulate = null;
    pposBuffer_simulate_1 = null;
    pposBuffer_simulate_2 = null;
    vao_simulate_1 = null;
    vao_simulate_2 = null;
    velocityBuffer1 = null;
    velocityBuffer2 = null;
    xfo_simulate_1 = null;
    xfo_simulate_2 = null;

    // ---- 线段渲染 Pass ----
    program_segmentShowing = null;
    Locations_segmentShowing = {};
    vao_segmentShowing1 = null;
    vao_segmentShowing2 = null;

    // ---- 历史轨迹 Pass ----
    program_historyShowing = null;
    Locations_historyShowing = {};
    trajectoryTexture_1 = null;
    trajectoryTexture_2 = null;
    fbo_historyShowing_1 = null;
    fbo_historyShowing_2 = null;

    // ---- 最终输出 Pass ----
    program_finalShowing = null;
    Locations_finalShowing = {};

    // ---- 双缓冲指针 ----
    nowXFVAO_simu = null;
    nowXFO_simu = null;
    nowSegRenderVAO = null;
    nowRenderFBO = null;
    nowHideFBO = null;
    nowHistoryTrajectoryTexture = null;
    nowTotalTrajectoryTexture = null;

    // ---- 渲染开关 ----
    programControl = {};

    // ---- 静态参数 ----
    flowExtent = [9999, 9999, -9999, -9999];
    flowMaxVelocity = 0;
    particleNum = 65536;
    dropRate = 0.003;
    dropRateBump = 0.001;
    velocityFactor = 10.0;
    fadeFactor = 0.97;
    aaWidth = 1.0;
    fillWidth = 2.0;
    maxParticleNum = 65536;

    // ---- 动态数据 ----
    globalFrames = 0;
    randomSeed = Math.random();
    framePerStep = 120;
    localFrames = 0;
    progressRatio = 0;
    mapExtent = [9999, 9999, -9999, -9999];

    // -----------------------------------------------------------------------
    constructor(configure) {
        this.id = configure.id;
        this.geojsonUrl = configure.geojsonUrl;
        this.stationUrl = configure.stationUrl;
        this.uvUrls = configure.uvUrls;
        this.binPrefix = configure.binPrefix || '';
        this.totalResourceCount = configure.uvUrls.length;
        this.uvResourcePointer = 1;

        if (configure.particleNum !== undefined) this.particleNum = configure.particleNum;
        if (configure.velocityFactor !== undefined) this.velocityFactor = configure.velocityFactor;
        if (configure.aaWidth !== undefined) this.aaWidth = configure.aaWidth;
        if (configure.fillWidth !== undefined) this.fillWidth = configure.fillWidth;
        if (configure.fadeFactor !== undefined) this.fadeFactor = configure.fadeFactor;
        if (configure.framePerStep !== undefined) this.framePerStep = configure.framePerStep;
        if (configure.dropRate !== undefined) this.dropRate = configure.dropRate;
        if (configure.dropRateBump !== undefined) this.dropRateBump = configure.dropRateBump;

        this.gui = null;
        this.guiParams = {
            particleNum: this.particleNum,
            velocityFactor: this.velocityFactor,
            fadeFactor: this.fadeFactor,
            aaWidth: this.aaWidth,
            fillWidth: this.fillWidth,
            dropRate: this.dropRate,
            framePerStep: this.framePerStep,

            delaunay: true,
            delaunay_showing: false,
            simulate: true,
            final_showing: true,
            onlySegment: false,
            historyAndSegment: true,
            clear_fbo: false,

            reseed: () => {
                this._reSeed(this.GL);
            },

            nextFrame: () => {
                this._nextStep(this.GL);
            },

            info: {
                flowMaxVelocity: 0,
                progressRatio: 0,
                globalFrames: 0,
            }
        };
    }

    // -----------------------------------------------------------------------
    // Mapbox 生命周期：onAdd
    // -----------------------------------------------------------------------
    async onAdd(map, gl) {
        // 启用所有可用 WebGL 扩展
        gl.getSupportedExtensions()?.forEach(ext => gl.getExtension(ext));

        this.map = map;
        this.GL = gl;

        await this._initMaskPass(gl);
        await this._initDelaunayPass(gl);
        await this._initShowingPass(gl);
        await this._initSimulatePass(gl);
        await this._initSegmentPass(gl);
        await this._initHistoryPass(gl);
        await this._initFinalPass(gl);

        this.programControl = {
            delaunay: true,
            delaunay_showing: false,
            simulate: true,
            final_showing: true,
            clear_fbo: false,
            onlySegment: false,
            historyAndSegment: true,
        };

        const idle = () => {
            this.programControl.historyAndSegment = false;
            this.programControl.onlySegment = true;
        };
        const restart = () => {
            this._reSeed(gl);
            this.programControl.historyAndSegment = true;
            this.programControl.onlySegment = false;
        };

        ['movestart', 'move', 'moveend', 'dragstart', 'drag', 'dragend',
            'zoomstart', 'zoom', 'zoomend', 'rotatestart', 'rotate', 'rotateend',
            'pitchstart', 'pitch', 'pitchend'].forEach(evt => {
                map.on(evt, evt.endsWith('end') ? restart : idle);
            });

        this.nowHistoryTrajectoryTexture = this.trajectoryTexture_1;
        this.nowTotalTrajectoryTexture = this.trajectoryTexture_2;
        this._initGUI();
        this.ready = true;
    }

    // -----------------------------------------------------------------------
    // Mapbox 生命周期：render
    // -----------------------------------------------------------------------
    render(gl, matrix) {
        if (!this.ready) return;

        const mapCenter = mapboxgl.MercatorCoordinate.fromLngLat(this.map.getCenter());
        const mercatorCenterOffsetMatrix = [
            1, 0, 0, mapCenter.x,
            0, 1, 0, mapCenter.y,
            0, 0, 1, 0,
            0, 0, 0, 1,
        ];
        const centerXdec = GLUtils.encodeFloatToDouble(mapCenter.x);
        const centerYdec = GLUtils.encodeFloatToDouble(mapCenter.y);

        // 更新帧计数
        this.globalFrames += 1;
        this.localFrames = (this.localFrames + 1) % this.framePerStep;
        this.progressRatio = this.localFrames / this.framePerStep;
        this.mapExtent = getMapExtent(this.map);
        this.randomSeed = Math.random();

        if (this.localFrames === 0) this._nextStep(gl);
        this._xfSwap(this.globalFrames);

        // ── Pass 0：掩膜纹理 ──────────────────────────────────────────────────
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.maskFbo);
        gl.useProgram(this.program_mask);
        gl.bindVertexArray(this.vao_mask);
        gl.uniformMatrix4fv(this.Locations_mask.u_matrix, false, matrix);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.maskIndexBuffer);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawElements(gl.TRIANGLES, this.maskIndexLength, gl.UNSIGNED_SHORT, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);

        // ── Pass 1：Delaunay 插值 → UV 纹理 ───────────────────────────────────
        if (this.programControl.delaunay) {
            gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo_delaunay);
            gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
            gl.useProgram(this.programe_delaunay);
            gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
            gl.uniformMatrix4fv(this.Locations_delaunay.u_matrix, false, matrix);
            gl.uniform4f(this.Locations_delaunay.u_flowExtent,
                this.flowExtent[0], this.flowExtent[1], this.flowExtent[2], this.flowExtent[3]);
            gl.uniform1f(this.Locations_delaunay.progressRatio, this.progressRatio);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, this.maskTexture);
            gl.uniform1i(this.Locations_delaunay.maskTexture, 0);
            gl.bindVertexArray(this.vao_delaunay);
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.stationIndexBuffer);
            gl.drawElements(gl.TRIANGLES, this.indexLength_delaunay, gl.UNSIGNED_INT, 0);
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        }

        // ── Pass 2：粒子模拟（Transform Feedback）────────────────────────────
        if (this.programControl.simulate) {
            gl.enable(gl.RASTERIZER_DISCARD);
            gl.useProgram(this.program_simulate);
            gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
            gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, this.nowXFO_simu);
            gl.bindVertexArray(this.nowXFVAO_simu);
            const L = this.Locations_simulate;
            gl.uniform4f(L.mapExtent, this.mapExtent[0], this.mapExtent[1], this.mapExtent[2], this.mapExtent[3]);
            gl.uniform4f(L.flowExtent, this.flowExtent[0], this.flowExtent[1], this.flowExtent[2], this.flowExtent[3]);
            gl.uniformMatrix4fv(L.u_matrix, false, matrix);
            gl.uniform1f(L.maxSpeed, this.flowMaxVelocity);
            gl.uniform1f(L.randomSeed, Math.random());
            gl.uniform1i(L.particleNum, this.particleNum);
            gl.uniform1f(L.dropRate, this.dropRate);
            gl.uniform1f(L.dropRateBump, this.dropRateBump);
            gl.uniform1f(L.speedFactor, this.velocityFactor);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, this.uvTexture);
            gl.beginTransformFeedback(gl.POINTS);
            gl.drawArrays(gl.POINTS, 0, this.particleNum);
            gl.endTransformFeedback();
            gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
            gl.bindBuffer(gl.ARRAY_BUFFER, null);
            gl.disable(gl.RASTERIZER_DISCARD);
        }

        // ── 可选：清空 FBO ────────────────────────────────────────────────────
        if (this.programControl.clear_fbo) {
            [this.nowHideFBO, this.nowRenderFBO].forEach(fbo => {
                gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
                gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
            });
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        }

        // ── Pass 3a：历史轨迹 + 当前线段（正常移动时）────────────────────────
        if (this.programControl.historyAndSegment) {
            gl.bindFramebuffer(gl.FRAMEBUFFER, this.nowRenderFBO);
            gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
            gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);

            // 历史轨迹淡化
            gl.useProgram(this.program_historyShowing);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, this.nowHistoryTrajectoryTexture);
            gl.uniform1i(this.Locations_historyShowing.showTexture, 0);
            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_2D, this.uvTexture);
            gl.uniform1i(this.Locations_historyShowing.uv_texture, 1);
            gl.uniform1f(this.Locations_historyShowing.fadeFactor, this.fadeFactor);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

            // 当前线段
            this._drawSegments(gl, matrix, mercatorCenterOffsetMatrix, centerXdec, centerYdec);
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        }

        // ── Pass 3b：仅线段（地图移动中）────────────────────────────────────
        if (this.programControl.onlySegment) {
            gl.bindFramebuffer(gl.FRAMEBUFFER, this.nowRenderFBO);
            gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
            gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
            this._drawSegments(gl, matrix, mercatorCenterOffsetMatrix, centerXdec, centerYdec);
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        }

        // ── Pass 4：UV 预览（调试用，默认关闭）────────────────────────────────
        if (this.programControl.delaunay_showing) {
            gl.bindFramebuffer(gl.FRAMEBUFFER, this.nowRenderFBO);
            gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
            gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
            gl.useProgram(this.program_showing);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, this.uvTexture);
            gl.bindVertexArray(this.vao_showing);
            gl.uniform1i(this.Locations_showing.uv_texture, 0);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        }

        // ── Pass 5：最终输出到画布 ────────────────────────────────────────────
        if (this.programControl.final_showing) {
            gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
            gl.useProgram(this.program_finalShowing);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, this.nowTotalTrajectoryTexture);
            gl.uniform1i(this.Locations_finalShowing.showTexture, 0);
            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_2D, this.uvTexture);
            gl.uniform1i(this.Locations_finalShowing.uvTexture, 1);
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }

        this.map.triggerRepaint();
    }

    // -----------------------------------------------------------------------
    // Mapbox 生命周期：onRemove
    // -----------------------------------------------------------------------
    onRemove(map, gl) {
        this.ready = false;
        if (this.gui) {
            this.gui.destroy()
            this.gui = null
        }
    }


    // -----------------------------------------------------------------------
    // 公开 API
    // -----------------------------------------------------------------------
    hide() { this.map?.setLayoutProperty(this.id, 'visibility', 'none'); }
    show() { this.map?.setLayoutProperty(this.id, 'visibility', 'visible'); }
    destroy() { this.map?.removeLayer(this.id); }

    /** 跳转到指定进度（0~100） */
    async setProgress(progress) {
        const x = Math.ceil(progress / 100 * (this.uvUrls.length - 1));
        const next = (x + 1 < this.uvUrls.length) ? x + 1 : 0;

        const i0 = this.uvResourcePointer % 3;
        const i1 = (this.uvResourcePointer + 1) % 3;
        const i2 = (this.uvResourcePointer + 2) % 3;

        this.velocityData_Array[i0] = await this._fetchBinary(this.binPrefix + this.uvUrls[x]);
        this.velocityData_Array[i1] = await this._fetchBinary(this.binPrefix + this.uvUrls[next]);
        this.velocityData_Array[i2] = await this._fetchBinary(this.binPrefix + this.uvUrls[i2]);

        const gl = this.GL;
        this.velocityData_from = this.velocityData_Array[i0];
        this.velocityData_to = this.velocityData_Array[i1];
        gl.bindBuffer(gl.ARRAY_BUFFER, this.velocityBuffer_from);
        gl.bufferData(gl.ARRAY_BUFFER, this.velocityData_from, gl.STATIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.velocityBuffer_to);
        gl.bufferData(gl.ARRAY_BUFFER, this.velocityData_to, gl.STATIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);

        this.progressRatio = 0;
        this.localFrames = 0;
        this.uvResourcePointer = x;
    }

    // -----------------------------------------------------------------------
    // 内部：Pass 初始化
    // -----------------------------------------------------------------------
    async _initMaskPass(gl) {
        const { vertexData, indexData } = await this._parsePolygon(this.geojsonUrl);

        const vs = GLUtils.createShader(gl, gl.VERTEX_SHADER, SHADERS.polygonVert);
        const fs = GLUtils.createShader(gl, gl.FRAGMENT_SHADER, SHADERS.polygonFrag);
        this.program_mask = GLUtils.createProgram(gl, vs, fs);

        this.maskTexture = GLUtils.createCanvasSizeTexture(gl);
        this.maskFbo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.maskFbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.maskTexture, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);

        this.Locations_mask.a_postion = gl.getAttribLocation(this.program_mask, 'a_position');
        this.Locations_mask.u_matrix = gl.getUniformLocation(this.program_mask, 'u_matrix');

        this.maskPosBuffer = GLUtils.createVBO(gl, vertexData);
        this.maskIndexBuffer = GLUtils.createIBO(gl, indexData);
        this.maskIndexLength = indexData.length;

        this.vao_mask = gl.createVertexArray();
        gl.bindVertexArray(this.vao_mask);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.maskPosBuffer);
        gl.enableVertexAttribArray(this.Locations_mask.a_postion);
        gl.vertexAttribPointer(this.Locations_mask.a_postion, 2, gl.FLOAT, false, 0, 0);
        gl.bindVertexArray(null);
    }

    async _initDelaunayPass(gl) {
        const { vertexData_station, indexData_station } =
            await this._getStationData(this.binPrefix + this.stationUrl);
        this.vertexData_station = vertexData_station;
        this.indexData_station = indexData_station;

        this.velocityData_Array[0] = await this._getVelocityData(this.binPrefix + this.uvUrls[0]);
        this.velocityData_Array[1] = await this._getVelocityData(this.binPrefix + this.uvUrls[1]);
        this.velocityData_Array[2] = await this._getVelocityData(this.binPrefix + this.uvUrls[2]);

        this.uvResourcePointer = 1;
        this.velocityData_from = this.velocityData_Array[0];
        this.velocityData_to = this.velocityData_Array[1];

        const vs = GLUtils.createShader(gl, gl.VERTEX_SHADER, SHADERS.delaunayVert);
        const fs = GLUtils.createShader(gl, gl.FRAGMENT_SHADER, SHADERS.delaunayFrag);
        this.programe_delaunay = GLUtils.createProgram(gl, vs, fs);

        const L = this.Locations_delaunay;
        L.a_position = gl.getAttribLocation(this.programe_delaunay, 'a_position');
        L.a_velocity_from = gl.getAttribLocation(this.programe_delaunay, 'a_velocity_from');
        L.a_velocity_to = gl.getAttribLocation(this.programe_delaunay, 'a_velocity_to');
        L.progressRatio = gl.getUniformLocation(this.programe_delaunay, 'progressRatio');
        L.u_flowExtent = gl.getUniformLocation(this.programe_delaunay, 'u_flowExtent');
        L.u_matrix = gl.getUniformLocation(this.programe_delaunay, 'u_matrix');
        L.maskTexture = gl.getUniformLocation(this.programe_delaunay, 'u_maskTexture');

        this.vao_delaunay = gl.createVertexArray();
        gl.bindVertexArray(this.vao_delaunay);
        this.indexLength_delaunay = indexData_station.length;

        this.stationBuffer = GLUtils.createVBO(gl, Array.from(new Float32Array(vertexData_station)));
        gl.bindBuffer(gl.ARRAY_BUFFER, this.stationBuffer);
        gl.enableVertexAttribArray(L.a_position);
        gl.vertexAttribPointer(L.a_position, 2, gl.FLOAT, false, 0, 0);

        this.velocityBuffer_from = GLUtils.createVBO(gl, Array.from(new Float32Array(this.velocityData_from)));
        gl.bindBuffer(gl.ARRAY_BUFFER, this.velocityBuffer_from);
        gl.enableVertexAttribArray(L.a_velocity_from);
        gl.vertexAttribPointer(L.a_velocity_from, 2, gl.FLOAT, false, 0, 0);

        this.velocityBuffer_to = GLUtils.createVBO(gl, Array.from(new Float32Array(this.velocityData_to)));
        gl.bindBuffer(gl.ARRAY_BUFFER, this.velocityBuffer_to);
        gl.enableVertexAttribArray(L.a_velocity_to);
        gl.vertexAttribPointer(L.a_velocity_to, 2, gl.FLOAT, false, 0, 0);

        this.stationIndexBuffer = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.stationIndexBuffer);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(indexData_station), gl.STATIC_DRAW);
        gl.bindVertexArray(null);

        this.uvTexture = GLUtils.createCanvasSizeTexture(gl, 'RG32F');
        this.fbo_delaunay = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo_delaunay);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.uvTexture, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    async _initShowingPass(gl) {
        const vs = GLUtils.createShader(gl, gl.VERTEX_SHADER, SHADERS.showingVert);
        const fs = GLUtils.createShader(gl, gl.FRAGMENT_SHADER, SHADERS.showingFrag);
        this.program_showing = GLUtils.createProgram(gl, vs, fs);

        const L = this.Locations_showing;
        L.a_pos = gl.getAttribLocation(this.program_showing, 'a_pos');
        L.a_texCoord = gl.getAttribLocation(this.program_showing, 'a_texCoord');
        L.uv_texture = gl.getUniformLocation(this.program_showing, 'showingTexture');

        this.vao_showing = gl.createVertexArray();
        gl.bindVertexArray(this.vao_showing);
        this.positionBuffer_showing = GLUtils.createVBO(gl, [-1, -1, 1, -1, -1, 1, 1, 1]);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.positionBuffer_showing);
        gl.enableVertexAttribArray(L.a_pos);
        gl.vertexAttribPointer(L.a_pos, 2, gl.FLOAT, false, 0, 0);
        this.texCoordBuffer_showing = GLUtils.createVBO(gl, [0, 1, 1, 1, 0, 0, 1, 0]);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.texCoordBuffer_showing);
        gl.enableVertexAttribArray(L.a_texCoord);
        gl.vertexAttribPointer(L.a_texCoord, 2, gl.FLOAT, false, 0, 0);
        gl.bindVertexArray(null);
    }

    async _initSimulatePass(gl) {
        const n = this.maxParticleNum;
        const particleData1 = new Array(n * 4).fill(0);
        const particleData2 = new Array(n * 4).fill(0);
        const velData1 = new Array(n).fill(0);
        const velData2 = new Array(n).fill(0);
        for (let i = 0; i < n; i++) {
            particleData2[i * 4 + 0] = particleData1[i * 4 + 0] = Math.random();
            particleData2[i * 4 + 1] = particleData1[i * 4 + 1] = Math.random();
            particleData2[i * 4 + 2] = particleData1[i * 4 + 2] = Math.random();
            particleData2[i * 4 + 3] = particleData1[i * 4 + 3] = Math.random();
        }
        this.particleRandomInitData = particleData1;
        this.velocityEmptyInitData = velData1;

        const vs = GLUtils.createShader(gl, gl.VERTEX_SHADER, SHADERS.simulateVert);
        const fs = GLUtils.createShader(gl, gl.FRAGMENT_SHADER, SHADERS.simulateFrag);
        this.program_simulate = GLUtils.createProgram2(gl, vs, fs,
            ['out_particleInfo', 'out_verlocity']);

        const L = this.Locations_simulate;
        L.a_particleInfo = gl.getAttribLocation(this.program_simulate, 'a_particleInfo');
        ['mapExtent', 'flowExtent', 'u_matrix', 'maxSpeed', 'randomSeed',
            'particleNum', 'dropRate', 'dropRateBump', 'speedFactor', 'uvTexture']
            .forEach(u => { L[u] = gl.getUniformLocation(this.program_simulate, u); });

        this.velocityBuffer1 = GLUtils.createVBO(gl, velData1);
        this.velocityBuffer2 = GLUtils.createVBO(gl, velData2);

        const _setupVAO = (vao, pBuf) => {
            gl.bindVertexArray(vao);
            gl.bindBuffer(gl.ARRAY_BUFFER, pBuf);
            gl.enableVertexAttribArray(L.a_particleInfo);
            gl.vertexAttribPointer(L.a_particleInfo, 4, gl.FLOAT, false, 0, 0);
            gl.bindVertexArray(null);
        };
        this.vao_simulate_1 = gl.createVertexArray();
        this.pposBuffer_simulate_1 = GLUtils.createVBO(gl, particleData1);
        _setupVAO(this.vao_simulate_1, this.pposBuffer_simulate_1);

        this.vao_simulate_2 = gl.createVertexArray();
        this.pposBuffer_simulate_2 = GLUtils.createVBO(gl, particleData2);
        _setupVAO(this.vao_simulate_2, this.pposBuffer_simulate_2);

        this.xfo_simulate_1 = gl.createTransformFeedback();
        gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, this.xfo_simulate_1);
        gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, this.pposBuffer_simulate_2);
        gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 1, this.velocityBuffer2);
        gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);

        this.xfo_simulate_2 = gl.createTransformFeedback();
        gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, this.xfo_simulate_2);
        gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, this.pposBuffer_simulate_1);
        gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 1, this.velocityBuffer1);
        gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
    }

    async _initSegmentPass(gl) {
        const vs = GLUtils.createShader(gl, gl.VERTEX_SHADER, SHADERS.segmentVert);
        const fs = GLUtils.createShader(gl, gl.FRAGMENT_SHADER, SHADERS.segmentFrag);
        this.program_segmentShowing = GLUtils.createProgram(gl, vs, fs);

        const L = this.Locations_segmentShowing;
        ['a_positionInfo', 'a_velocity'].forEach(a => { L[a] = gl.getAttribLocation(this.program_segmentShowing, a); });
        ['u_matrix', 'u_centerOffsetMatrix', 'u_centerHigh', 'u_centerLow',
            'maxSpeed', 'u_canvasSize', 'aaWidth', 'fillWidth'].forEach(u => { L[u] = gl.getUniformLocation(this.program_segmentShowing, u); });

        const _setupVAO = (vao, posBuf, velBuf) => {
            gl.bindVertexArray(vao);
            gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
            gl.enableVertexAttribArray(L.a_positionInfo);
            gl.vertexAttribPointer(L.a_positionInfo, 4, gl.FLOAT, false, 0, 0);
            gl.vertexAttribDivisor(L.a_positionInfo, 1);
            gl.bindBuffer(gl.ARRAY_BUFFER, velBuf);
            gl.enableVertexAttribArray(L.a_velocity);
            gl.vertexAttribPointer(L.a_velocity, 1, gl.FLOAT, false, 0, 0);
            gl.vertexAttribDivisor(L.a_velocity, 1);
            gl.bindVertexArray(null);
        };

        this.vao_segmentShowing1 = gl.createVertexArray();
        _setupVAO(this.vao_segmentShowing1, this.pposBuffer_simulate_2, this.velocityBuffer2);

        this.vao_segmentShowing2 = gl.createVertexArray();
        _setupVAO(this.vao_segmentShowing2, this.pposBuffer_simulate_1, this.velocityBuffer1);
    }

    async _initHistoryPass(gl) {
        const vs = GLUtils.createShader(gl, gl.VERTEX_SHADER, SHADERS.historyTrajectoryVert);
        const fs = GLUtils.createShader(gl, gl.FRAGMENT_SHADER, SHADERS.historyTrajectoryFrag);
        this.program_historyShowing = GLUtils.createProgram(gl, vs, fs);

        const _makeFBO = () => {
            const tex = GLUtils.createCanvasSizeTexture(gl, 'RGBA8');
            const fbo = gl.createFramebuffer();
            gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            return { tex, fbo };
        };
        const r1 = _makeFBO(); this.trajectoryTexture_1 = r1.tex; this.fbo_historyShowing_1 = r1.fbo;
        const r2 = _makeFBO(); this.trajectoryTexture_2 = r2.tex; this.fbo_historyShowing_2 = r2.fbo;

        const L = this.Locations_historyShowing;
        L.showTexture = gl.getUniformLocation(this.program_historyShowing, 'showTexture');
        L.uv_texture = gl.getUniformLocation(this.program_historyShowing, 'uv_texture');
        L.fadeFactor = gl.getUniformLocation(this.program_historyShowing, 'fadeFactor');
    }

    async _initFinalPass(gl) {
        const vs = GLUtils.createShader(gl, gl.VERTEX_SHADER, SHADERS.finalVert);
        const fs = GLUtils.createShader(gl, gl.FRAGMENT_SHADER, SHADERS.finalFrag);
        this.program_finalShowing = GLUtils.createProgram(gl, vs, fs);
        this.Locations_finalShowing.showTexture = gl.getUniformLocation(this.program_finalShowing, 'showTexture');
        this.Locations_finalShowing.uvTexture = gl.getUniformLocation(this.program_finalShowing, 'uvTexture');
    }

    // -----------------------------------------------------------------------
    // 内部：渲染线段
    // -----------------------------------------------------------------------
    _drawSegments(gl, matrix, centerOffsetMatrix, centerXdec, centerYdec) {
        const L = this.Locations_segmentShowing;
        gl.useProgram(this.program_segmentShowing);
        gl.uniformMatrix4fv(L.u_matrix, false, matrix);
        gl.uniformMatrix4fv(L.u_centerOffsetMatrix, false, centerOffsetMatrix);
        gl.uniform2f(L.u_centerHigh, centerXdec[0], centerYdec[0]);
        gl.uniform2f(L.u_centerLow, centerXdec[1], centerYdec[1]);
        gl.uniform1f(L.maxSpeed, this.flowMaxVelocity);
        gl.uniform2f(L.u_canvasSize, gl.canvas.width, gl.canvas.height);
        gl.uniform1f(L.aaWidth, this.aaWidth);
        gl.uniform1f(L.fillWidth, this.fillWidth);
        gl.bindVertexArray(this.nowSegRenderVAO);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.particleNum);
    }

    // -----------------------------------------------------------------------
    // 内部：双缓冲交换
    // -----------------------------------------------------------------------
    _xfSwap(count) {
        if (count % 2 === 1) {
            this.nowXFVAO_simu = this.vao_simulate_1;
            this.nowXFO_simu = this.xfo_simulate_1;
            this.nowSegRenderVAO = this.vao_segmentShowing1;
            this.nowRenderFBO = this.fbo_historyShowing_1;
            this.nowHideFBO = this.fbo_historyShowing_2;
            this.nowHistoryTrajectoryTexture = this.trajectoryTexture_2;
            this.nowTotalTrajectoryTexture = this.trajectoryTexture_1;
        } else {
            this.nowXFVAO_simu = this.vao_simulate_2;
            this.nowXFO_simu = this.xfo_simulate_2;
            this.nowSegRenderVAO = this.vao_segmentShowing2;
            this.nowRenderFBO = this.fbo_historyShowing_2;
            this.nowHideFBO = this.fbo_historyShowing_1;
            this.nowHistoryTrajectoryTexture = this.trajectoryTexture_1;
            this.nowTotalTrajectoryTexture = this.trajectoryTexture_2;
        }
    }

    // -----------------------------------------------------------------------
    // 内部：推进到下一个时间步
    // -----------------------------------------------------------------------
    _nextStep(gl) {
        this.uvResourcePointer = (this.uvResourcePointer + 1) % this.totalResourceCount;
        const fromIndex = (this.uvResourcePointer - 1 + 3) % 3;
        const toIndex = this.uvResourcePointer % 3;
        const updateIndex = (this.uvResourcePointer + 1) % 3;
        this.velocityData_from = this.velocityData_Array[fromIndex];
        this.velocityData_to = this.velocityData_Array[toIndex];
        gl.bindBuffer(gl.ARRAY_BUFFER, this.velocityBuffer_from);
        gl.bufferData(gl.ARRAY_BUFFER, this.velocityData_from, gl.STATIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.velocityBuffer_to);
        gl.bufferData(gl.ARRAY_BUFFER, this.velocityData_to, gl.STATIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);

        this._getVelocityData(this.binPrefix + this.uvUrls[this.uvResourcePointer])
            .then(data => { this.velocityData_Array[updateIndex] = data; });
    }

    // -----------------------------------------------------------------------
    // 内部：重置粒子位置
    // -----------------------------------------------------------------------
    _reSeed(gl) {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.pposBuffer_simulate_1);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.particleRandomInitData), gl.STATIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.velocityBuffer1);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.velocityEmptyInitData), gl.STATIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.pposBuffer_simulate_2);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.particleRandomInitData), gl.STATIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.velocityBuffer2);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.velocityEmptyInitData), gl.STATIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
    }

    // -----------------------------------------------------------------------
    // 内部：数据加载
    // -----------------------------------------------------------------------
    async _fetchBinary(url) {
        console.log(`Fetching binary data from: ${url}`);
        const res = await fetch(url);
        const buf = await res.arrayBuffer();
        return new Float32Array(buf);
    }

    async _getStationData(url) {
        const raw = await this._fetchBinary(url);
        const meshes = Delaunay.from(
            Array.from({ length: raw.length / 2 }, (_, i) => [raw[i * 2], raw[i * 2 + 1]])
        );
        const indexData = meshes.triangles;
        const vertexData = raw;
        for (let i = 0; i < vertexData.length; i += 2) {
            const lng = vertexData[i], lat = vertexData[i + 1];
            if (lng < this.flowExtent[0]) this.flowExtent[0] = lng;
            if (lat < this.flowExtent[1]) this.flowExtent[1] = lat;
            if (lng > this.flowExtent[2]) this.flowExtent[2] = lng;
            if (lat > this.flowExtent[3]) this.flowExtent[3] = lat;
        }
        console.log('Station data loaded. Flow extent:', this.flowExtent);
        return { vertexData_station: vertexData, indexData_station: indexData };
    }

    async _getVelocityData(url) {
        const data = await this._fetchBinary(url);
        for (let i = 0; i < data.length; i += 2) {
            const v = Math.sqrt(data[i] ** 2 + data[i + 1] ** 2);
            if (v > this.flowMaxVelocity) this.flowMaxVelocity = v;
        }
        return data;
    }

    async _parsePolygon(url) {
        let vertexData, indexData;
        if (this.geojsonUrl) {
            const res = await fetch(url);
            const geojson = await res.json();
            const coordinate = geojson.features[0].geometry.coordinates[0];
            const data = flatten(coordinate);
            const triangle = earcut(data.vertices, data.holes, data.dimensions);
            const coords = data.vertices;
            const _vertexData = [];
            for (let i = 0; i < coords.length; i += 2) {
                const [x, y] = this._lnglat2Mercator(coords[i], coords[i + 1]);
                _vertexData.push(x, y);
            }
            vertexData = _vertexData;
            indexData = triangle;
        } else {
            // global
            vertexData = [0, 0.0016379147860542769, 0, 0.9983620852139461, 1, 0.9983620852139461, 1, 0.0016379147860542769, 0, 0.0016379147860542769]
            indexData = [3, 0, 1, 1, 2, 3]
        }
        return { vertexData, indexData };
    }

    _lnglat2Mercator(lng, lat) {
        const x = (180 + lng) / 360;
        const y = (180 - (180 / Math.PI) * Math.log(
            Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))) / 360;
        return [x, y];
    }

    _initGUI() {

        this.gui = new dat.GUI();

        // =========================
        // Flow
        // =========================

        const flowFolder = this.gui.addFolder('Flow');

        flowFolder.add(this.guiParams, 'velocityFactor', 0.1, 100.0, 0.1)
            .onChange(v => this.velocityFactor = v);

        flowFolder.add(this.guiParams, 'fadeFactor', 0.8, 1.0, 0.001)
            .onChange(v => this.fadeFactor = v);

        flowFolder.add(this.guiParams, 'dropRate', 0.0, 0.1, 0.0001)
            .onChange(v => this.dropRate = v);

        flowFolder.add(this.guiParams, 'framePerStep', 1, 300, 1)
            .onChange(v => this.framePerStep = v);

        flowFolder.open();

        // =========================
        // Segment
        // =========================

        const segmentFolder = this.gui.addFolder('Segment');

        segmentFolder.add(this.guiParams, 'aaWidth', 0.0, 10.0, 0.1)
            .onChange(v => this.aaWidth = v);

        segmentFolder.add(this.guiParams, 'fillWidth', 0.1, 20.0, 0.1)
            .onChange(v => this.fillWidth = v);

        segmentFolder.open();

        // =========================
        // Particle
        // =========================

        const particleFolder = this.gui.addFolder('Particle');

        particleFolder.add(this.guiParams, 'particleNum', 1024, this.maxParticleNum, 1024)
            .onFinishChange(v => {
                this.particleNum = Math.floor(v);
                this._reSeed(this.GL);
            });

        particleFolder.add(this.guiParams, 'reseed');

        particleFolder.open();

        // =========================
        // Pass Switch
        // =========================

        const passFolder = this.gui.addFolder('Pass');

        [
            'delaunay',
            'delaunay_showing',
            'simulate',
            'final_showing',
            'onlySegment',
            'historyAndSegment',
            'clear_fbo'
        ].forEach(key => {

            passFolder.add(this.guiParams, key)
                .onChange(v => {
                    this.programControl[key] = v;
                });

        });

        passFolder.open();

        // =========================
        // Resource
        // =========================

        const resourceFolder = this.gui.addFolder('Resource');

        resourceFolder.add({
            nextFrame: () => {
                this._nextStep(this.GL);
            }
        }, 'nextFrame');

        resourceFolder.open();
    }
}
