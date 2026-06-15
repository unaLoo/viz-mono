import { SymbolLayerSpecification } from 'mapbox-gl'
import { SOURCE_DESC } from './_source'

const PCMMRK_MORFAC_SYMBOL: SymbolLayerSpecification = {
	id: 'PCMMRK_MORFAC_SYMBOL',
	type: 'symbol',
	...SOURCE_DESC,
	filter: ['all', ['==', ['get', 'OBJL'], 84], ['match', ['get', 'CATEGORY'], [1, 2, 3, 4, 5, 6], true, false]],
	layout: {
		'icon-allow-overlap': true,
		'icon-image': [
			'case',
			['==', ['get', 'CATEGORY'], 1],
			'BOYMOR01',
			['==', ['get', 'CATEGORY'], 2],
			'BOYMOR03',
			['==', ['get', 'CATEGORY'], 3],
			'BOYMOR11',
			['==', ['get', 'CATEGORY'], 4],
			'MORFAC03',
			['==', ['get', 'CATEGORY'], 5],
			'MORFAC04',
			['==', ['get', 'CATEGORY'], 6],
			'PILPNT02',
			'BOYMOR01', // nothing matched use a default
		],
	},
	paint: {},
}

const symbols: SymbolLayerSpecification[] = [PCMMRK_MORFAC_SYMBOL]

export default {
	symbols,
}
