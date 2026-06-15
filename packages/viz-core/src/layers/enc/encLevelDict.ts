/**
 * S-57 海图图层 minZoom 配置
 *
 * Usage Band → Web Zoom 对应关系：
 *   Band 1 Overview  (1:1,500,000+)      → Z0  ~ Z5
 *   Band 2 General   (1:350k ~ 1:1500k)  → Z5  ~ Z8
 *   Band 3 Coastal   (1:90k  ~ 1:350k)   → Z8  ~ Z11
 *   Band 4 Approach  (1:22k  ~ 1:90k)    → Z11 ~ Z13
 *   Band 5 Harbour   (1:4k   ~ 1:22k)    → Z13 ~ Z16
 *   Band 6 Berthing  (1:4k 以下)          → Z16+
 *
 * 设计原则：
 *   - 面 < 线 < 点（面最早加载，点最晚）
 *   - 安全/导航关键要素（DEPARE/LNDARE/SOUNDG）比同级普通要素提前 1~2 zoom
 *   - CUSTOM_LIGHTS 灯光为重要导航标志，比普通点适当提前
 *   - TEXT 类最晚加载，避免低zoom压屏
 */
export const CHART_LAYER_MIN_ZOOM = {

    // ════════════════════════════════════════════════
    // Band 1 — Overview  大洋概览
    // ════════════════════════════════════════════════
    1: {
        // 水深面、陆地面是最基础的底图，最早出现
        DEPARE: 0,   // 水深面 —— 全局可见，航行安全核心
        LNDARE: 0,   // 陆地面 —— 全局底图
        DRGARE: 2,   // 疏浚面 —— 次要，稍晚
        OBSTRN: 3,   // 障碍物（面/线）—— Band1 尺度下极少出现
        AREA_COMMON_AREA: 3,   // 普通面要素
        AREA_COMMON_LINE: 4,   // 普通面转线
        LINE_COMMON_LINE: 4,   // 普通线
        SOUNDG: 3,   // 水深点 —— 重要，早于同级普通点
        CUSTOM_LIGHTS: 4,   // 灯光 —— Band1 几乎不显示，但保留入口
        AREA_COMMON_POINT: 4,
        POINT_COMMON_POINT: 5,
        POINT_COMMON_TEXT: 5,   // 文字最晚
    },

    // ════════════════════════════════════════════════
    // Band 2 — General  远海总图
    // ════════════════════════════════════════════════
    2: {
        DEPARE: 5,
        LNDARE: 5,
        DRGARE: 5,
        OBSTRN: 6,
        AREA_COMMON_AREA: 5,
        AREA_COMMON_LINE: 6,
        LINE_COMMON_LINE: 6,
        SOUNDG: 5,   // 水深点与面同级出现
        CUSTOM_LIGHTS: 6,
        AREA_COMMON_POINT: 6,
        POINT_COMMON_POINT: 7,
        POINT_COMMON_TEXT: 7,
    },

    // ════════════════════════════════════════════════
    // Band 3 — Coastal  沿岸图
    // ════════════════════════════════════════════════
    3: {
        DEPARE: 8,
        LNDARE: 8,
        DRGARE: 8,
        OBSTRN: 8,
        AREA_COMMON_AREA: 8,
        AREA_COMMON_LINE: 9,
        LINE_COMMON_LINE: 9,
        SOUNDG: 8,
        CUSTOM_LIGHTS: 9,
        AREA_COMMON_POINT: 9,
        POINT_COMMON_POINT: 10,
        POINT_COMMON_TEXT: 10,
    },

    // ════════════════════════════════════════════════
    // Band 4 — Approach  进港图
    // ════════════════════════════════════════════════
    4: {
        DEPARE: 11,
        LNDARE: 11,
        DRGARE: 11,
        OBSTRN: 11,
        AREA_COMMON_AREA: 11,
        AREA_COMMON_LINE: 11,
        LINE_COMMON_LINE: 11,
        SOUNDG: 11,
        CUSTOM_LIGHTS: 11,  // 进港阶段灯光非常重要，与面同步
        AREA_COMMON_POINT: 12,
        POINT_COMMON_POINT: 12,
        POINT_COMMON_TEXT: 12,
    },

    // ════════════════════════════════════════════════
    // Band 5 — Harbour  港口图
    // ════════════════════════════════════════════════
    5: {
        DEPARE: 13,
        LNDARE: 13,
        DRGARE: 13,
        OBSTRN: 13,
        AREA_COMMON_AREA: 13,
        AREA_COMMON_LINE: 13,
        LINE_COMMON_LINE: 13,
        SOUNDG: 13,
        CUSTOM_LIGHTS: 13,
        AREA_COMMON_POINT: 14,
        POINT_COMMON_POINT: 14,
        POINT_COMMON_TEXT: 14,
    },

    // ════════════════════════════════════════════════
    // Band 6 — Berthing  靠泊图
    // ════════════════════════════════════════════════
    6: {
        DEPARE: 16,
        LNDARE: 16,
        DRGARE: 16,
        OBSTRN: 16,
        AREA_COMMON_AREA: 16,
        AREA_COMMON_LINE: 16,
        LINE_COMMON_LINE: 16,
        SOUNDG: 16,
        CUSTOM_LIGHTS: 16,
        AREA_COMMON_POINT: 16,
        POINT_COMMON_POINT: 17,
        POINT_COMMON_TEXT: 17,
    },

} as const;

// ─── 类型导出（按需使用）────────────────────────────────────────────
export type ChartLevel = keyof typeof CHART_LAYER_MIN_ZOOM;
export type ChartLayer = keyof typeof CHART_LAYER_MIN_ZOOM[1];
export type ChartLayerMinZoomDict = typeof CHART_LAYER_MIN_ZOOM[ChartLevel];

/** 便捷查询函数 */
export function getMinZoom(level: ChartLevel, layer: ChartLayer): number {
    return CHART_LAYER_MIN_ZOOM[level][layer];
}