// import * as dat from 'dat.gui'
// import earcut from 'earcut'
import { type CustomLayerInterface } from 'mapbox-gl'
import { mat4 } from "gl-matrix"
import * as dat from 'dat.gui'
import earcut from 'earcut'
import { flatten } from 'earcut'

// ==============
// 集成示例
// const terrainLayer = new TerrainLayer({
//     maskURL: '/mask/BH_BBOX.geojson',
//     terrainTileURL: '/TTB/test/{z}/{x}/{y}.png',
//     exaggeration: 30,
//     withContour: true,
//     withLighting: true,
//     elevationRange: [-15.5, 4.4],
//     shallowColor: [182, 153, 124],
//     deepColor: [22, 26, 33],
// })
// map.addLayer(terrainLayer)
// ==============



// ============================================
// Shader Code
// ============================================

const MESH_SHADER = `
#ifdef VERTEX_SHADER
precision highp int;
precision highp float;
precision highp usampler2D;

layout(location = 0) in vec2 a_position;

uniform mat4 u_matrix;
uniform float ep;
uniform float use_skirt;
uniform sampler2D float_dem_texture;
uniform vec2 u_dem_tl;
uniform float u_dem_size;
uniform float u_dem_scale;
uniform float u_skirt_height;
uniform float u_exaggeration;
uniform float u_offset_x;
uniform float u_offset_y;

const float MAPBOX_TILE_EXTENT = 8192.0;
const float SKIRT_OFFSET = 24575.0;
const float SKIRT_HEIGHT = 1000.0;

out float v_height;
out float is_skirt;
out vec3 v_meshNormal;

vec4 tileUvToDemSample(vec2 uv, float dem_size, float dem_scale, vec2 dem_tl) {
    vec2 pos = dem_size * (uv * dem_scale + dem_tl) + 1.0;
    vec2 f = fract(pos);
    return vec4((pos - f + 0.5) / (dem_size + 2.0), f);
}

float epsilon(float x) {
    return 0.000001 * x;
}

float singleElevation(vec2 apos) {
    vec2 uv = (u_dem_size * (apos / 8192.0 * u_dem_scale + u_dem_tl) + vec2(u_offset_x, u_offset_y)) / (u_dem_size + 2.0);
    return texture(float_dem_texture, uv).r + ep * 1e-6;
}

vec3 decomposeToPosAndSkirt(vec2 posWithComposedSkirt) {
    float skirt = float(posWithComposedSkirt.x >= SKIRT_OFFSET);
    vec2 pos = posWithComposedSkirt - vec2(skirt * SKIRT_OFFSET, 0.0);
    return vec3(pos, skirt);
}

vec3 calcMeshNormal(vec2 apos) {
    float factor = 1.0;
    float b = singleElevation(apos + vec2(0.0, 1.0 * factor)) * u_exaggeration;
    float d = singleElevation(apos + vec2(-1.0 * factor, 0.0)) * u_exaggeration;
    float f = singleElevation(apos + vec2(1.0 * factor, 0.0)) * u_exaggeration;
    float h = singleElevation(apos + vec2(0.0, -1.0 * factor)) * u_exaggeration;

    float tr = f;
    float bl = b;
    float eS = h;
    float eW = d;

    vec3 dx = normalize(vec3(1.0, 0.0, (tr - eW)));
    vec3 dy = normalize(vec3(0.0, 1.0, (bl - eS)));
    vec3 normal = normalize(cross(dx, dy));
    return normal;
}

void main() {
    vec3 pos_skirt = decomposeToPosAndSkirt(a_position);
    vec2 pos = pos_skirt.xy;
    float skirt = pos_skirt.z;

    float height = singleElevation(pos);
    float z = height * u_exaggeration - skirt * u_skirt_height * use_skirt;

    gl_Position = u_matrix * vec4(pos.xy, z, 1.0);

    vec3 meshNormal = calcMeshNormal(pos);

    v_height = height;
    is_skirt = skirt;
    v_meshNormal = meshNormal;
}
#endif

#ifdef FRAGMENT_SHADER
precision highp int;
precision highp float;
precision highp usampler2D;

in float v_height;
in vec3 v_meshNormal;

out vec4 outColor;


void main() {
    outColor = vec4(v_height, v_meshNormal);
}
#endif
`

const MASK_SHADER = `
#ifdef VERTEX_SHADER

#define PI 3.141592653589793
#define RAD_TO_DEG 180.0/PI
#define DEG_TO_RAD PI/180.0

layout(location = 0) in vec4 aPosition;

out vec2 SSpos;

float mercatorXfromLng(float lng) {
    return (180.0 + lng) / 360.0;
}
float mercatorYfromLat(float lat) {
    return (180.0 - (RAD_TO_DEG * log(tan(PI / 4.0 + lat / 2.0 * DEG_TO_RAD)))) / 360.0;
}
vec2 mercatorFromLngLat(vec2 lngLat) {
    return vec2(mercatorXfromLng(lngLat.x), mercatorYfromLat(lngLat.y));
}

uniform mat4 u_matrix;

void main() {
    vec4 CSpos = u_matrix * vec4(mercatorFromLngLat(aPosition.xy), 0.0, 1.0);
    gl_Position = CSpos;
    SSpos = CSpos.xy / CSpos.w * 0.5 + 0.5;
}

#endif
#ifdef FRAGMENT_SHADER
precision lowp float;

uniform sampler2D depth_texture;
in vec2 SSpos;

out float FragColor;
void main() {
    FragColor = 1.0;
}
#endif
`

