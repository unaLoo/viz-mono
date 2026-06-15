import { LineLayerSpecification } from 'mapbox-gl'
import ColorTable, { ColorTableType } from '../ColorTable'
import { SOURCE_DESC } from './_source'

export function createGATCONLines(colors: ColorTableType) {
	const LCMLIN_GATCON_LINE: LineLayerSpecification = {
		id: 'LCMLIN_GATCON_LINE',
		type: 'line',
        ...SOURCE_DESC,
		filter: ['==', ['get', 'OBJL'], 61],
		layout: { 'line-cap': 'round', 'line-join': 'round' },
		paint: { 'line-color': colors.CSTLN, 'line-width': 2 },
	}
	return { lines: [LCMLIN_GATCON_LINE] as LineLayerSpecification[] }
}

export default createGATCONLines(ColorTable)
