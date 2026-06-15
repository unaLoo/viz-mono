import { LineLayerSpecification } from 'mapbox-gl'
import ColorTable, { ColorTableType } from '../ColorTable'
import { SOURCE_DESC } from './_source'

export function createRAILWYLines(colors: ColorTableType) {
	const LCMLIN_RAILWY_LINE: LineLayerSpecification = {
		id: 'LCMLIN_RAILWY_LINE',
		type: 'line',
        ...SOURCE_DESC,
		filter: ['==', ['get', 'OBJL'], 106],
		layout: { 'line-cap': 'round', 'line-join': 'round' },
		paint: { 'line-color': colors.LANDF, 'line-width': 2 },
	}
	return { lines: [LCMLIN_RAILWY_LINE] as LineLayerSpecification[] }
}

export default createRAILWYLines(ColorTable)
