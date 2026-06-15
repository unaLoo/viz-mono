import earcut from 'earcut';
import { flatten } from 'earcut'
import { Delaunay } from 'd3-delaunay';
import * as dat from 'dat.gui'

/**
 * EulerFlowLayer - 基于屏幕空间的箭头流场 Mapbox 自定义图层
 *
 * 依赖：mapbox-gl、d3-delaunay、earcut
 * 不依赖外部 GLSL 文件，着色器全部内联。
 *
 * 用法示例：
 * ```js
 * import { EulerFlowLayer } from './EulerFlowLayer.js';
 *
 * const layer = new EulerFlowLayer({
 *   id: 'euler-flow',
 *   stationUrl: '/data/stations.bin',   // Float32Array binary: [lng0,lat0, lng1,lat1, ...]
 *   uvUrls: ['/data/uv_00.bin', '/data/uv_01.bin', ...], // Float32Array binary: [u0,v0, u1,v1, ...]
 *   maskPolygonUrl: '/data/mask.geojson', // GeoJSON Polygon，用于裁剪遮罩（可选）
 *   // --- 可选配置 ---
 *   gridNumPerRow: 50,
 *   gridNumPerCol: 30,
 *   velocityFactor: 300.0,
 *   arrowAngle: 30,
 *   arrowLength: 7,
 *   fillWidth: 0.5,
 *   aaWidth: 2.0,
 *   arrowColor: [255, 255, 255],
 *   framePerStep: 120,
 *   steady: false,
 * });
 *
 * map.addLayer(layer);
 * ```
 */

// ─────────────────────────────────────────────
// GLSL 着色器源码（内联）
// ─────────────────────────────────────────────

