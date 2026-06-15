import { SymbolLayerSpecification } from 'mapbox-gl'
import { SOURCE_DESC } from './_source'

const PCMMRK_LITVES_SYMBOL: SymbolLayerSpecification = {
	id: 'PCMMRK_LITVES_SYMBOL',
	type: 'symbol',
	...SOURCE_DESC,
	filter: ['all', ['==', ['get', 'OBJL'], 77], ['match', ['get', 'CATEGORY'], [1, 2, 3], true, false]],
	layout: {
		'icon-allow-overlap': true,
		'icon-image': [
			'case',
			['==', ['get', 'CATEGORY'], 1],
			'LITVES01',
			['==', ['get', 'CATEGORY'], 2],
			'LITVES60',
			['==', ['get', 'CATEGORY'], 3],
			'LITVES61',
			'LITVES01', // nothing matched use a default
		],
	},
	paint: {},
}

const symbols: SymbolLayerSpecification[] = [PCMMRK_LITVES_SYMBOL]

export default {
	symbols,
}
