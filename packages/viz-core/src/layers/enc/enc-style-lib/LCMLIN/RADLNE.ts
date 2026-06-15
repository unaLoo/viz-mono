import { LineLayerSpecification } from 'mapbox-gl'
import ColorTable, { ColorTableType } from '../ColorTable'
import { SOURCE_DESC } from './_source'

export function createRADLNELines(colors: ColorTableType) {
	const LCMLIN_RADLNE_LINE: LineLayerSpecification = {
		id: 'LCMLIN_RADLNE_LINE',
		type: 'line',
        ...SOURCE_DESC,
		filter: ['==', ['get', 'OBJL'], 99],
		layout: { 'line-cap': 'round', 'line-join': 'round' },
		paint: { 'line-color': colors.TRFCD, 'line-width': 2, 'line-dasharray': [4, 4] },
	}
	return { lines: [LCMLIN_RADLNE_LINE] as LineLayerSpecification[] }
}

export default createRADLNELines(ColorTable)