const CONTOUR_SHADER = `
#ifdef VERTEX_SHADER

precision highp float;

const float SKIRT_HEIGHT_FLAG = 24575.0;

out vec2 texcoords;

vec4[] vertices = vec4[4](vec4(-1.0, -1.0, 0.0, 0.0), vec4(1.0, -1.0, 1.0, 0.0), vec4(-1.0, 1.0, 0.0, 1.0), vec4(1.0, 1.0, 1.0, 1.0));

void main() {
    vec4 attributes = vertices[gl_VertexID];
    gl_Position = vec4(attributes.xy, 0.0, 1.0);
    texcoords = attributes.zw;
}

#endif

#ifdef FRAGMENT_SHADER

precision highp int;
precision highp float;
precision highp usampler2D;

const float SKIRT_HEIGHT_FLAG = 24575.0;

in vec2 texcoords;

uniform sampler2D meshTexture;
uniform sampler2D paletteTexture;
uniform sampler2D maskTexture;

uniform vec2 e;
uniform float interval;
uniform float withContour;
uniform float withLighting;
uniform vec3 LightPos;
uniform float diffPower;
uniform vec3 shallowColor;
uniform vec3 deepColor;
uniform float u_threshold;
uniform float u_contour_factor;
uniform float useMask;

out vec4 fragColor;

const vec3 LightColor = vec3(1.0, 1.0, 1.0);
const vec3 specularColor = vec3(1.0, 1.0, 1.0);

vec2 decomposeHeight(float heightValue) {
    float skirt = float(heightValue >= SKIRT_HEIGHT_FLAG);
    float realHeight = heightValue - skirt * SKIRT_HEIGHT_FLAG;
    return vec2(realHeight, skirt);
}

vec4 loadTerrainInfo(vec2 uv, vec2 offset) {
    vec2 dim = vec2(textureSize(meshTexture, 0)) - 1.0;
    vec4 texel = texelFetch(meshTexture, ivec2(uv * dim + offset), 0);
    vec2 height_skirt = decomposeHeight(texel.r);
    return texel;
}

vec3 colorMapping(float elevation) {
    float normalizedElevation = (elevation - e.x) / (e.y - e.x);
    return mix(deepColor, shallowColor, normalizedElevation) / 255.0;
}

float epsilon(float x) {
    return 0.00001 * x;
}

int withinInterval(float elevation) {
    return int(floor(elevation / interval));
}

float validFragment(vec2 uv) {
    return texture(maskTexture, uv).r;
}

float sigmoid(float x) {
    return 1.0 / (1.0 + exp(-x));
}

void main() {
    if(useMask == 1.0 && validFragment(texcoords) == 0.0) {
        return;
    }

    float factor = u_contour_factor;
    vec4 M = loadTerrainInfo(texcoords, vec2(0.0, 0.0));
    vec4 N = loadTerrainInfo(texcoords, vec2(0.0, factor));
    vec4 E = loadTerrainInfo(texcoords, vec2(factor, 0.0));
    vec4 S = loadTerrainInfo(texcoords, vec2(0.0, -factor));
    vec4 W = loadTerrainInfo(texcoords, vec2(-factor, 0.0));

    int intervalM = withinInterval(M.r);
    int intervalN = withinInterval(N.r);
    int intervalE = withinInterval(E.r);
    int intervalS = withinInterval(S.r);
    int intervalW = withinInterval(W.r);

    float diff = 1.0;
    if(withLighting == 1.0) {
        vec3 lightDir = normalize(LightPos - vec3(0.0));
        vec3 norm = M.gba;
        diff = clamp(dot(norm, lightDir), 0.0, 1.0);
    }

    vec3 outColor = colorMapping(M.r) * diff;
    vec3 intervalColor = outColor;
    
    if(withContour == 1.0)
        if(intervalN > intervalM || intervalE > intervalM || intervalS > intervalM || intervalW > intervalM) {
            outColor = intervalColor * 0.8;
            if(intervalM == 0) {
                outColor = vec3(0.93);
            } else if(abs(float(intervalM) + 6.0) < 1e-5) {
                outColor = vec3(1.0, 0.23, 0.23);
            } else if(abs(float(intervalM) + 10.0) < 1e-5) {
                outColor = vec3(0.09, 0.62, 0.98);
            }
        }

    float alpha = 1.0;
    float originalElevation = M.r;

    // float normalizedElevation = (M.r - e.x) / (e.y - e.x);
    // alpha = alpha * (1.0 - normalizedElevation);

    if(originalElevation > u_threshold || originalElevation > 9998.0) {
        alpha = 0.0;
    }
    fragColor = vec4(outColor, alpha);
}

#endif
`

const DEPTH_RESTORE_SHADER = `
#ifdef VERTEX_SHADER
precision highp float;

out vec2 texcoords;

vec4[] vertices = vec4[4](vec4(-1.0, -1.0, 0.0, 0.0), vec4(1.0, -1.0, 1.0, 0.0), vec4(-1.0, 1.0, 0.0, 1.0), vec4(1.0, 1.0, 1.0, 1.0));

void main() {
    vec4 attributes = vertices[gl_VertexID];
    gl_Position = vec4(attributes.xy, 0.0, 1.0);
    texcoords = attributes.zw;
}

#endif

#ifdef FRAGMENT_SHADER

precision highp int;
precision highp float;
precision highp usampler2D;

in vec2 texcoords;
uniform sampler2D depthTexture;

void main() {
    float depth = texture(depthTexture, texcoords).r;
    gl_FragDepth = depth;
}   

#endif
`

const SHOW_SHADER = `
#ifdef VERTEX_SHADER

precision highp float;

out vec2 texcoords;

vec4[] vertices = vec4[4](vec4(-1.0, -1.0, 0.0, 0.0), vec4(1.0, -1.0, 1.0, 0.0), vec4(-1.0, 1.0, 0.0, 1.0), vec4(1.0, 1.0, 1.0, 1.0));

void main() {
    vec4 attributes = vertices[gl_VertexID];
    gl_Position = vec4(attributes.xy, 0.0, 1.0);
    texcoords = attributes.zw;
}

#endif

#ifdef FRAGMENT_SHADER

precision highp float;

in vec2 texcoords;
uniform sampler2D u_texture;

out vec4 fragColor;

void main() {
    vec4 color = texture(u_texture, texcoords);
    // fragColor = vec4(color.rgb, 0.9);
    fragColor = color;
}

#endif
`

const CUBE_SHADER = `
#ifdef VERTEX_SHADER
precision highp float;

#define PI 3.141592653589793

layout(location = 0) in vec3 a_pos; // local cube coords in [-1, 1]^3

uniform mat4 u_matrix;           // mercatorMatrix
uniform vec2 u_lngLat;           // cube center (lng, lat)
uniform float u_altitude;        // cube center altitude in meters
uniform float u_size;            // half-size: halfMeters * pixelsPerMeter / worldSize

out vec3 v_localPos;

float mercatorXfromLng(float lng) {
    return (180.0 + lng) / 360.0;
}
float mercatorYfromLat(float lat) {
    return (180.0 - (180.0 / PI) * log(tan(PI / 4.0 + lat * PI / 360.0))) / 360.0;
}

void main() {
    float cx = mercatorXfromLng(u_lngLat.x);
    float cy = mercatorYfromLat(u_lngLat.y);
    float cz = u_altitude;
    vec3 world = vec3(cx + a_pos.x * u_size, cy + a_pos.y * u_size, cz + a_pos.z * u_size);
    gl_Position = u_matrix * vec4(world, 1.0);
    v_localPos = a_pos;
}
#endif

#ifdef FRAGMENT_SHADER
precision highp float;

in vec3 v_localPos;
out vec4 fragColor;

void main() {
    // Color each face axis for orientation feedback
    vec3 a = abs(v_localPos);
    vec3 col;
    if (a.x >= a.y && a.x >= a.z) {
        col = v_localPos.x > 0.0 ? vec3(1.0, 0.15, 0.15) : vec3(0.6, 0.05, 0.05); // ±X: red
    } else if (a.y >= a.z) {
        col = v_localPos.y > 0.0 ? vec3(0.15, 1.0, 0.15) : vec3(0.05, 0.6, 0.05); // ±Y: green
    } else {
        col = v_localPos.z > 0.0 ? vec3(0.3, 0.6, 1.0) : vec3(0.1, 0.2, 0.6);    // ±Z: blue
    }
    fragColor = vec4(col, 1.0);
}
#endif
`

