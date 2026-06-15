import { FillLayerSpecification, SymbolLayerSpecification, LineLayerSpecification } from 'mapbox-gl'
import ColorTable, { ColorTableType } from '../ColorTable'
import { SOURCE_DESC } from './_source'

export function createSLCONSLayers(colors: ColorTableType) {
    const SLCONS_FILL_0: FillLayerSpecification = {
        id: 'COMARE_SLCONS_FILL_0',
        type: 'fill',
        ...SOURCE_DESC,
        filter: ['all', ['==', ['get', 'OBJL'], 122], ['==', ['get', 'FillType'], 1]],
        paint: {
            'fill-color': colors.CHBRN,
        },
    }

    return {
        fills: [SLCONS_FILL_0] as FillLayerSpecification[],
        lines: [] as LineLayerSpecification[],
        symbols: [] as SymbolLayerSpecification[],
    }
}

export default createSLCONSLayers(ColorTable)
