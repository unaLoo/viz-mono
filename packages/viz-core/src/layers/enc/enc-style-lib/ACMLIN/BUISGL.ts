import { LineLayerSpecification } from 'mapbox-gl'
import ColorTable, { ColorTableType } from '../ColorTable'
import { SOURCE_DESC } from './_source'

export function createBUISGLLines(colors: ColorTableType) {
    const ACMLIN_BUISGL_LINE: LineLayerSpecification = {
        id: 'ACMLIN_BUISGL_LINE',
        type: 'line',
        ...SOURCE_DESC,
        filter: ['==', ['get', 'OBJL'], 12],
        layout: {
            'line-cap': 'round',
            'line-join': 'round',
        },
        paint: {
            'line-color': [
                'case',
                ['==', ['get', 'LineType'], 1],
                colors.CHBLK,
                ['==', ['get', 'LineType'], 2],
                colors.LANDF,
                colors.LANDF,
            ],
        },
    }

    return { lines: [ACMLIN_BUISGL_LINE] as LineLayerSpecification[] }
}

export default createBUISGLLines(ColorTable)