const GLSL = {

    // Mask pass：将多边形光栅化到帧缓冲，生成遮罩纹理
    polygon_vert: `#version 300 es
layout(location = 0) in vec4 a_position;
uniform mat4 u_matrix;
void main() {
    gl_Position = u_matrix * a_position;
}`,

    polygon_frag: `#version 300 es
precision highp float;
out vec4 FragColor;
void main() {
    FragColor = vec4(1.0, 0.0, 0.0, 1.0);
}`,

    // Delaunay pass：将站点插值速度写入 UV 纹理
    delaunay_vert: `#version 300 es
in vec2 a_position;
in vec2 a_velocity_from;
in vec2 a_velocity_to;
uniform float progressRatio;
uniform vec4 u_flowExtent;
uniform mat4 u_matrix;
uniform sampler2D u_mask;
out vec2 v_velocity;
const float PI = 3.141592653;
vec2 lnglat2Mercator(float lng, float lat) {
    float x = (180.0 + lng) / 360.0;
    float y = (180.0 - (180.0 / PI) * log(tan(PI / 4.0 + (lat * PI) / 360.0))) / 360.0;
    return vec2(x, y);
}
void main() {
    vec2 mercator = lnglat2Mercator(a_position.x, a_position.y);
    v_velocity = mix(a_velocity_from, a_velocity_to, progressRatio);
    gl_Position = u_matrix * vec4(mercator, 0.0, 1.0);
}`,

    delaunay_frag: `#version 300 es
precision highp float;
in vec2 v_velocity;
uniform sampler2D u_mask;
out vec2 fragColor;
void main() {
    vec2 fragCoord = gl_FragCoord.xy;
    vec2 screenSize = vec2(textureSize(u_mask, 0));
    vec2 uv = fragCoord / screenSize;
    float valid = texture(u_mask, uv).r;
    if (valid == 0.0) { fragColor = vec2(0.0); return; }
    fragColor = v_velocity;
}`,

    // Showing pass：将 UV 纹理以伪彩色渲染到全屏四边形（背景可视化）
    showing_vert: `#version 300 es
in vec4 a_pos;
in vec2 a_texCoord;
uniform sampler2D showingTexture;
uniform sampler2D mask;
out vec2 v_texCoord;
void main() {
    v_texCoord = a_texCoord;
    gl_Position = a_pos * vec4(1, -1, 1, 1);
}`,

    showing_frag: `#version 300 es

precision highp float;

in vec2 v_texCoord;

uniform sampler2D showingTexture;
uniform sampler2D mask;
uniform float maxV;

out vec4 fragColor;

const vec3 colorRamp[10] = vec3[10](
    vec3(66,118,250),
    vec3(108,140,252),
    vec3(141,163,253),
    vec3(171,186,254),
    vec3(200,209,254),
    vec3(249,195,196),
    vec3(254,166,166),
    vec3(255,137,135),
    vec3(254,105,103),
    vec3(249,67,70)
);

const float minV = 0.0;

vec3 sampleRamp(float t) {

    t = clamp(t, 0.0, 1.0);

    float scaled = t * 9.0;

    int i0 = int(floor(scaled));
    int i1 = min(i0 + 1, 9);

    float f = fract(scaled);

    vec3 c0 = colorRamp[i0];
    vec3 c1 = colorRamp[i1];

    return mix(c0, c1, f) / 255.0;
}

void main() {

    vec2 velocity = texture(showingTexture, v_texCoord).rg;

    float maskValue = texture(mask, v_texCoord).r;

    if (maskValue < 0.5) {
        discard;
    }

    float speed = length(velocity);

    if (speed < 0.0001) {
        discard;
    }

    float normalized = (speed - minV) / (maxV - minV);

    vec3 color = sampleRamp(normalized);

    // 轻微 gamma 增强
    color = pow(color, vec3(0.85));

    fragColor = vec4(color, 0.85);
}`,

    // Simulate pass（Transform Feedback）：推进每个箭头起点 → 终点
    simulate_vert: `#version 300 es
in vec2 a_startPos;
uniform vec4 mapExtent;
uniform vec4 flowExtent;
uniform mat4 u_matrix;
uniform float speedFactor;
uniform sampler2D uvTexture;
out vec2 out_endPos;
const float PI = 3.14159265359;
const float EARTH_RADIUS = 6371000.0;
vec2 lnglat2Mercator(float lng, float lat) {
    float x = (180.0 + lng) / 360.0;
    float y = (180.0 - (180.0 / PI) * log(tan(PI / 4.0 + (lat * PI) / 360.0))) / 360.0;
    return vec2(x, y);
}
vec2 uvCorrect(vec2 uv, vec2 dim) { return clamp(uv, vec2(0.0), dim - vec2(1.0)); }
bool validExtent(vec4 r1, vec4 r2) {
    return !(r1.x >= r2.z || r1.z <= r2.x || r1.y >= r2.w || r1.w <= r2.y);
}
vec4 currentExtent() {
    return vec4(max(flowExtent.x,mapExtent.x), max(flowExtent.y,mapExtent.y),
                min(flowExtent.z,mapExtent.z), min(flowExtent.w,mapExtent.w));
}
bool validExtentCheck(vec2 pos, vec4 ext) {
    return pos.x > ext.x && pos.x < ext.z && pos.y > ext.y && pos.y < ext.w;
}
vec2 calculateDisplacedLonLat(float lon, float lat, float offsetX, float offsetY) {
    float latRad = radians(lat);
    float newLat = degrees(latRad + offsetY / EARTH_RADIUS);
    float newLon = degrees(radians(lon) + offsetX / (EARTH_RADIUS * cos(latRad)));
    return vec2(newLon, newLat);
}
vec2 getVelocity(vec2 uv) {
    vec2 dim = vec2(textureSize(uvTexture, 0));
    return texture(uvTexture, uvCorrect(uv, dim)).rg;
}
void main() {
    vec4 cExt = currentExtent();
    vec2 nowPos = a_startPos;
    if (!validExtent(flowExtent, mapExtent) || !validExtentCheck(nowPos, cExt)) {
        out_endPos = nowPos; return;
    }
    vec2 mercatorPos = lnglat2Mercator(nowPos.x, nowPos.y);
    vec4 posCS = u_matrix * vec4(mercatorPos, 0.0, 1.0);
    vec2 uv = (posCS.xy / posCS.w + 1.0) / 2.0;
    vec2 uvSpeed = getVelocity(uv);
    vec2 newPos = calculateDisplacedLonLat(nowPos.x, nowPos.y, uvSpeed.x * speedFactor, uvSpeed.y * speedFactor);
    newPos = clamp(newPos, cExt.xy, cExt.zw);
    if (all(lessThan(abs(uvSpeed), vec2(0.001))) || !validExtentCheck(newPos, cExt)) {
        out_endPos = nowPos;
    } else {
        out_endPos = newPos;
    }
}`,

    simulate_frag: `#version 300 es
precision highp float;
void main() { discard; }`,

    // Segment pass：将起点→终点线段以抗锯齿四边形渲染
    segment_vert: `#version 300 es
in vec2 a_startPos;
in vec2 a_endPos;
uniform mat4 u_matrix;
uniform vec2 u_screenSize;
uniform float aaWidth;
uniform float fillWidth;
out float opacity;
const float PI = 3.14159265359;
vec2 lnglat2Mercator(float lng, float lat) {
    float x = (180.0 + lng) / 360.0;
    float y = (180.0 - (180.0 / PI) * log(tan(PI / 4.0 + (lat * PI) / 360.0))) / 360.0;
    return vec2(x, y);
}
vec4 getClipSpacePosition(vec2 pos) {
    return u_matrix * vec4(lnglat2Mercator(pos.x, pos.y), 0.0, 1.0);
}
void main() {
    vec4 startCS = getClipSpacePosition(a_startPos);
    vec4 endCS   = getClipSpacePosition(a_endPos);
    vec2 startSS = startCS.xy / startCS.w;
    vec2 endSS   = endCS.xy   / endCS.w;
    if (startSS.x < -1.0 || startSS.x > 1.0 || startSS.y < -1.0 || startSS.y > 1.0 ||
        endSS.x   < -1.0 || endSS.x   > 1.0 || endSS.y   < -1.0 || endSS.y   > 1.0) return;
    vec2 dir = normalize(endSS - startSS);
    vec2 offset = normalize(cross(vec3(dir, 0.0), vec3(0.0, 0.0, 1.0)).xy)
                  * (gl_VertexID % 2 == 0 ? 1.0 : -1.0);
    float offsetSS = (fillWidth + aaWidth * 2.0) * 0.5;
    vec2 basePosSS = gl_VertexID / 2 == 0 ? startSS : endSS;
    gl_Position = vec4(basePosSS + offset * offsetSS / u_screenSize, 0.0, 1.0);
    opacity = abs(2.0 * float(gl_InstanceID % 2) - 1.0);
}`,

    segment_frag: `#version 300 es
precision highp float;
in float opacity;
uniform float aaWidth;
uniform float fillWidth;
uniform vec3 u_arrowColor;
const float PI = 3.14159265359;
out vec4 fragColor;
void main() {
    float alpha = 0.7;
    fragColor = vec4(u_arrowColor / 255.0, 1.0) * alpha;
}`,

    // Arrow pass：在终点绘制箭头翼
    arrow_vert: `#version 300 es
in vec2 startPos;
in vec2 endPos;
uniform mat4 u_matrix;
uniform float u_arrowAngle;
uniform float u_arrowLength;
uniform vec2 u_canvasSize;
uniform float u_scaleFactor;
const float PI = 3.1415926535897932384626433832795;
vec2 lnglat2Mercator(float lng, float lat) {
    float x = (180.0 + lng) / 360.0;
    float y = (180.0 - (180.0 / PI) * log(tan(PI / 4.0 + (lat * PI) / 360.0))) / 360.0;
    return vec2(x, y);
}
vec4 getClipSpacePosition(vec2 pos) {
    return u_matrix * vec4(lnglat2Mercator(pos.x, pos.y), 0.0, 1.0);
}
mat2 rotate(float angle, bool clockwise) {
    float s = sin(angle * PI / 180.0);
    float c = cos(angle * PI / 180.0);
    return clockwise ? mat2(c, -s, s, c) : mat2(c, s, -s, c);
}
void main() {
    if (gl_VertexID == 1 || gl_VertexID == 2) {
        gl_Position = getClipSpacePosition(endPos);
        return;
    }
    // float scaleFactor = 1000.0;
    vec2 end2start = normalize(startPos - endPos);
    mat2 rotateM = rotate(u_arrowAngle, gl_VertexID == 0);
    vec2 rotatedVector = rotateM * end2start;
    vec2 offsetedPos = endPos + rotatedVector * u_arrowLength / u_scaleFactor * 0.000001;
    gl_Position = getClipSpacePosition(offsetedPos);
}`,

    arrow_frag: `#version 300 es
precision highp float;
out vec4 fragColor;
uniform vec3 u_arrowColor;
void main() {
    fragColor = vec4(u_arrowColor / 255.0, 1.0);
}`,

    // Point pass（调试用，正常不启用）
    point_vert: `#version 300 es
in vec2 a_pos;
uniform mat4 u_matrix;
uniform sampler2D uvTexture;
const float PI = 3.14159265359;
vec2 lnglat2Mercator(float lng, float lat) {
    float x = (180.0 + lng) / 360.0;
    float y = (180.0 - (180.0 / PI) * log(tan(PI / 4.0 + (lat * PI) / 360.0))) / 360.0;
    return vec2(x, y);
}
void main() {
    vec2 mercator = lnglat2Mercator(a_pos.x, a_pos.y);
    vec4 posCS = u_matrix * vec4(mercator, 0.0, 1.0);
    vec2 uv = (posCS.xy / posCS.w + 1.0) * 0.5;
    vec2 texel = texture(uvTexture, uv).rg;
    if (all(lessThan(texel, vec2(0.001)))) return;
    gl_PointSize = 2.0;
    gl_Position = u_matrix * vec4(mercator, 0.0, 1.0);
}`,

    point_frag: `#version 300 es
precision highp float;
out vec4 fragColor;
void main() { fragColor = vec4(1.0, 0.0, 0.0, 1.0); }`,
};