// ============================================
// LRU Cache
// ============================================

class LRUCache {
    capacity: number
    cache: Map<string, any> = new Map()
    dispose: ((value: any) => void) | null = null

    constructor(capacity: number, dispose: ((value: any) => void) | null = null) {
        this.capacity = capacity
        this.cache = new Map()
        this.dispose = dispose
    }

    get(key: string): any {
        const value = this.cache.get(key)
        if (!value) return null
        this.cache.delete(key)
        this.cache.set(key, value)
        return value
    }

    put(key: string, value: any, pinnedKeys: Set<string> = new Set()) {
        if (this.cache.has(key)) {
            this.cache.delete(key)
        }
        this.cache.set(key, value)
        this.prune(pinnedKeys)
    }

    prune(pinnedKeys: Set<string> = new Set()) {
        for (const [key, value] of this.cache) {
            if (this.cache.size <= this.capacity) break
            if (pinnedKeys.has(key)) continue
            this.cache.delete(key)
            this.dispose?.(value)
        }
    }
}



// ============================================
// Main TerrainLayer Class
// ============================================

interface TerrainConfig {
    id?: string
    maskURL?: string | null
    terrainTileURL: string
    exaggeration: number
    elevationRange: [number, number]
    withContour: boolean
    withLighting: boolean
    shallowColor: [number, number, number]
    deepColor: [number, number, number]
}

export class TerrainLayer implements CustomLayerInterface {
    id = 'terrainLayer'
    type = 'custom' as const
    renderingMode = '3d' as const
    frame = 0.0

    // Map and GL context
    map: any
    gl: WebGL2RenderingContext | null = null

    // Configuration
    maskURL: string | null = null
    terrainTileURL = ''
    canvasWidth = 0
    canvasHeight = 0
    isReady = false

    // Rendering parameters
    u_offset_x = 1.5
    u_offset_y = 1.5
    exaggeration = 30.0
    withContour = 1.0
    withLighting = 1.0
    elevationRange: [number, number] = [-15.513999999999996, 4.3745000000000003]
    diffPower = 1.1
    use_skirt = 1.0

    shallowColor = [182, 153, 124]
    deepColor = [22, 26, 33]

    u_threshold = -2.0
    interval = 1.0
    u_contour_factor = 1.5
    useMask = 0.0
    ep = -3

    LightPos = [-0.03, 0.1, 0.86]
    u_light_power = 0.1

    // GUI related properties
    _shallowColor = 'rgb(182, 153, 124)'
    _deepColor = 'rgb(22, 26, 33)'
    LightPosX = -0.03
    LightPosY = 0.1
    LightPosZ = 0.86

    // Shader programs
    meshProgram: WebGLProgram | null = null
    maskProgram: WebGLProgram | null = null
    contourProgram: WebGLProgram | null = null
    depthRestoreProgram: WebGLProgram | null = null
    showProgram: WebGLProgram | null = null

    // Textures
    maskTexture: WebGLTexture | null = null
    meshTexture: WebGLTexture | null = null
    meshDepthTexture: WebGLTexture | null = null
    contourCanvasTexture: WebGLTexture | null = null

    // Framebuffers
    maskFbo: WebGLFramebuffer | null = null
    meshFbo: WebGLFramebuffer | null = null
    contourFbo: WebGLFramebuffer | null = null

    // VAOs and buffers
    maskVao: WebGLVertexArrayObject | null = null
    meshVao_128: WebGLVertexArrayObject | null = null
    maskElements = 0
    meshElements_128 = 0

    // Smoothing pass resources
    smoothingTexture: WebGLTexture | null = null
    tempSmoothingTexture: WebGLTexture | null = null
    smoothingProgram: WebGLProgram | null = null
    smoothingFbo: WebGLFramebuffer | null = null
    tempSmoothingFbo: WebGLFramebuffer | null = null
    smoothingKernel: number[] = []
    finalMeshTexture: WebGLTexture | null = null

    // Normal tile cache
    normalTileCache: LRUCache | null = null
    normalTileCacheCapacity = 80
    normalZScale = 2.0
    normalAlgorithmVersion = 1
    tileNormalProgram: WebGLProgram | null = null
    emptyNormalTexture: WebGLTexture | null = null
    emptyDEMTexture: WebGLTexture | null = null

    smoothingPassCount = 0

    // Data
    maskgeojson: any = null
    demStore: LRUCache | null = null

    // GUI
    gui: any = null
    private handleResize: (() => void) | null = null

    // Cube pass (depth test probe)
    cubeProgram: WebGLProgram | null = null
    cubeVao: WebGLVertexArrayObject | null = null
    cubeIndexCount = 36
    cubeLngLat: [number, number] = [120.24815061559127, 34.357910052630956]
    cubeAlt = 0             // meters above sea level
    cubeHalfSize = 500      // half-size in meters

    // ============================================
    // Lifecycle
    // ============================================
    constructor(config: TerrainConfig) {
        this.id = config.id ?? this.id
        this.maskURL = config.maskURL ?? null
        this.useMask = this.maskURL ? 1.0 : 0.0
        this.terrainTileURL = config.terrainTileURL
        this.exaggeration = config.exaggeration
        this.withContour = config.withContour ? 1.0 : 0.0
        this.withLighting = config.withLighting ? 1.0 : 0.0
        this.elevationRange = config.elevationRange
        this.shallowColor = config.shallowColor
        this.deepColor = config.deepColor
    }

