import { SymbolLayerSpecification } from 'mapbox-gl'
import { SOURCE_DESC } from './_source'


const PCMMRK_BCNISD_SYMBOL: SymbolLayerSpecification = {
	id: 'PCMMRK_BCNISD_SYMBOL',
	type: 'symbol',
	...SOURCE_DESC,
	filter: ['all', ['==', ['get', 'OBJL'], 6], ['match', ['get', 'CATEGORY'], [1, 2, 3, 4, 5, 6, 7], true, false]],
	layout: {
		'icon-allow-overlap': true,
		'icon-image': [
			'case',
			['==', ['get', 'CATEGORY'], 1],
			'BCNGEN01',
			['==', ['get', 'CATEGORY'], 2],
			'BCNGEN03',
			['==', ['get', 'CATEGORY'], 3],
			'BCNGEN76',
			['==', ['get', 'CATEGORY'], 4],
			'BCNLTC01',
			['==', ['get', 'CATEGORY'], 5],
			'BCNSTK02',
			['==', ['get', 'CATEGORY'], 6],
			'BCNTOW76',
			['==', ['get', 'CATEGORY'], 7],
			'BCNTOW01',
			'BCNGEN01', // nothing matched use a default
		],
	},
	paint: {},
}

const symbols: SymbolLayerSpecification[] = [PCMMRK_BCNISD_SYMBOL]

export default {
	symbols,
}
