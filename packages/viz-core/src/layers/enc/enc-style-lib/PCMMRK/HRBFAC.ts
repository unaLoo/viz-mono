import { SymbolLayerSpecification } from 'mapbox-gl'
import { SOURCE_DESC } from './_source'


const PCMMRK_HRBFAC_SYMBOL: SymbolLayerSpecification = {
	id: 'PCMMRK_HRBFAC_SYMBOL',
	type: 'symbol',
	...SOURCE_DESC,
	filter: ['all', ['==', ['get', 'OBJL'], 64], ['match', ['get', 'CATEGORY'], [1, 2, 3, 4], true, false]],
	layout: {
		'icon-allow-overlap': true,
		'icon-image': [
			'case',
			['==', ['get', 'CATEGORY'], 1],
			'CHINFO07',
			['==', ['get', 'CATEGORY'], 2],
			'HRBFAC09',
			['==', ['get', 'CATEGORY'], 3],
			'ROLROL01',
			['==', ['get', 'CATEGORY'], 4],
			'SMCFAC02',
			'CHINFO07', // nothing matched use a default
		],
	},
	paint: {},
}

const symbols: SymbolLayerSpecification[] = [PCMMRK_HRBFAC_SYMBOL]

export default {
	symbols,
}