    async onAdd(map: any, gl: WebGL2RenderingContext) {
        this.map = map
        this.gl = gl

        enableAllExtensions(gl)
        this.demStore = new LRUCache(100)
        this.initGUI()

        // Load mask GeoJSON
        if (this.maskURL) {
            const response = await fetch(this.maskURL)
            this.maskgeojson = await response.json()
            console.log(this.maskgeojson)
        }
        // Initialize proxy DEM sources
        this.initProxy(map)

        this.canvasWidth = gl.canvas.width
        this.canvasHeight = gl.canvas.height

        // Create shader programs
        this.meshProgram = createShaderFromCode(gl, MESH_SHADER)
        this.maskProgram = createShaderFromCode(gl, MASK_SHADER)
        this.contourProgram = createShaderFromCode(gl, CONTOUR_SHADER)
        this.depthRestoreProgram = createShaderFromCode(gl, DEPTH_RESTORE_SHADER)
        this.showProgram = createShaderFromCode(gl, SHOW_SHADER)
        this.tileNormalProgram = createShaderFromCode(gl, SHOW_SHADER) // placeholder, should import actual shader

        // Create textures
        this.maskTexture = this.useMask === 1.0 ?
            createTexture2D(gl, this.canvasWidth, this.canvasHeight, gl.R8, gl.RED, gl.UNSIGNED_BYTE) :
            createTexture2D(gl, 1, 1, gl.R8, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([255]))
        this.meshTexture = createTexture2D(gl, this.canvasWidth, this.canvasHeight, gl.RGBA32F, gl.RGBA, gl.FLOAT)
        this.meshDepthTexture = createTexture2D(
            gl,
            this.canvasWidth,
            this.canvasHeight,
            gl.DEPTH_COMPONENT32F,
            gl.DEPTH_COMPONENT,
            gl.FLOAT
        )
        this.contourCanvasTexture = createTexture2D(gl, this.canvasWidth, this.canvasHeight, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE)
        this.smoothingTexture = createTexture2D(gl, this.canvasWidth, this.canvasHeight, gl.RGBA32F, gl.RGBA, gl.FLOAT)
        this.tempSmoothingTexture = createTexture2D(gl, this.canvasWidth, this.canvasHeight, gl.RGBA32F, gl.RGBA, gl.FLOAT)
        this.emptyDEMTexture = createTexture2D(gl, 1, 1, gl.R32F, gl.RED, gl.FLOAT, new Float32Array([this.elevationRange[0]]))
        this.emptyNormalTexture = createTexture2D(gl, 1, 1, gl.RGBA32F, gl.RGBA, gl.FLOAT, new Float32Array([0.0, 0.0, 1.0, 1.0]))

        // Create framebuffers
        this.maskFbo = this.useMask === 1.0 ? createFrameBuffer(gl, [this.maskTexture], null, null) : null
        this.meshFbo = createFrameBuffer(gl, [this.meshTexture], this.meshDepthTexture, null)
        this.contourFbo = createFrameBuffer(gl, [this.contourCanvasTexture], null, null)
        this.smoothingFbo = createFrameBuffer(gl, [this.smoothingTexture], null, null)
        this.tempSmoothingFbo = createFrameBuffer(gl, [this.tempSmoothingTexture], null, null)
        this.smoothingKernel = [
            1.0 / 16.0, 2.0 / 16.0, 1.0 / 16.0,
            2.0 / 16.0, 4.0 / 16.0, 2.0 / 16.0,
            1.0 / 16.0, 2.0 / 16.0, 1.0 / 16.0
        ]
        this.normalTileCache = new LRUCache(this.normalTileCacheCapacity, (resource) => this.disposeNormalTile(resource))
        this.finalMeshTexture = null

        // Setup mask VAO
        if (this.useMask === 1.0) {
            const { vertexData, indexData } = parseMultipolygon(this.maskgeojson)
            const maskPosBuffer = createVBO(gl, vertexData)
            const maskIdxBuffer = createIBO(gl, indexData)
            this.maskElements = indexData.length

            this.maskVao = gl.createVertexArray()!
            gl.bindVertexArray(this.maskVao)
            gl.enableVertexAttribArray(0)
            gl.bindBuffer(gl.ARRAY_BUFFER, maskPosBuffer)
            gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, maskIdxBuffer)
            gl.bindVertexArray(null)
        }

        // Setup mesh VAO
        const { meshElements, meshVao } = this.createTerrainGridsVao(128)
        this.meshElements_128 = meshElements
        this.meshVao_128 = meshVao

        // Setup cube VAO
        const { cubeProgram, cubeVao } = this.createCube(gl)
        this.cubeProgram = cubeProgram
        this.cubeVao = cubeVao

        this.isReady = true

