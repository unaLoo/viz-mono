import { LineLayerSpecification } from 'mapbox-gl'
import ColorTable, { ColorTableType } from '../ColorTable'
import { SOURCE_DESC } from './_source'

export function createSTSLNELines(colors: ColorTableType) {
	const LCMLIN_STSLNE_LINE: LineLayerSpecification = {
		id: 'LCMLIN_STSLNE_LINE',
		type: 'line',
        ...SOURCE_DESC,
		filter: ['==', ['get', 'OBJL'], 132],
		layout: { 'line-cap': 'round', 'line-join': 'round' },
		paint: { 'line-color': colors.CHGRF, 'line-width': 1.2, 'line-dasharray': [4, 4] },
	}
	return { lines: [LCMLIN_STSLNE_LINE] as LineLayerSpecification[] }
}

export default createSTSLNELines(ColorTable)
