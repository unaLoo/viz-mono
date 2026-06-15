import { FillLayerSpecification, SymbolLayerSpecification, LineLayerSpecification } from 'mapbox-gl'
import ColorTable, { ColorTableType } from './ColorTable'

export function createOBSTRNLayers(colors: ColorTableType) {
    const OBSTRN_FILL_0: FillLayerSpecification = {
        id: 'OBSTRN_FILL_0',
        type: 'fill',
        source: 'OBSTRN',
        'source-layer': 'area_obstrn',
        filter: ['==', ['get', 'FILLTYPE'], 1],
        paint: {
            'fill-pattern': 'FOULAR01',
        },
    }
    const OBSTRN_FILL_1: FillLayerSpecification = {
        id: 'OBSTRN_FILL_1',
        type: 'fill',
        source: 'OBSTRN',
        'source-layer': 'area_obstrn',
        filter: ['match', ['get', 'FILLTYPE'], [2, 3, 4], true, false],
        paint: {
            'fill-color': [
                'case',
                ['==', ['get', 'FILLTYPE'], 2],
                colors.DEPDW,
                ['==', ['get', 'FILLTYPE'], 3],
                colors.CHBRN,
                ['==', ['get', 'FILLTYPE'], 4],
                colors.DEPIT,
                ['==', ['get', 'FILLTYPE'], 5],
                colors.DEPVS,
                'rgba(0,0,0,0)',
            ],
        },
    }
    const OBSTRN_FILL_2: FillLayerSpecification = {
        id: 'OBSTRN_FILL_2',
        type: 'fill',
        source: 'OBSTRN',
        'source-layer': 'area_obstrn',
        filter: ['match', ['get', 'RCID'], [218, 226, 220, 86, 223], true, false],
        paint: {
            'fill-color':
                colors.DEPVS,

        },
    }
    const OBSTRN_FILL_3: FillLayerSpecification = {
        id: 'OBSTRN_FILL_3',
        type: 'fill',
        source: 'OBSTRN',
        'source-layer': 'area_obstrn',
        filter: ['match', ['get', 'RCID'], [218, 226, 220, 86, 223], true, false],
        paint: {
            'fill-pattern': 'FOULAR11'

        },
    }

    const OBSTRN_FILL_OUTLINE: LineLayerSpecification = {
        id: 'OBSTRN_LINE_1',
        type: 'line',
        source: 'OBSTRN',
        'source-layer': 'area_obstrn',
        filter: ['match', ['get', 'FILLTYPE'], [2, 3, 4], true, false],
        layout: {
            'line-cap': 'round',
            'line-join': 'round',
        },
        paint: {
            'line-dasharray': [1, 4],
            'line-color': colors.CHBLK,
            'line-width': 1,
        },
    }

    return {
        fills: [OBSTRN_FILL_0, OBSTRN_FILL_1, OBSTRN_FILL_2, OBSTRN_FILL_3] as FillLayerSpecification[],
        lines: [OBSTRN_FILL_OUTLINE] as LineLayerSpecification[],
        symbols: [] as SymbolLayerSpecification[],
    }
}

// 保持向后兼容
export default createOBSTRNLayers(ColorTable)