        this.handleResize = () => {
            requestAnimationFrame(() => {
                this.resizeScreenResources()
                this.map.triggerRepaint()
            })
        }
        window.addEventListener('resize', this.handleResize)
        this.map.on('resize', this.handleResize)
    }

    onRemove() {
        if (this.handleResize) {
            window.removeEventListener('resize', this.handleResize)
            this.map.off('resize', this.handleResize)
            this.handleResize = null
        }

        if (this.gui) {
            this.gui.destroy()
            this.gui = null
        }
    }

    private resizeScreenResources() {
        const gl = this.gl
        if (!gl) return

        const width = gl.canvas.width
        const height = gl.canvas.height
        if (width === this.canvasWidth && height === this.canvasHeight) return

        this.canvasWidth = width
        this.canvasHeight = height

        if (this.maskTexture) gl.deleteTexture(this.maskTexture)
        if (this.meshTexture) gl.deleteTexture(this.meshTexture)
        if (this.meshDepthTexture) gl.deleteTexture(this.meshDepthTexture)
        if (this.contourCanvasTexture) gl.deleteTexture(this.contourCanvasTexture)
        if (this.smoothingTexture) gl.deleteTexture(this.smoothingTexture)
        if (this.tempSmoothingTexture) gl.deleteTexture(this.tempSmoothingTexture)

        if (this.useMask === 1.0 && this.maskFbo) gl.deleteFramebuffer(this.maskFbo)
        if (this.meshFbo) gl.deleteFramebuffer(this.meshFbo)
        if (this.contourFbo) gl.deleteFramebuffer(this.contourFbo)
        if (this.smoothingFbo) gl.deleteFramebuffer(this.smoothingFbo)
        if (this.tempSmoothingFbo) gl.deleteFramebuffer(this.tempSmoothingFbo)

        this.maskTexture = this.useMask === 1.0 ?
            createTexture2D(gl, width, height, gl.R8, gl.RED, gl.UNSIGNED_BYTE) :
            createTexture2D(gl, 1, 1, gl.R8, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([255]))
        this.meshTexture = createTexture2D(gl, width, height, gl.RGBA32F, gl.RGBA, gl.FLOAT)
        this.meshDepthTexture = createTexture2D(gl, width, height, gl.DEPTH_COMPONENT32F, gl.DEPTH_COMPONENT, gl.FLOAT)
        this.contourCanvasTexture = createTexture2D(gl, width, height, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE)
        this.smoothingTexture = createTexture2D(gl, width, height, gl.RGBA32F, gl.RGBA, gl.FLOAT)
        this.tempSmoothingTexture = createTexture2D(gl, width, height, gl.RGBA32F, gl.RGBA, gl.FLOAT)

        this.maskFbo = this.useMask === 1.0 ? createFrameBuffer(gl, [this.maskTexture], null, null) : null
        this.meshFbo = createFrameBuffer(gl, [this.meshTexture], this.meshDepthTexture, null)
        this.contourFbo = createFrameBuffer(gl, [this.contourCanvasTexture], null, null)
        this.smoothingFbo = createFrameBuffer(gl, [this.smoothingTexture], null, null)
        this.tempSmoothingFbo = createFrameBuffer(gl, [this.tempSmoothingTexture], null, null)

        this.finalMeshTexture = this.meshTexture
    }

    render(gl: WebGL2RenderingContext, matrix: any) {
        if (!this.isReady) {
            return
        }
        this.resizeScreenResources()
        this.frame++

        const terrain = this.map.painter.terrain
        const tr = this.map.transform

        const mercatorMatrix = matrix


        const tileIDs = this.getTiles2()
        const skirt = skirtHeight(tr.zoom, this.exaggeration, terrain.sourceCache._source.tileSize)
        const sourceCache = terrain.proxySourceCache

        // ============================================
        // Pass 1: Terrain Mesh Pass
        // ============================================

        if (!this.meshProgram || !this.meshFbo || !this.meshVao_128) return

        gl.bindFramebuffer(gl.FRAMEBUFFER, this.meshFbo)
        gl.viewport(0.0, 0.0, this.canvasWidth, this.canvasHeight)
        gl.clearColor(9999.0, 0.0, 0.0, 0.0)
        gl.clear(gl.COLOR_BUFFER_BIT)

        gl.disable(gl.BLEND)

        gl.clear(gl.DEPTH_BUFFER_BIT)
        gl.enable(gl.DEPTH_TEST)
        gl.depthFunc(gl.LESS)

        gl.useProgram(this.meshProgram)
        gl.bindVertexArray(this.meshVao_128)


        gl.uniform1f(gl.getUniformLocation(this.meshProgram, 'u_offset_x'), this.u_offset_x)
        gl.uniform1f(gl.getUniformLocation(this.meshProgram, 'u_offset_y'), this.u_offset_y)
        gl.uniform1f(gl.getUniformLocation(this.meshProgram, 'ep'), this.ep)
        gl.uniform1f(gl.getUniformLocation(this.meshProgram, 'u_exaggeration'), this.exaggeration)
        gl.uniform1f(gl.getUniformLocation(this.meshProgram, 'use_skirt'), this.use_skirt)
        gl.uniform1f(gl.getUniformLocation(this.meshProgram, 'u_skirt_height'), skirt)

        for (const coord of tileIDs) {
            const tile = sourceCache.getTile(coord)
            if (!tile) continue

            const demTile = this.demStore!.get(coord.key)
            if (!demTile) continue
            const demTexture = demTile.demTexture?.texture
            if (!demTexture) continue

            const proxyId = tile.tileID.canonical
            const demId = demTile.tileID.canonical
            const demScaleBy = Math.pow(2, demId.z - proxyId.z)
            const dem_tl = [proxyId.x * demScaleBy % 1, proxyId.y * demScaleBy % 1]
            const dem_size = demTile.demTexture.size[0] - 2

            // const posMatrix = tr.calculatePosMatrix(tile.tileID.toUnwrapped(), tr.worldSize)
            // const tileMatrix = mat4.mul(mat4.create(), projMatrix, posMatrix)
            const tileMatrix = coord.projMatrix

            gl.activeTexture(gl.TEXTURE0)
            gl.bindTexture(gl.TEXTURE_2D, demTexture)

            gl.uniform1i(gl.getUniformLocation(this.meshProgram, 'float_dem_texture'), 0)
            gl.uniform2fv(gl.getUniformLocation(this.meshProgram, 'u_dem_tl'), dem_tl)
            gl.uniform1f(gl.getUniformLocation(this.meshProgram, 'u_dem_size'), dem_size)
            gl.uniform1f(gl.getUniformLocation(this.meshProgram, 'u_dem_scale'), demScaleBy)
            gl.uniformMatrix4fv(gl.getUniformLocation(this.meshProgram, 'u_matrix'), false, tileMatrix)

            gl.drawElements(gl.TRIANGLES, this.meshElements_128, gl.UNSIGNED_SHORT, 0)
        }

        this.finalMeshTexture = this.meshTexture

        // Smoothing pass
        if (this.smoothingPassCount > 0 && this.smoothingProgram) {
            let currentSmoothingSourceTexture = this.meshTexture
            let currentSmoothingTargetFbo = this.smoothingFbo

            gl.bindFramebuffer(gl.FRAMEBUFFER, currentSmoothingTargetFbo)
            gl.viewport(0.0, 0.0, this.canvasWidth, this.canvasHeight)
            gl.clearColor(0.0, 0.0, 0.0, 0.0)
            gl.clear(gl.COLOR_BUFFER_BIT)
            gl.disable(gl.BLEND)

            gl.useProgram(this.smoothingProgram)
            gl.bindTexture(gl.TEXTURE_2D, currentSmoothingSourceTexture)
            gl.uniform1i(gl.getUniformLocation(this.smoothingProgram, 'u_texture'), 0)
            gl.uniform2fv(gl.getUniformLocation(this.smoothingProgram, 'u_textureSize'), [this.canvasWidth, this.canvasHeight])
            gl.uniform1fv(gl.getUniformLocation(this.smoothingProgram, 'u_kernel'), this.smoothingKernel)
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

            for (let i = 1; i < this.smoothingPassCount; i++) {
                currentSmoothingSourceTexture = i % 2 === 0 ? this.tempSmoothingTexture : this.smoothingTexture
                currentSmoothingTargetFbo = i % 2 === 0 ? this.smoothingFbo : this.tempSmoothingFbo

                gl.bindFramebuffer(gl.FRAMEBUFFER, currentSmoothingTargetFbo)
                gl.viewport(0.0, 0.0, this.canvasWidth, this.canvasHeight)
                gl.clearColor(0.0, 0.0, 0.0, 0.0)
                gl.clear(gl.COLOR_BUFFER_BIT)
                gl.disable(gl.BLEND)

                gl.useProgram(this.smoothingProgram)
                gl.bindTexture(gl.TEXTURE_2D, currentSmoothingSourceTexture)
                gl.uniform1i(gl.getUniformLocation(this.smoothingProgram, 'u_texture'), 0)
                gl.uniform2fv(gl.getUniformLocation(this.smoothingProgram, 'u_textureSize'), [this.canvasWidth, this.canvasHeight])
                gl.uniform1fv(gl.getUniformLocation(this.smoothingProgram, 'u_kernel'), this.smoothingKernel)
                gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
            }

            this.finalMeshTexture = this.smoothingPassCount % 2 === 0 ? this.tempSmoothingTexture : this.smoothingTexture
            gl.bindFramebuffer(gl.FRAMEBUFFER, null)
        }

        gl.bindFramebuffer(gl.FRAMEBUFFER, null)

        // ============================================
        // Pass 2: Mask Pass
        // ============================================

        if (this.useMask === 1.0) {
            if (!this.maskProgram || !this.maskFbo || !this.maskVao) return

            gl.bindFramebuffer(gl.FRAMEBUFFER, this.maskFbo)
            gl.viewport(0.0, 0.0, this.canvasWidth, this.canvasHeight)
            gl.clearColor(0.0, 0.0, 0.0, 0.0)
            gl.clear(gl.COLOR_BUFFER_BIT)

            gl.useProgram(this.maskProgram)
            gl.bindVertexArray(this.maskVao)

            gl.activeTexture(gl.TEXTURE0)
            gl.bindTexture(gl.TEXTURE_2D, this.meshDepthTexture)
            gl.uniform1i(gl.getUniformLocation(this.maskProgram, 'depth_texture'), 0)
            gl.uniformMatrix4fv(gl.getUniformLocation(this.maskProgram, 'u_matrix'), false, mercatorMatrix)

            gl.drawElements(gl.TRIANGLES, this.maskElements, gl.UNSIGNED_SHORT, 0)
            gl.bindFramebuffer(gl.FRAMEBUFFER, null)
        }

        // ============================================
        // Pass 3: Contour Pass
        // ============================================

        if (!this.contourProgram || !this.contourFbo) return

        gl.bindFramebuffer(gl.FRAMEBUFFER, this.contourFbo)
        gl.viewport(0.0, 0.0, gl.canvas.width, gl.canvas.height)

        gl.disable(gl.BLEND)
        gl.useProgram(this.contourProgram)

        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, this.finalMeshTexture)
        gl.activeTexture(gl.TEXTURE2)
        gl.bindTexture(gl.TEXTURE_2D, this.maskTexture)

        gl.uniform1i(gl.getUniformLocation(this.contourProgram, 'meshTexture'), 0)
        gl.uniform1i(gl.getUniformLocation(this.contourProgram, 'maskTexture'), 2)
        gl.uniform2fv(gl.getUniformLocation(this.contourProgram, 'e'), this.elevationRange)
        gl.uniform1f(gl.getUniformLocation(this.contourProgram, 'interval'), this.interval)
        gl.uniform1f(gl.getUniformLocation(this.contourProgram, 'withContour'), this.withContour)
        gl.uniform1f(gl.getUniformLocation(this.contourProgram, 'withLighting'), this.withLighting)
        gl.uniform3fv(gl.getUniformLocation(this.contourProgram, 'LightPos'), this.LightPos)
        gl.uniform1f(gl.getUniformLocation(this.contourProgram, 'diffPower'), this.diffPower)
        gl.uniform3fv(gl.getUniformLocation(this.contourProgram, 'shallowColor'), this.shallowColor as any)
        gl.uniform3fv(gl.getUniformLocation(this.contourProgram, 'deepColor'), this.deepColor as any)
        gl.uniform1f(gl.getUniformLocation(this.contourProgram, 'u_threshold'), this.u_threshold)
        gl.uniform1f(gl.getUniformLocation(this.contourProgram, 'u_light_power'), this.u_light_power)
        gl.uniform1f(gl.getUniformLocation(this.contourProgram, 'u_contour_factor'), this.u_contour_factor)
        gl.uniform1f(gl.getUniformLocation(this.contourProgram, 'useMask'), this.useMask)

        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)

        // ============================================
        // Pass 4: Show Pass - Display final result to screen
        // ============================================

        if (!this.showProgram) return

        gl.useProgram(this.showProgram)
        gl.viewport(0.0, 0.0, gl.canvas.width, gl.canvas.height)

        gl.enable(gl.BLEND)
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)

        gl.activeTexture(gl.TEXTURE0)
        // gl.bindTexture(gl.TEXTURE_2D, this.meshTexture)
        // gl.bindTexture(gl.TEXTURE_2D, this.maskTexture)
        gl.bindTexture(gl.TEXTURE_2D, this.contourCanvasTexture)
        gl.uniform1i(gl.getUniformLocation(this.showProgram, 'u_texture'), 0)

        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

        // ============================================
        // Pass 5: Depth Restore Pass (Optional)
        // ============================================

        if (!this.depthRestoreProgram) return

        gl.colorMask(false, false, false, false)
        gl.depthMask(true)

        gl.enable(gl.DEPTH_TEST)
        gl.clear(gl.DEPTH_BUFFER_BIT)

        gl.useProgram(this.depthRestoreProgram)
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, this.meshDepthTexture)
        gl.uniform1i(gl.getUniformLocation(this.depthRestoreProgram, 'depthTexture'), 0)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

        gl.colorMask(true, true, true, true)

        // // ============================================
        // // Pass 6: Cube Pass — depth test
        // // ============================================

        // if (!this.cubeProgram || !this.cubeVao) return

        // // u_size: half-size in the same mercator-z unit space
        // // mercatorMatrix scales input z by worldSize, so:
        // //   world_z = altitude_meters * pixelsPerMeter / worldSize
        // // We use the same factor for x/y so the cube looks cubic.
        // const ppm = tr.pixelsPerMeter as number
        // const ws = tr.worldSize as number
        // const cubeZ = this.cubeAlt * ppm / ws
        // const cubeSize = this.cubeHalfSize * ppm / ws

        // gl.enable(gl.DEPTH_TEST)
        // gl.depthFunc(gl.LEQUAL)
        // gl.disable(gl.BLEND)
        // gl.colorMask(true, true, true, true)
        // gl.depthMask(false)  // don't overwrite depth after restore

        // gl.useProgram(this.cubeProgram)
        // gl.bindVertexArray(this.cubeVao)

        // gl.uniformMatrix4fv(gl.getUniformLocation(this.cubeProgram, 'u_matrix'), false, mercatorMatrix)
        // gl.uniform2fv(gl.getUniformLocation(this.cubeProgram, 'u_lngLat'), this.cubeLngLat)
        // gl.uniform1f(gl.getUniformLocation(this.cubeProgram, 'u_altitude'), cubeZ)
        // gl.uniform1f(gl.getUniformLocation(this.cubeProgram, 'u_size'), cubeSize)

        // gl.drawElements(gl.TRIANGLES, this.cubeIndexCount, gl.UNSIGNED_SHORT, 0)

        // gl.depthMask(true)
        // gl.disable(gl.DEPTH_TEST)
        // gl.bindVertexArray(null)
    }

    // ============================================
    // Helper Methods
    // ============================================

    private getTiles2(): any[] {
        const terrain = this.map.painter.terrain
        const sourceCache = terrain.proxySourceCache

        if (!sourceCache) return []

        const accumulatedDrapes: any[] = []
        const proxies = terrain.proxiedCoords[sourceCache.id]
        if (!proxies) return []

        for (const proxy of proxies) {
            const tile = sourceCache.getTileByID(proxy.proxyTileKey)
            if (!tile) continue
            accumulatedDrapes.push(tile.tileID)

            const prevDemTile = terrain.prevTerrainTileForTile[tile.tileID.key]
            const nextDemTile = terrain.terrainTileForTile[tile.tileID.key]
            if (prevDemTile && prevDemTile.demTexture) {
                this.demStore!.put(tile.tileID.key, prevDemTile)
            }
            if (nextDemTile && nextDemTile.demTexture) {
                this.demStore!.put(tile.tileID.key, nextDemTile)
            }
        }
        return accumulatedDrapes
    }

    private getNormalTileKey(demTile: any, demSize: number): string {
        return [
            demTile.tileID.key,
            demSize,
            this.exaggeration,
            this.normalZScale,
            this.normalAlgorithmVersion
        ].join(':')
    }

    private getOrCreateNormalTile(demTile: any, demTexture: WebGLTexture, demSize: number, pinnedKeys: Set<string>): any {
        if (!demTile || !demTile.demTexture || !demTexture) {
            return { texture: this.emptyNormalTexture }
        }

        const key = this.getNormalTileKey(demTile, demSize)
        pinnedKeys.add(key)

        const cached = this.normalTileCache!.get(key)
        if (cached) {
            return cached
        }

        const gl = this.gl!
        const texture = createTexture2D(gl, demSize, demSize, gl.RGBA32F, gl.RGBA, gl.FLOAT)
        const fbo = createFrameBuffer(gl, [texture], null, null)

        const resource = {
            key,
            texture,
            fbo,
            width: demSize,
            height: demSize,
            sourceDemKey: demTile.tileID.key,
            lastUsedFrame: this.frame
        }

        this.renderNormalTile(resource, demTexture)
        this.normalTileCache!.put(key, resource, pinnedKeys)

        return resource
    }

    private renderNormalTile(resource: any, demTexture: WebGLTexture): void {
        const gl = this.gl!

        if (!this.tileNormalProgram) return

        gl.bindFramebuffer(gl.FRAMEBUFFER, resource.fbo)
        gl.viewport(0, 0, resource.width, resource.height)
        gl.disable(gl.BLEND)
        gl.disable(gl.DEPTH_TEST)
        gl.clearColor(0.0, 0.0, 1.0, 1.0)
        gl.clear(gl.COLOR_BUFFER_BIT)

        gl.useProgram(this.tileNormalProgram)
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, demTexture)
        gl.uniform1i(gl.getUniformLocation(this.tileNormalProgram, 'float_dem_texture'), 0)
        gl.uniform1f(gl.getUniformLocation(this.tileNormalProgram, 'u_exaggeration'), this.exaggeration)
        gl.uniform1f(gl.getUniformLocation(this.tileNormalProgram, 'u_normal_z_scale'), this.normalZScale)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    }

    private disposeNormalTile(resource: any): void {
        if (!resource || !this.gl) return
        this.gl.deleteFramebuffer(resource.fbo)
        this.gl.deleteTexture(resource.texture)
    }

    private createCube(gl: WebGL2RenderingContext): { cubeProgram: WebGLProgram; cubeVao: WebGLVertexArrayObject } {
        // 8 unique corners of a unit cube in [-1,1]^3
        const verts = new Float32Array([
            -1, -1, -1, 1, -1, -1, 1, 1, -1, -1, 1, -1,  // z = -1 (bottom)
            -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1,  // z = +1 (top)
        ])
        // 6 faces × 2 triangles × 3 verts = 36 indices
        const idx = new Uint16Array([
            0, 2, 1, 0, 3, 2,  // bottom (-z)
            4, 5, 6, 4, 6, 7,  // top    (+z)
            0, 1, 5, 0, 5, 4,  // front  (-y)
            2, 3, 7, 2, 7, 6,  // back   (+y)
            0, 4, 7, 0, 7, 3,  // left   (-x)
            1, 2, 6, 1, 6, 5,  // right  (+x)
        ])

        const vbo = gl.createBuffer()!
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
        gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW)

        const ebo = gl.createBuffer()!
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo)
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW)

        const vao = gl.createVertexArray()!
        gl.bindVertexArray(vao)
        gl.enableVertexAttribArray(0)
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0)
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo)
        gl.bindVertexArray(null)

        return { cubeProgram: createShaderFromCode(gl, CUBE_SHADER), cubeVao: vao }
    }

    private createTerrainGridsVao(element: number = 512): { meshElements: number; meshVao: WebGLVertexArrayObject } {
        if (!this.gl) throw new Error('GL context not initialized')

        const { vertices, indices } = createGrid(8192, element + 1)

        const gl = this.gl
        const vbo = createVBO(gl, new Float32Array(vertices))
        const ebo = createIBO(gl, indices)

        const vao = gl.createVertexArray()!
        gl.bindVertexArray(vao)
        gl.enableVertexAttribArray(0)
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo)
        gl.bindVertexArray(null)

        return { meshElements: indices.length, meshVao: vao }
    }

    private initProxy(map: any) {
        map.addSource('underwater-dem-1', {
            type: 'raster-dem',
            // tiles: ['/TTB/test/{z}/{x}/{y}.png'],
            tiles: [this.terrainTileURL],
            tileSize: 256,
            maxzoom: 14,
        })
        map.setTerrain({ source: 'underwater-dem-1', exaggeration: this.exaggeration })
    }

    private initGUI() {
        if (typeof dat === 'undefined') return

        this._shallowColor = `rgb(${this.shallowColor[0]}, ${this.shallowColor[1]}, ${this.shallowColor[2]})`
        this._deepColor = `rgb(${this.deepColor[0]}, ${this.deepColor[1]}, ${this.deepColor[2]})`
        this.LightPosX = this.LightPos[0]
        this.LightPosY = this.LightPos[1]
        this.LightPosZ = this.LightPos[2]

        this.gui = new dat.GUI()
        this.gui.add(this, 'exaggeration', 0, 100).step(1).onChange((value: number) => { this.map.setTerrain({ 'exaggeration': value }); this.map.triggerRepaint(); })
        this.gui.add(this, 'withContour', 0, 1).step(1).onChange(() => { this.map.triggerRepaint() })
        this.gui.add(this, 'withLighting', 0, 1).step(1).onChange(() => { this.map.triggerRepaint() })
        this.gui.add(this, 'u_light_power', 0, 1.0, 0.01).onChange(() => { this.map.triggerRepaint() })
        this.gui.add(this, 'normalZScale', 0.1, 50.0, 0.1).onChange(() => { this.normalAlgorithmVersion++; this.map.triggerRepaint() })

        this.gui.addColor(this, '_shallowColor').name('shallowColor').onChange((value: string) => { this.shallowColor = parseRGB(value); this.map.triggerRepaint() })
        this.gui.addColor(this, '_deepColor').name('deepColor').onChange((value: string) => { this.deepColor = parseRGB(value); this.map.triggerRepaint() })

        this.gui.add(this, 'LightPosX', -1, 1, 0.01).onChange((value: number) => { this.LightPos[0] = value; this.map.triggerRepaint() })
        this.gui.add(this, 'LightPosY', -1, 1, 0.01).onChange((value: number) => { this.LightPos[1] = value; this.map.triggerRepaint() })
        this.gui.add(this, 'LightPosZ', 0, 2, 0.01).onChange((value: number) => { this.LightPos[2] = value; this.map.triggerRepaint() })

        this.gui.add(this, 'interval', 0.1, 500, 0.1).onChange(() => { this.map.triggerRepaint() })
        this.gui.add(this, 'u_contour_factor', 0.5, 5, 0.1).onChange(() => { this.map.triggerRepaint() })
        this.gui.add(this, 'ep', -10.0, 10.0, 0.1).onChange(() => { this.map.triggerRepaint() })
        this.gui.add(this, 'smoothingPassCount', 0, 8, 1).onChange(() => { this.map.triggerRepaint() })
        this.gui.add(this, 'u_threshold', -100, 100, 0.01).onChange(() => { this.map.triggerRepaint() })
    }
}