// ─────────────────────────────────────────────
// WebGL 工具函数
// ─────────────────────────────────────────────

function createShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const info = gl.getShaderInfoLog(shader);
        gl.deleteShader(shader);
        throw new Error('Shader compile error:\n' + info);
    }
    return shader;
}

function createProgram(gl, vs, fs) {
    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        const info = gl.getProgramInfoLog(program);
        gl.deleteProgram(program);
        throw new Error('Program link error:\n' + info);
    }
    return program;
}

function createProgramWithTransformFeedback(gl, vs, fs, varyings) {
    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.transformFeedbackVaryings(program, varyings, gl.INTERLEAVED_ATTRIBS);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        const info = gl.getProgramInfoLog(program);
        gl.deleteProgram(program);
        throw new Error('Program link error:\n' + info);
    }
    return program;
}

function createVBO(gl, data, usage = null) {
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), usage || gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    return buf;
}

function createIBO(gl, data) {
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(data), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
    return buf;
}

function createIBO32(gl, data) {
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(data), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
    return buf;
}

function createCanvasSizeTexture(gl) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(
        gl.TEXTURE_2D, 0, gl.RG32F,
        gl.canvas.width, gl.canvas.height, 0,
        gl.RG, gl.FLOAT, null
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, null);
    return tex;
}

function getMapExtent(map) {
    const b = map.getBounds().toArray();
    return [b[0][0], b[0][1], b[1][0], b[1][1]];
}

// ─────────────────────────────────────────────
// EulerFlowLayer 主类
// ─────────────────────────────────────────────

export class EulerFlowLayer {
    // Mapbox custom layer 必要属性
    id = '';
    type = 'custom';

    gui = null; // dat.GUI 实例

    // 内部状态
    ready = false;
    map = null;
    gl = null;

    // 数据 URL
    stationUrl = '';
    uvUrls = [];
    maskPolygonUrl; // 可选，GeoJSON Polygon

    // 遮罩 Pass
    program_mask = null;
    Locations_mask = {};
    maskTexture = null;
    maskFbo = null;
    vao_mask = null;
    maskPosBuffer = null;
    maskIndexBuffer = null;
    maskIndexLength = 0;

    // Delaunay UV Pass
    programe_delaunay = null;
    Locations_delaunay = {};
    indexLength_delaunay = 0;
    vertexData_station = null;
    indexData_station = null;
    velocityData_Array = [];
    velocityData_from = null;
    velocityData_to = null;
    uvResourcePointer = 1;
    vao_delaunay = null;
    stationBuffer = null;
    stationIndexBuffer = null;
    velocityBuffer_from = null;
    velocityBuffer_to = null;
    uvTexture = null;
    fbo_delaunay = null;

    // Showing Pass
    program_showing = null;
    Locations_showing = {};
    vao_showing = null;
    positionBuffer_showing = null;
    texCoordBuffer_showing = null;

    // Point Pass（调试）
    program_point = null;
    Locations_point = {};
    vao_startPoint = null;
    vao_endPoint = null;
    startPosBuffer = null;
    endPosBuffer = null;
    pointNum = 0;

    // Simulate Pass
    program_simulate = null;
    Locations_simulate = {};
    vao_simulate_1 = null;
    xfo_simulate_1 = null;

    // Segment Pass
    program_segmentShowing = null;
    Locations_segmentShowing = {};
    vao_segmentShowing1 = null;

    // Arrow Pass
    program_arrowShowing = null;
    Locations_arrowShowing = {};
    vao_arrowShowing = null;

    // ── 静态参数 ──
    flowExtent = [9999, 9999, -9999, -9999];
    flowMaxVelocity = 0;

    // ── 可配置参数（可在构造时传入 options 覆盖） ──
    velocityFactor = 300.0;
    aaWidth = 2.0;
    fillWidth = 0.5;
    arrowAngle = 30;
    arrowLength = 7;
    arrowColor = [255, 255, 255];
    gridNumPerRow = 50;
    gridNumPerCol = 30;
    framePerStep = 120;
    steady = false;
    stop = false;

    // ── 动态状态 ──
    globalFrames = 0;
    localFrames = 0;
    progressRatio = 0;
    mapExtent = [9999, 9999, -9999, -9999];
    validExtent = [];
    stepProgressRate = 0.0;

