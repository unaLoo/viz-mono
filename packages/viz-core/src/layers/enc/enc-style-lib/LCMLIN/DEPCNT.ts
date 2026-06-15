import { LineLayerSpecification } from 'mapbox-gl'
import ColorTable, { ColorTableType } from '../ColorTable'
import { SOURCE_DESC } from './_source'

export function createDEPCNTLines(colors: ColorTableType) {
    const LCMLIN_DEPCNT_LINE: LineLayerSpecification = {
        id: 'LCMLIN_DEPCNT_LINE',
        type: 'line',
        ...SOURCE_DESC,
        filter: ['==', ['get', 'OBJL'], 43],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': colors.DEPCN, 'line-width': 1 },
    }
    return { lines: [LCMLIN_DEPCNT_LINE] as LineLayerSpecification[] }
}

export default createDEPCNTLines(ColorTable)