// ============================================
// Helper Functions
// ============================================

function enableAllExtensions(gl: WebGL2RenderingContext) {
    const extensions = gl.getSupportedExtensions()
    extensions?.forEach((ext) => {
        gl.getExtension(ext)
    })
}

function createVBO(gl: WebGL2RenderingContext, data: Float32Array | number[]): WebGLBuffer {
    const buffer = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    if (data instanceof Array) {
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW)
    } else {
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
    }
    return buffer
}

function createIBO(gl: WebGL2RenderingContext, data: Uint16Array | number[]): WebGLBuffer {
    const indexBuffer = gl.createBuffer()!
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer)
    if (data instanceof Array) {
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(data), gl.STATIC_DRAW)
    } else {
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data, gl.STATIC_DRAW)
    }
    return indexBuffer
}

function createShaderFromCode(gl: WebGL2RenderingContext, code: string): WebGLProgram {
    const compileShader = (source: string, type: GLenum): WebGLShader => {
        const versionDefinition = '#version 300 es\n'
        const module = gl.createShader(type)!
        if (type === gl.VERTEX_SHADER) {
            source = versionDefinition + '#define VERTEX_SHADER\n' + source
        } else if (type === gl.FRAGMENT_SHADER) {
            source = versionDefinition + '#define FRAGMENT_SHADER\n' + source
        }

        gl.shaderSource(module, source)
        gl.compileShader(module)
        if (!gl.getShaderParameter(module, gl.COMPILE_STATUS)) {
            console.error('Shader compilation error:', gl.getShaderInfoLog(module))
            gl.deleteShader(module)
            return null as any
        }
        return module
    }

    const vertexShaderStage = compileShader(code, gl.VERTEX_SHADER)
    const fragmentShaderStage = compileShader(code, gl.FRAGMENT_SHADER)

    const shader = gl.createProgram()!
    gl.attachShader(shader, vertexShaderStage)
    gl.attachShader(shader, fragmentShaderStage)
    gl.linkProgram(shader)

    if (!gl.getProgramParameter(shader, gl.LINK_STATUS)) {
        console.error('Program linking error:', gl.getProgramInfoLog(shader))
    }

    return shader
}

