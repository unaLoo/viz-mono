import { SymbolLayerSpecification } from 'mapbox-gl'
import { SOURCE_DESC } from './_source'

const PCMMRK_LITFLT_SYMBOL: SymbolLayerSpecification = {
	id: 'PCMMRK_LITFLT_SYMBOL',
	type: 'symbol',
	...SOURCE_DESC,
	filter: ['all', ['==', ['get', 'OBJL'], 76], ['match', ['get', 'CATEGORY'], [1, 2, 3], true, false]],
	layout: {
		'icon-allow-overlap': true,
		'icon-image': [
			'case',
			['==', ['get', 'CATEGORY'], 1],
			'LITFLT01',
			['==', ['get', 'CATEGORY'], 2],
			'LITFLT10',
			['==', ['get', 'CATEGORY'], 3],
			'LITFLT61',
			'LITFLT01', // nothing matched use a default
		],
	},
	paint: {},
}

const symbols: SymbolLayerSpecification[] = [PCMMRK_LITFLT_SYMBOL]

export default {
	symbols,
}
