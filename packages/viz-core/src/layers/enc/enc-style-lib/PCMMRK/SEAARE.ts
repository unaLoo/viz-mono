import { SymbolLayerSpecification } from 'mapbox-gl'
import { SOURCE_DESC } from './_source'

const PCMMRK_SEAARE_SYMBOL: SymbolLayerSpecification = {
	id: 'PCMMRK_SEAARE_SYMBOL',
	type: 'symbol',
	...SOURCE_DESC,
	filter: ['==', ['get', 'OBJL'], 119],
	layout: {
		'icon-allow-overlap': true,
		'icon-image': 'TOPSHQ25',
	},
	paint: {},
}

const symbols: SymbolLayerSpecification[] = [
	PCMMRK_SEAARE_SYMBOL
]

export default {
	symbols,
}
