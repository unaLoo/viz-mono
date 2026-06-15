import { SymbolLayerSpecification } from 'mapbox-gl'
import { SOURCE_DESC } from './_source'

const PCMMRK_BCNCAR_SYMBOL: SymbolLayerSpecification = {
	id: 'PCMMRK_BCNCAR_SYMBOL',
	type: 'symbol',
	...SOURCE_DESC,
	filter: [
		'all',
		['==', ['get', 'OBJL'], 5],
		['match', ['get', 'CATEGORY'], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], true, false],
	],
	layout: {
		'icon-allow-overlap': true,
		'icon-image': [
			'case',
			['==', ['get', 'CATEGORY'], 1],
			'BCNGEN01',
			['==', ['get', 'CATEGORY'], 2],
			'BCNGEN03',
			['==', ['get', 'CATEGORY'], 3],
			'BCNGEN68',
			['==', ['get', 'CATEGORY'], 4],
			'BCNGEN69',
			['==', ['get', 'CATEGORY'], 5],
			'BCNGEN70',
			['==', ['get', 'CATEGORY'], 6],
			'BCNGEN71',
			['==', ['get', 'CATEGORY'], 7],
			'BCNLTC01',
			['==', ['get', 'CATEGORY'], 8],
			'BCNSTK02',
			['==', ['get', 'CATEGORY'], 9],
			'BCNTOW01',
			['==', ['get', 'CATEGORY'], 10],
			'BCNTOW68',
			['==', ['get', 'CATEGORY'], 11],
			'BCNTOW69',
			['==', ['get', 'CATEGORY'], 12],
			'BCNTOW70',
			['==', ['get', 'CATEGORY'], 13],
			'BCNTOW71',
			'BCNGEN01', // nothing matched use a default
		],
	},
	paint: {},
}

const symbols: SymbolLayerSpecification[] = [PCMMRK_BCNCAR_SYMBOL]

export default {
	symbols,
}