    /**
     * @param {object} options
     * @param {string} options.id              - 图层 ID
     * @param {string} options.stationUrl      - 站点二进制 URL（Float32: lng0,lat0,lng1,lat1,...）
     * @param {string[]} options.uvUrls        - UV 速度帧二进制 URL 列表
     * @param {string} [options.maskPolygonUrl]- 遮罩多边形 GeoJSON URL（可选）
     * @param {number} [options.gridNumPerRow=50]
     * @param {number} [options.gridNumPerCol=30]
     * @param {number} [options.velocityFactor=300]
     * @param {number} [options.arrowAngle=30]
     * @param {number} [options.arrowLength=7]
     * @param {number} [options.fillWidth=0.5]
     * @param {number} [options.aaWidth=2.0]
     * @param {number[]} [options.arrowColor=[255,255,255]] - RGB 0-255
     * @param {number} [options.framePerStep=120]
     * @param {boolean} [options.steady=false]
     */
    constructor(options) {
        const {
            id, stationUrl, uvUrls, maskPolygonUrl = null,
            gridNumPerRow, gridNumPerCol, velocityFactor,
            arrowAngle, arrowLength, fillWidth, aaWidth,
            arrowColor, framePerStep, steady,
        } = options;

        this.id = id;
        this.stationUrl = stationUrl;
        this.uvUrls = uvUrls;
        this.maskPolygonUrl = maskPolygonUrl;
        console.log('maskPolygon', maskPolygonUrl)
        if (gridNumPerRow !== undefined) this.gridNumPerRow = gridNumPerRow;
        if (gridNumPerCol !== undefined) this.gridNumPerCol = gridNumPerCol;
        if (velocityFactor !== undefined) this.velocityFactor = velocityFactor;
        if (arrowAngle !== undefined) this.arrowAngle = arrowAngle;
        if (arrowLength !== undefined) this.arrowLength = arrowLength;
        if (fillWidth !== undefined) this.fillWidth = fillWidth;
        if (aaWidth !== undefined) this.aaWidth = aaWidth;
        if (arrowColor !== undefined) this.arrowColor = arrowColor;
        if (framePerStep !== undefined) this.framePerStep = framePerStep;
        if (steady !== undefined) this.steady = steady;
    }

    // ──────────────────────────────────────────
    // Mapbox 生命周期
    // ──────────────────────────────────────────

    async onAdd(map, gl) {
        // 启用所有可用扩展
        gl.getSupportedExtensions()?.forEach(ext => gl.getExtension(ext));

        this.gl = gl;
        this.map = map;

        await this._initMaskPass(gl);
        await this._initDelaunayPass(gl);
        await this._initShowingPass(gl);
        await this._initPointPass(gl);       // 初始化起/终点缓冲（供后续 Pass 共用）
        await this._initSimulatePass(gl);
        await this._initSegmentPass(gl);
        await this._initArrowPass(gl);

        const restart = () => {
            this.mapExtent = getMapExtent(this.map);
            this.validExtent = this._currentExtent(this.flowExtent, this.mapExtent);
            const data = this._generateGrid(this.validExtent, this.gridNumPerRow, this.gridNumPerCol);
            this.pointNum = data.length / 2;
            gl.bindBuffer(gl.ARRAY_BUFFER, this.startPosBuffer);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
            gl.bindBuffer(gl.ARRAY_BUFFER, this.endPosBuffer);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
            gl.bindBuffer(gl.ARRAY_BUFFER, null);
        };

        ['moveend', 'dragend', 'zoomend', 'rotateend', 'pitchend'].forEach(evt => {
            map.on(evt, restart);
        });

        this._initDatGUI();
        this.ready = true;
    }

    onRemove() {
        // 清理 WebGL 资源（按需扩展）
        const gl = this.gl;
        if (!gl) return;
        [
            this.program_mask, this.programe_delaunay, this.program_showing,
            this.program_point, this.program_simulate,
            this.program_segmentShowing, this.program_arrowShowing,
        ].forEach(p => p && gl.deleteProgram(p));
        if (this.gui) {
            this.gui.destroy()
            this.gui = null
        }
    }

