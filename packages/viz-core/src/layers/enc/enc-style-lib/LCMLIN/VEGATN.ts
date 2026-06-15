import { LineLayerSpecification } from 'mapbox-gl'
import ColorTable, { ColorTableType } from '../ColorTable'
import { SOURCE_DESC } from './_source'

export function createVEGATNLines(colors: ColorTableType) {
	const LCMLIN_VEGATN_LINE_0: LineLayerSpecification = {
		id: 'LCMLIN_VEGATN_LINE_0',
		type: 'line',
        ...SOURCE_DESC,
		filter: ['==', ['get', 'OBJL'], 155],
		layout: { 'line-cap': 'round', 'line-join': 'round' },
		paint: { 'line-color': colors.LANDF, 'line-width': 1.2, 'line-dasharray': [4, 4] },
	}
	const LCMLIN_VEGATN_LINE_1: LineLayerSpecification = {
		id: 'LCMLIN_VEGATN_LINE_1',
		type: 'line',
        ...SOURCE_DESC,
		filter: ['==', ['get', 'OBJL'], 156],
		layout: { 'line-cap': 'round', 'line-join': 'round' },
		paint: { 'line-color': colors.CHGRD, 'line-width': 1.2, 'line-dasharray': [4, 4] },
	}
	return { lines: [LCMLIN_VEGATN_LINE_0, LCMLIN_VEGATN_LINE_1] as LineLayerSpecification[] }
}

export default createVEGATNLines(ColorTable)
