import { LineLayerSpecification } from 'mapbox-gl'
import ColorTable, { ColorTableType } from '../ColorTable'
import { SOURCE_DESC } from './_source'

export function createRUNWAYLines(colors: ColorTableType) {
	const LCMLIN_RUNWAY_LINE: LineLayerSpecification = {
		id: 'LCMLIN_RUNWAY_LINE',
		type: 'line',
        ...SOURCE_DESC,
		filter: ['==', ['get', 'OBJL'], 117],
		layout: { 'line-cap': 'round', 'line-join': 'round' },
		paint: { 'line-color': colors.LANDF, 'line-width': 3 },
	}
	return { lines: [LCMLIN_RUNWAY_LINE] as LineLayerSpecification[] }
}

export default createRUNWAYLines(ColorTable)