function createFrameBuffer(
    gl: WebGL2RenderingContext,
    textures?: WebGLTexture[] | null,
    depthTexture?: WebGLTexture | null,
    renderBuffer?: WebGLRenderbuffer | null
): WebGLFramebuffer {
    const frameBuffer = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, frameBuffer)

    textures?.forEach((texture, index) => {
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + index, gl.TEXTURE_2D, texture, 0)
    })

    if (depthTexture) {
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depthTexture, 0)
    }

    if (renderBuffer) {
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, renderBuffer)
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null)

    return frameBuffer
}

function createTexture2D(
    gl: WebGL2RenderingContext,
    width: number,
    height: number,
    internalFormat: GLenum,
    format: GLenum,
    type: GLenum,
    resourceOrFilter: ArrayBufferView | ImageBitmap | GLenum | null = null,
    filter: GLenum = gl.NEAREST,
    generateMips: boolean = false,
    repeat: boolean = false
): WebGLTexture {
    const resource = typeof resourceOrFilter === 'number' ? null : resourceOrFilter
    if (typeof resourceOrFilter === 'number') {
        filter = resourceOrFilter
    }

    const texture = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, texture)

    if (repeat) {
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT)
    } else {
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    }

    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, generateMips ? gl.LINEAR_MIPMAP_LINEAR : filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)

    if (resource instanceof ArrayBuffer || ArrayBuffer.isView(resource)) {
        gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, width, height, 0, format, type, resource as ArrayBufferView)
    } else if (resource instanceof ImageBitmap) {
        gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, format, type, resource)
    } else {
        gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, width, height, 0, format, type, null)
    }

    gl.bindTexture(gl.TEXTURE_2D, null)

    return texture
}

