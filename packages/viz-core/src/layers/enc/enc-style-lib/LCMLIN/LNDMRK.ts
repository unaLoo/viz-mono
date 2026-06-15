import { LineLayerSpecification } from 'mapbox-gl'
import ColorTable, { ColorTableType } from '../ColorTable'
import { SOURCE_DESC } from './_source'

export function createLNDMRKLines(colors: ColorTableType) {
	const LCMLIN_LNDMRK_LINE_0: LineLayerSpecification = {
		id: 'LCMLIN_LNDMRK_LINE_0',
		type: 'line',
        ...SOURCE_DESC,
		filter: ['all', ['==', ['get', 'OBJL'], 74], ['==', ['get', 'LineType'], 1]],
		layout: { 'line-cap': 'round', 'line-join': 'round' },
		paint: { 'line-color': colors.CHBLK, 'line-width': 1.2 },
	}
	const LCMLIN_LNDMRK_LINE_1: LineLayerSpecification = {
		id: 'LCMLIN_LNDMRK_LINE_1',
		type: 'line',
        ...SOURCE_DESC,
		filter: ['all', ['==', ['get', 'OBJL'], 74], ['==', ['get', 'LineType'], 2]],
		layout: { 'line-cap': 'round', 'line-join': 'round' },
		paint: { 'line-color': colors.LANDF, 'line-width': 1.2 },
	}
	return { lines: [LCMLIN_LNDMRK_LINE_0, LCMLIN_LNDMRK_LINE_1] as LineLayerSpecification[] }
}

export default createLNDMRKLines(ColorTable)
