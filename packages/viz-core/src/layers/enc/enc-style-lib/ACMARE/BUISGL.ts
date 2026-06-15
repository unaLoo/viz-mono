import { FillLayerSpecification, SymbolLayerSpecification, LineLayerSpecification } from 'mapbox-gl'
import ColorTable, { ColorTableType } from '../ColorTable'
import { SOURCE_DESC } from './_source'

export function createBUISGLLayers(colors: ColorTableType) {
    const BUISGL_FILL_0: FillLayerSpecification = {
        id: 'COMARE_BUISGL_FILL_0',
        type: 'fill',
        ...SOURCE_DESC,
        filter: ['==', ['get', 'OBJL'], 12],
        layout: {},
        paint: {
            'fill-color': colors.CHBRN,
        },
    }

    const BUISGL_SYMBOL_0: SymbolLayerSpecification = {
        id: 'COMARE_BUISGL_SYMBOL_0',
        type: 'symbol',
        ...SOURCE_DESC,
        filter: ['==', ['get', 'OBJL'], 12],
        layout: {
            'text-field': ['get', 'OBJNAM'],
            'text-allow-overlap': false,
            'text-font': ['Roboto Medium'],
            'text-size': 13,
        },
        paint: {
            'text-color': colors.CHBLK,
        },
    }

    return {
        fills: [BUISGL_FILL_0] as FillLayerSpecification[],
        texts: [BUISGL_SYMBOL_0] as SymbolLayerSpecification[],
    }
}

export default createBUISGLLayers(ColorTable)
