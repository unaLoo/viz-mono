import { FillLayerSpecification, SymbolLayerSpecification, LineLayerSpecification } from 'mapbox-gl'
import ColorTable, { ColorTableType } from '../ColorTable'
import { SOURCE_DESC } from './_source'

export function createSNDWAVLayers(colors: ColorTableType) {
	const COMARE_SADWAV_FILL_0: FillLayerSpecification = {
		id: 'COMARE_SADWAV_FILL_0',
		type: 'fill',
        ...SOURCE_DESC,
		filter: ['==', ['get', 'OBJL'], 118],
		paint: {
			'fill-pattern': 'SNDWAV01',
		},
	}

	return {
		fills: [COMARE_SADWAV_FILL_0] as FillLayerSpecification[],
		lines: [] as LineLayerSpecification[],
		symbols: [] as SymbolLayerSpecification[],
	}
}

export default createSNDWAVLayers(ColorTable)
