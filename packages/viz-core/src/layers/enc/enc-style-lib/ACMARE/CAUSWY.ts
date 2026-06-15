import { FillLayerSpecification, SymbolLayerSpecification, LineLayerSpecification } from 'mapbox-gl'
import ColorTable, { ColorTableType } from '../ColorTable'
import { SOURCE_DESC } from './_source'

export function createCAUSWYLayers(colors: ColorTableType) {
	const COMARE_CAUSWY_FILL_0: FillLayerSpecification = {
		id: 'CAUSWY_case-fill_5',
		type: 'fill',
        ...SOURCE_DESC,
		filter: ['==', ['get', 'OBJL'], 26],
		paint: {
			'fill-color': [
				'case',
				['==', ['get', 'FillType'], 1],
				colors.DEPIT,
				['==', ['get', 'FillType'], 2],
				colors.CHBRN,
				'rgba(0,0,0,0)',
			],
		},
	}

	return {
		fills: [COMARE_CAUSWY_FILL_0] as FillLayerSpecification[],
	}
}

export default createCAUSWYLayers(ColorTable)
