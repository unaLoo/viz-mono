import { SymbolLayerSpecification } from 'mapbox-gl'
import { SOURCE_DESC } from './_source'

const PCMMRK_BUISGL_SYMBOL: SymbolLayerSpecification = {
	id: 'PCMMRK_BUISGL_SYMBOL',
	type: 'symbol',
	...SOURCE_DESC,
	filter: [
		'all',
		['==', ['get', 'OBJL'], 12],
		['match', ['get', 'CATEGORY'], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], true, false],
	],
	layout: {
		'icon-allow-overlap': true,
		'icon-image': [
			'case',
			['==', ['get', 'CATEGORY'], 1],
			'BUIREL01',
			['==', ['get', 'CATEGORY'], 2],
			'BUIREL04',
			['==', ['get', 'CATEGORY'], 3],
			'BUIREL05',
			['==', ['get', 'CATEGORY'], 4],
			'BUIREL13',
			['==', ['get', 'CATEGORY'], 5],
			'BUIREL14',
			['==', ['get', 'CATEGORY'], 6],
			'BUIREL15',
			['==', ['get', 'CATEGORY'], 7],
			'BUISGL01',
			['==', ['get', 'CATEGORY'], 8],
			'BUISGL11',
			['==', ['get', 'CATEGORY'], 9],
			'POSGEN03',
			['==', ['get', 'CATEGORY'], 10],
			'TNKCON02',
			['==', ['get', 'CATEGORY'], 11],
			'TNKCON12',
			'BUIREL01', // nothing matched use a default
		],
	},
	paint: {},
}

const symbols: SymbolLayerSpecification[] = [PCMMRK_BUISGL_SYMBOL]

export default {
	symbols,
}