function parseMultipolygon(geojson: any): { vertexData: number[]; indexData: number[] } {
    const coordinate = geojson.features[0].geometry.coordinates[0]
    const data = flatten(coordinate)
    const triangle = earcut(data.vertices, data.holes, data.dimensions)
    const vertices = data.vertices.flat()
    console.log(data, vertices, triangle)
    return {
        vertexData: vertices,
        indexData: triangle,
    }
}

function createGrid(TILE_EXTENT: number, count: number) {
    const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max))
    const EXTENT = TILE_EXTENT
    const size = count + 2

    let vertices: number[] = []
    let indices: number[] = []
    let linesIndices: number[] = []

    const step = EXTENT / (count - 1)
    const gridBound = EXTENT + step / 2
    const bound = gridBound + step

    // Skirt offset 0x5FFF encodes skirt flag in the x position
    const skirtOffset = 24575

    for (let y = -step; y < bound; y += step) {
        for (let x = -step; x < bound; x += step) {
            const offset = (x < 0 || x > gridBound || y < 0 || y > gridBound) ? skirtOffset : 0
            const xi = clamp(Math.round(x), 0, EXTENT)
            const yi = clamp(Math.round(y), 0, EXTENT)
            vertices.push(xi + offset, yi)
        }
    }

    const skirtIndicesOffset = (size - 3) * (size - 3) * 2
    const quad = (i: number, j: number) => {
        const index = j * size + i
        indices.push(index + 1, index, index + size)
        indices.push(index + size, index + size + 1, index + 1)
    }

    for (let j = 1; j < size - 2; j++) {
        for (let i = 1; i < size - 2; i++) {
            quad(i, j)
        }
    }

    ;[0, size - 2].forEach((j) => {
        for (let i = 0; i < size - 1; i++) {
            quad(i, j)
            quad(j, i)
        }
    })

    return {
        vertices,
        indices,
        skirtIndicesOffset,
        linesIndices,
    }
}

function skirtHeight(zoom: number, terrainExaggeration: number, tileSize: number): number {
    // Skirt height calculation is heuristic: provided value hides
    // seams between tiles and it is not too large: 9 at zoom 22, ~20000m at zoom 0.
    if (terrainExaggeration === 0) return 0;
    const exaggerationFactor = (terrainExaggeration < 1.0 && tileSize === 514) ? 0.25 / terrainExaggeration : 1.0;
    return 10 * Math.pow(1.5, 22 - zoom) * Math.max(terrainExaggeration, 1.0) * exaggerationFactor;
}

function parseRGB(rgbString: string): [number, number, number] {
    const match = rgbString.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/)
    if (match) {
        return [parseInt(match[1]), parseInt(match[2]), parseInt(match[3])]
    }
    return [182, 153, 124]
}
