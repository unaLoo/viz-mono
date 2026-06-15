import { LineLayerSpecification, SymbolLayerSpecification } from 'mapbox-gl'
import ColorTable, { ColorTableType } from '../ColorTable'
import { SOURCE_DESC } from './_source'

export function createNAVLNELines(colors: ColorTableType) {
	const LCMLIN_NAVLNE_LINE: LineLayerSpecification = {
		id: 'LCMLIN_NAVLNE_LINE',
		type: 'line',
        ...SOURCE_DESC,
		filter: ['==', ['get', 'OBJL'], 85],
		layout: { 'line-cap': 'round', 'line-join': 'round' },
		paint: { 'line-color': colors.SYTRK, 'line-width': 1.5, 'line-dasharray': [4, 4] },
	}
	const LCMLIN_NAVLNE_TEXT: SymbolLayerSpecification = {
		id: 'LCMLIN_NAVLNE_TEXT',
		type: 'symbol',
        ...SOURCE_DESC,
		filter: ['==', ['get', 'OBJL'], 85],
		layout: {
			'text-field': ['get', 'OBJNAM'],
			'text-allow-overlap': false,
			'text-font': ['Roboto Medium'],
			'text-size': 14,
		},
		paint: { 'text-color': colors.CHBLK },
	}
	return {
		lines: [LCMLIN_NAVLNE_LINE] as LineLayerSpecification[],
		symbols: [] as SymbolLayerSpecification[],
		texts: [LCMLIN_NAVLNE_TEXT] as SymbolLayerSpecification[],
	}
}

export default createNAVLNELines(ColorTable)
