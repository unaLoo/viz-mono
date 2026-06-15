import { LineLayerSpecification } from 'mapbox-gl'
import ColorTable, { ColorTableType } from '../ColorTable'
import { SOURCE_DESC } from './_source'

export function createTIDEWYLines(colors: ColorTableType) {
	const LCMLIN_TIDEWY_LINE: LineLayerSpecification = {
		id: 'LCMLIN_TIDEWY_LINE',
		type: 'line',
        ...SOURCE_DESC,
		filter: ['==', ['get', 'OBJL'], 143],
		layout: { 'line-cap': 'round', 'line-join': 'round' },
		paint: { 'line-color': colors.CHGRF, 'line-width': 1.2 },
	}
	return { lines: [LCMLIN_TIDEWY_LINE] as LineLayerSpecification[] }
}

export default createTIDEWYLines(ColorTable)