    render(gl, matrix) {
        if (!this.ready) return;


        // ── 更新帧计数 ──
        if (!this.stop) {
            this.globalFrames += 1;
            this.localFrames = (this.localFrames + 1) % this.framePerStep;
            this.progressRatio = this.localFrames / this.framePerStep;
            this.stepProgressRate = Math.round((this.uvResourcePointer + this.progressRatio) * 10) / 10;
        }
        this.mapExtent = getMapExtent(this.map);

        if (!this.steady && this.localFrames === 0) {
            this._nextStep(gl);
        }

        // ── Pass 0：Mask ──
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.maskFbo);
        gl.useProgram(this.program_mask);
        gl.bindVertexArray(this.vao_mask);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.maskPosBuffer);
        gl.uniformMatrix4fv(this.Locations_mask.u_matrix, false, matrix);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.maskIndexBuffer);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawElements(gl.TRIANGLES, this.maskIndexLength, gl.UNSIGNED_SHORT, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);

        // ── Pass 1：Delaunay UV ──
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo_delaunay);
        gl.useProgram(this.programe_delaunay);
        gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
        gl.bindVertexArray(this.vao_delaunay);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.stationBuffer);
        gl.uniformMatrix4fv(this.Locations_delaunay.u_matrix, false, matrix);
        gl.uniform4f(this.Locations_delaunay.u_flowExtent, ...this.flowExtent);
        gl.uniform1f(this.Locations_delaunay.progressRatio, this.progressRatio);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.maskTexture);
        gl.uniform1i(this.Locations_delaunay.maskTexture, 0);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.stationIndexBuffer);
        gl.drawElements(gl.TRIANGLES, this.indexLength_delaunay, gl.UNSIGNED_INT, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);

        // ── Pass 2：Showing（背景伪彩色） ──
        gl.useProgram(this.program_showing);
        gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
        gl.bindVertexArray(this.vao_showing);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.positionBuffer_showing);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.uvTexture);
        gl.uniform1i(this.Locations_showing.uv_texture, 0);
        gl.uniform1f(this.Locations_showing.maxV, this.flowMaxVelocity);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, this.maskTexture);
        gl.uniform1i(this.Locations_showing.mask, 1);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

        // ── Pass 3：Simulate（Transform Feedback） ──
        gl.enable(gl.RASTERIZER_DISCARD);
        gl.useProgram(this.program_simulate);
        gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, this.xfo_simulate_1);
        gl.bindVertexArray(this.vao_simulate_1);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.startPosBuffer);
        gl.uniform4f(this.Locations_simulate.mapExtent, ...this.mapExtent);
        gl.uniform4f(this.Locations_simulate.flowExtent, ...this.flowExtent);
        gl.uniformMatrix4fv(this.Locations_simulate.u_matrix, false, matrix);
        gl.uniform1f(this.Locations_simulate.speedFactor, this.velocityFactor / this.map.transform.pixelsPerMeter);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.uvTexture);
        gl.uniform1i(this.Locations_simulate.uvTexture, 0);
        gl.beginTransformFeedback(gl.POINTS);
        gl.drawArrays(gl.POINTS, 0, this.pointNum);
        gl.endTransformFeedback();
        gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
        gl.disable(gl.RASTERIZER_DISCARD);

        // ── Pass 4：Segment（线段主体） ──
        gl.useProgram(this.program_segmentShowing);
        gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
        gl.bindVertexArray(this.vao_segmentShowing1);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.startPosBuffer);
        gl.uniformMatrix4fv(this.Locations_segmentShowing.u_matrix, false, matrix);
        gl.uniform2f(this.Locations_segmentShowing.u_screenSize, gl.canvas.width, gl.canvas.height);
        gl.uniform1f(this.Locations_segmentShowing.aaWidth, this.aaWidth);
        gl.uniform1f(this.Locations_segmentShowing.fillWidth, this.fillWidth);
        gl.uniform3f(this.Locations_segmentShowing.u_arrowColor, ...this.arrowColor);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.pointNum);

        // ── Pass 5：Arrow（箭头翼） ──
        gl.useProgram(this.program_arrowShowing);
        gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
        gl.bindVertexArray(this.vao_arrowShowing);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.startPosBuffer);
        gl.uniformMatrix4fv(this.Locations_arrowShowing.u_matrix, false, matrix);
        gl.uniform1f(this.Locations_arrowShowing.u_arrowAngle, this.arrowAngle);
        gl.uniform1f(this.Locations_arrowShowing.u_arrowLength, this.arrowLength);
        gl.uniform2f(this.Locations_arrowShowing.u_canvasSize, gl.canvas.width, gl.canvas.height);
        gl.uniform3f(this.Locations_arrowShowing.u_arrowColor, ...this.arrowColor);
        gl.uniform1f(this.Locations_arrowShowing.u_scaleFactor, this.map.transform.pixelsPerMeter);
        gl.drawArraysInstanced(gl.LINES, 0, 4, this.pointNum);

        this.map.triggerRepaint();
    }

    // ──────────────────────────────────────────
    // 参数动态更新 API
    // ──────────────────────────────────────────

    /** 设置箭头颜色，rgb 各分量 0-255 */
    setArrowColor(r, g, b) { this.arrowColor = [r, g, b]; }

    /** 设置速度放大系数 */
    setVelocityFactor(v) { this.velocityFactor = v; }

    /** 设置网格密度并立即重新生成 */
    setGrid(row, col) {
        this.gridNumPerRow = row;
        this.gridNumPerCol = col;
        this._restartGrid();
    }

    /** 暂停/恢复动画 */
    setStop(v) { this.stop = v; }

    /** 切换稳态模式 */
    setSteady(v) { this.steady = v; }

    // ──────────────────────────────────────────
    // 私有：Pass 初始化
    // ──────────────────────────────────────────

    async _initMaskPass(gl) {
        let vertexData, indexData;

        if (this.maskPolygonUrl) {
            ({ vertexData, indexData } = await this._parsePolygon(this.maskPolygonUrl));
            console.log('hello', vertexData, indexData);
        } else {
            // 默认全屏四边形遮罩（即不裁剪）
            vertexData = [0, 0.0016379147860542769, 0, 0.9983620852139461, 1, 0.9983620852139461, 1, 0.0016379147860542769, 0, 0.0016379147860542769]
            indexData = [3, 0, 1, 1, 2, 3]
        }

        const vs = createShader(gl, gl.VERTEX_SHADER, GLSL.polygon_vert);
        const fs = createShader(gl, gl.FRAGMENT_SHADER, GLSL.polygon_frag);
        this.program_mask = createProgram(gl, vs, fs);

        this.maskTexture = createCanvasSizeTexture(gl);
        this.maskFbo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.maskFbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.maskTexture, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);

        this.Locations_mask.a_postion = gl.getAttribLocation(this.program_mask, 'a_position');
        this.Locations_mask.u_matrix = gl.getUniformLocation(this.program_mask, 'u_matrix');

        this.maskPosBuffer = createVBO(gl, vertexData);
        this.maskIndexBuffer = createIBO(gl, indexData);
        this.maskIndexLength = indexData.length;

        this.vao_mask = gl.createVertexArray();
        gl.bindVertexArray(this.vao_mask);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.maskPosBuffer);
        gl.enableVertexAttribArray(this.Locations_mask.a_postion);
        gl.vertexAttribPointer(this.Locations_mask.a_postion, 2, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.maskIndexBuffer);
        gl.bindVertexArray(null);
    }

    async _initDelaunayPass(gl) {
        const { vertexData_station, indexData_station } = await this._getStationData(this.stationUrl);
        this.vertexData_station = vertexData_station;
        this.indexData_station = indexData_station;

        this.velocityData_Array.push(await this._getVelocityData(this.uvUrls[0]));
        this.velocityData_Array.push(await this._getVelocityData(this.uvUrls[1]));
        this.velocityData_Array.push(await this._getVelocityData(this.uvUrls[2]));
        this.uvResourcePointer = 1;

        const fromIndex = (this.uvResourcePointer + 2) % 3;
        const toIndex = this.uvResourcePointer;
        this.velocityData_from = this.velocityData_Array[fromIndex];
        this.velocityData_to = this.velocityData_Array[toIndex];

        const vs = createShader(gl, gl.VERTEX_SHADER, GLSL.delaunay_vert);
        const fs = createShader(gl, gl.FRAGMENT_SHADER, GLSL.delaunay_frag);
        this.programe_delaunay = createProgram(gl, vs, fs);

        const L = this.Locations_delaunay;
        L.a_postion = gl.getAttribLocation(this.programe_delaunay, 'a_position');
        L.a_velocity_from = gl.getAttribLocation(this.programe_delaunay, 'a_velocity_from');
        L.a_velocity_to = gl.getAttribLocation(this.programe_delaunay, 'a_velocity_to');
        L.progressRatio = gl.getUniformLocation(this.programe_delaunay, 'progressRatio');
        L.u_flowExtent = gl.getUniformLocation(this.programe_delaunay, 'u_flowExtent');
        L.u_matrix = gl.getUniformLocation(this.programe_delaunay, 'u_matrix');
        L.maskTexture = gl.getUniformLocation(this.programe_delaunay, 'u_mask');

        this.vao_delaunay = gl.createVertexArray();
        gl.bindVertexArray(this.vao_delaunay);
        this.indexLength_delaunay = indexData_station.length;

        this.stationBuffer = createVBO(gl, Array.from(new Float32Array(vertexData_station)));
        gl.bindBuffer(gl.ARRAY_BUFFER, this.stationBuffer);
        gl.enableVertexAttribArray(L.a_postion);
        gl.vertexAttribPointer(L.a_postion, 2, gl.FLOAT, false, 0, 0);

        this.velocityBuffer_from = createVBO(gl, Array.from(this.velocityData_from));
        gl.bindBuffer(gl.ARRAY_BUFFER, this.velocityBuffer_from);
        gl.enableVertexAttribArray(L.a_velocity_from);
        gl.vertexAttribPointer(L.a_velocity_from, 2, gl.FLOAT, false, 0, 0);

        this.velocityBuffer_to = createVBO(gl, Array.from(this.velocityData_to));
        gl.bindBuffer(gl.ARRAY_BUFFER, this.velocityBuffer_to);
        gl.enableVertexAttribArray(L.a_velocity_to);
        gl.vertexAttribPointer(L.a_velocity_to, 2, gl.FLOAT, false, 0, 0);

        this.stationIndexBuffer = createIBO32(gl, indexData_station);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.stationIndexBuffer);
        gl.bindVertexArray(null);

        this.uvTexture = createCanvasSizeTexture(gl);
        this.fbo_delaunay = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo_delaunay);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.uvTexture, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    async _initShowingPass(gl) {
        const vs = createShader(gl, gl.VERTEX_SHADER, GLSL.showing_vert);
        const fs = createShader(gl, gl.FRAGMENT_SHADER, GLSL.showing_frag);
        this.program_showing = createProgram(gl, vs, fs);

        const L = this.Locations_showing;
        L.a_pos = gl.getAttribLocation(this.program_showing, 'a_pos');
        L.a_texCoord = gl.getAttribLocation(this.program_showing, 'a_texCoord');
        L.uv_texture = gl.getUniformLocation(this.program_showing, 'showingTexture');
        L.mask = gl.getUniformLocation(this.program_showing, 'mask');
        L.maxV = gl.getUniformLocation(this.program_showing, 'maxV');

        this.vao_showing = gl.createVertexArray();
        gl.bindVertexArray(this.vao_showing);

        this.positionBuffer_showing = createVBO(gl, [-1, -1, 1, -1, -1, 1, 1, 1]);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.positionBuffer_showing);
        gl.enableVertexAttribArray(L.a_pos);
        gl.vertexAttribPointer(L.a_pos, 2, gl.FLOAT, false, 0, 0);

        this.texCoordBuffer_showing = createVBO(gl, [0, 1, 1, 1, 0, 0, 1, 0]);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.texCoordBuffer_showing);
        gl.enableVertexAttribArray(L.a_texCoord);
        gl.vertexAttribPointer(L.a_texCoord, 2, gl.FLOAT, false, 0, 0);

        gl.bindVertexArray(null);
    }

    async _initPointPass(gl) {
        const vs = createShader(gl, gl.VERTEX_SHADER, GLSL.point_vert);
        const fs = createShader(gl, gl.FRAGMENT_SHADER, GLSL.point_frag);
        this.program_point = createProgram(gl, vs, fs);

        const L = this.Locations_point;
        L.a_pos = gl.getAttribLocation(this.program_point, 'a_pos');
        L.u_matrix = gl.getUniformLocation(this.program_point, 'u_matrix');
        L.uvTexture = gl.getUniformLocation(this.program_point, 'uvTexture');

        this.mapExtent = getMapExtent(this.map);
        const currentExtent = this._currentExtent(this.flowExtent, this.mapExtent);
        this.validExtent = currentExtent;
        const gridData = this._generateGrid(currentExtent, this.gridNumPerRow, this.gridNumPerCol);
        this.pointNum = gridData.length / 2;

        this.vao_startPoint = gl.createVertexArray();
        gl.bindVertexArray(this.vao_startPoint);
        this.startPosBuffer = createVBO(gl, gridData, gl.DYNAMIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.startPosBuffer);
        gl.enableVertexAttribArray(L.a_pos);
        gl.vertexAttribPointer(L.a_pos, 2, gl.FLOAT, false, 0, 0);
        gl.bindVertexArray(null);

        this.vao_endPoint = gl.createVertexArray();
        gl.bindVertexArray(this.vao_endPoint);
        this.endPosBuffer = createVBO(gl, gridData, gl.DYNAMIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.endPosBuffer);
        gl.enableVertexAttribArray(L.a_pos);
        gl.vertexAttribPointer(L.a_pos, 2, gl.FLOAT, false, 0, 0);
        gl.bindVertexArray(null);
    }

    async _initSimulatePass(gl) {
        const vs = createShader(gl, gl.VERTEX_SHADER, GLSL.simulate_vert);
        const fs = createShader(gl, gl.FRAGMENT_SHADER, GLSL.simulate_frag);
        this.program_simulate = createProgramWithTransformFeedback(gl, vs, fs, ['out_endPos']);

        const L = this.Locations_simulate;
        L.a_startPos = gl.getAttribLocation(this.program_simulate, 'a_startPos');
        L.mapExtent = gl.getUniformLocation(this.program_simulate, 'mapExtent');
        L.flowExtent = gl.getUniformLocation(this.program_simulate, 'flowExtent');
        L.u_matrix = gl.getUniformLocation(this.program_simulate, 'u_matrix');
        L.speedFactor = gl.getUniformLocation(this.program_simulate, 'speedFactor');
        L.uvTexture = gl.getUniformLocation(this.program_simulate, 'uvTexture');

        this.vao_simulate_1 = gl.createVertexArray();
        gl.bindVertexArray(this.vao_simulate_1);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.startPosBuffer);
        gl.enableVertexAttribArray(L.a_startPos);
        gl.vertexAttribPointer(L.a_startPos, 2, gl.FLOAT, false, 0, 0);
        gl.bindVertexArray(null);

        this.xfo_simulate_1 = gl.createTransformFeedback();
        gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, this.xfo_simulate_1);
        gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, this.endPosBuffer);
        gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
    }

    async _initSegmentPass(gl) {
        const vs = createShader(gl, gl.VERTEX_SHADER, GLSL.segment_vert);
        const fs = createShader(gl, gl.FRAGMENT_SHADER, GLSL.segment_frag);
        this.program_segmentShowing = createProgram(gl, vs, fs);

        const L = this.Locations_segmentShowing;
        L.a_startPos = gl.getAttribLocation(this.program_segmentShowing, 'a_startPos');
        L.a_endPos = gl.getAttribLocation(this.program_segmentShowing, 'a_endPos');
        L.u_matrix = gl.getUniformLocation(this.program_segmentShowing, 'u_matrix');
        L.u_screenSize = gl.getUniformLocation(this.program_segmentShowing, 'u_screenSize');
        L.aaWidth = gl.getUniformLocation(this.program_segmentShowing, 'aaWidth');
        L.fillWidth = gl.getUniformLocation(this.program_segmentShowing, 'fillWidth');
        L.u_arrowColor = gl.getUniformLocation(this.program_segmentShowing, 'u_arrowColor');

        this.vao_segmentShowing1 = gl.createVertexArray();
        gl.bindVertexArray(this.vao_segmentShowing1);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.startPosBuffer);
        gl.enableVertexAttribArray(L.a_startPos);
        gl.vertexAttribPointer(L.a_startPos, 2, gl.FLOAT, false, 0, 0);
        gl.vertexAttribDivisor(L.a_startPos, 1);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.endPosBuffer);
        gl.enableVertexAttribArray(L.a_endPos);
        gl.vertexAttribPointer(L.a_endPos, 2, gl.FLOAT, false, 0, 0);
        gl.vertexAttribDivisor(L.a_endPos, 1);

        gl.bindVertexArray(null);
    }

    async _initArrowPass(gl) {
        const vs = createShader(gl, gl.VERTEX_SHADER, GLSL.arrow_vert);
        const fs = createShader(gl, gl.FRAGMENT_SHADER, GLSL.arrow_frag);
        this.program_arrowShowing = createProgram(gl, vs, fs);

        const L = this.Locations_arrowShowing;
        L.startPos = gl.getAttribLocation(this.program_arrowShowing, 'startPos');
        L.endPos = gl.getAttribLocation(this.program_arrowShowing, 'endPos');
        L.u_matrix = gl.getUniformLocation(this.program_arrowShowing, 'u_matrix');
        L.u_arrowAngle = gl.getUniformLocation(this.program_arrowShowing, 'u_arrowAngle');
        L.u_arrowLength = gl.getUniformLocation(this.program_arrowShowing, 'u_arrowLength');
        L.u_canvasSize = gl.getUniformLocation(this.program_arrowShowing, 'u_canvasSize');
        L.u_arrowColor = gl.getUniformLocation(this.program_arrowShowing, 'u_arrowColor');
        L.u_scaleFactor = gl.getUniformLocation(this.program_arrowShowing, 'u_scaleFactor');

        this.vao_arrowShowing = gl.createVertexArray();
        gl.bindVertexArray(this.vao_arrowShowing);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.startPosBuffer);
        gl.enableVertexAttribArray(L.startPos);
        gl.vertexAttribPointer(L.startPos, 2, gl.FLOAT, false, 0, 0);
        gl.vertexAttribDivisor(L.startPos, 1);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.endPosBuffer);
        gl.enableVertexAttribArray(L.endPos);
        gl.vertexAttribPointer(L.endPos, 2, gl.FLOAT, false, 0, 0);
        gl.vertexAttribDivisor(L.endPos, 1);

        gl.bindVertexArray(null);
    }

    // ──────────────────────────────────────────
    // 私有：数据与工具方法
    // ──────────────────────────────────────────
    async _getStationData(url) {

        const res = await fetch(url);
        const buf = await res.arrayBuffer();
        const raw = new Float32Array(buf);

        const meshes = new Delaunay(raw);
        const vertexData = meshes.points;
        const indexData = meshes.triangles;
        for (let i = 0; i < vertexData.length; i += 2) {
            const lng = vertexData[i], lat = vertexData[i + 1];
            if (lng < this.flowExtent[0]) this.flowExtent[0] = lng;
            if (lat < this.flowExtent[1]) this.flowExtent[1] = lat;
            if (lng > this.flowExtent[2]) this.flowExtent[2] = lng;
            if (lat > this.flowExtent[3]) this.flowExtent[3] = lat;
        }

        return { vertexData_station: vertexData, indexData_station: indexData };
    }

    async _getVelocityData(url) {
        const res = await fetch(url);
        const buf = await res.arrayBuffer();
        const data = new Float32Array(buf);
        for (let i = 0; i < data.length; i += 2) {
            const spd = Math.sqrt(data[i] ** 2 + data[i + 1] ** 2);
            if (spd > this.flowMaxVelocity) this.flowMaxVelocity = spd;
        }
        return data;
    }

    async _parsePolygon(url) {
        const res = await fetch(url);
        const geojson = await res.json();
        const coord = geojson.features[0].geometry.coordinates[0];
        const data = flatten(coord);
        const tris = earcut(data.vertices, data.holes, data.dimensions);
        const verts = data.vertices;
        const vertexData = [];
        for (let i = 0; i < verts.length; i += 2) {
            const [x, y] = this._lnglat2Mercator(verts[i], verts[i + 1]);
            vertexData.push(x, y);
        }
        return { vertexData, indexData: tris };
    }

    _nextStep(gl) {
        const total = this.uvUrls.length;
        this.uvResourcePointer = (this.uvResourcePointer + 1) % total;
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

        this._getVelocityData(this.uvUrls[this.uvResourcePointer]).then(data => {
            this.velocityData_Array[updateIndex] = data;
        });
    }

    _restartGrid() {
        const gl = this.gl;
        if (!gl) return;
        const data = this._generateGrid(this.validExtent, this.gridNumPerRow, this.gridNumPerCol);
        this.pointNum = data.length / 2;
        gl.bindBuffer(gl.ARRAY_BUFFER, this.startPosBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.endPosBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
    }

    _generateGrid(extent, rows, cols) {
        const dLng = (extent[2] - extent[0]) / rows;
        const dLat = (extent[3] - extent[1]) / cols;
        const arr = [];
        for (let i = 0; i < rows; i++) {
            for (let j = 0; j < cols; j++) {
                arr.push(
                    extent[0] + (i + 0.5) * dLng,
                    extent[1] + (j + 0.5) * dLat,
                );
            }
        }
        return arr;
    }

    _currentExtent(flowExtent, mapExtent) {
        const lonMin = Math.max(flowExtent[0], mapExtent[0]);
        const latMin = Math.max(flowExtent[1], mapExtent[1]);
        const lonMax = Math.min(flowExtent[2], mapExtent[2]);
        const latMax = Math.min(flowExtent[3], mapExtent[3]);
        if (lonMin > lonMax || latMin > latMax) return [...flowExtent];

        return [lonMin, latMin, lonMax, latMax];
    }

    _lnglat2Mercator(lng, lat) {
        const PI = Math.PI;
        const x = (180 + lng) / 360;
        const y = (180 - (180 / PI) * Math.log(Math.tan(PI / 4 + (lat * PI) / 360))) / 360;
        return [x, y];
    }

    _initDatGUI() {

        // 避免重复创建
        if (this.gui) {
            this.gui.destroy();
        }

        const gui = new dat.GUI();

        this.gui = gui;

        // =========================================
        // Flow
        // =========================================

        const flowFolder = gui.addFolder('Flow');

        flowFolder.add(this, 'velocityFactor', 0.0, 50.0, 0.5)
            .name('Velocity Factor');

        flowFolder.add(this, 'framePerStep', 1, 300, 1)
            .name('Frame Per Step');

        flowFolder.add(this, 'steady')
            .name('Steady');

        flowFolder.add(this, 'stop')
            .name('Stop');

        flowFolder.open();

        // =========================================
        // Arrow
        // =========================================

        const arrowFolder = gui.addFolder('Arrow');

        arrowFolder.add(this, 'arrowAngle', 0.0, 90.0, 1.0)
            .name('Arrow Angle');

        arrowFolder.add(this, 'arrowLength', 1.0, 200.0, 0.5)
            .name('Arrow Length');

        arrowFolder.add(this, 'fillWidth', 0.1, 10.0, 0.1)
            .name('Fill Width');

        arrowFolder.add(this, 'aaWidth', 0.0, 10.0, 0.1)
            .name('AA Width');

        // RGB
        const colorObj = {
            color: [
                this.arrowColor[0],
                this.arrowColor[1],
                this.arrowColor[2]
            ]
        };

        arrowFolder.addColor(colorObj, 'color')
            .name('Arrow Color')
            .onChange(v => {
                this.arrowColor = v;
            });

        arrowFolder.open();

        // =========================================
        // Grid
        // =========================================

        const gridFolder = gui.addFolder('Grid');

        gridFolder.add(this, 'gridNumPerRow', 1, 100, 1)
            .name('Grid Rows')
            .onFinishChange(() => {
                this._restartGrid();
            });

        gridFolder.add(this, 'gridNumPerCol', 1, 100, 1)
            .name('Grid Cols')
            .onFinishChange(() => {
                this._restartGrid();
            });

        gridFolder.open();

        // =========================================
        // Debug
        // =========================================

        const debugFolder = gui.addFolder('Debug');

        debugFolder.add(this, 'globalFrames')
            .name('Global Frames')
            .listen();

        debugFolder.add(this, 'localFrames')
            .name('Local Frames')
            .listen();

        debugFolder.add(this, 'progressRatio')
            .name('Progress')
            .listen();

        debugFolder.add(this, 'stepProgressRate')
            .name('Step')
            .listen();

        debugFolder.add(this, 'flowMaxVelocity')
            .name('Max Velocity')
            .listen();

        debugFolder.open();

        // =========================================
        // Utils
        // =========================================

        const utils = {

            restartGrid: () => {
                this._restartGrid();
            },

            resetAnimation: () => {

                this.globalFrames = 0;
                this.localFrames = 0;
                this.progressRatio = 0;
            },

            printExtent: () => {

                console.log('flowExtent', this.flowExtent);
                console.log('mapExtent', this.mapExtent);
                console.log('validExtent', this.validExtent);
            }
        };

        gui.add(utils, 'restartGrid').name('Restart Grid');

        gui.add(utils, 'resetAnimation').name('Reset Animation');

        gui.add(utils, 'printExtent').name('Print Extent');
    }
}