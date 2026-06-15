import { SymbolLayerSpecification } from 'mapbox-gl'
import { SOURCE_DESC } from './_source'

const PCMMRK_RDOCAL_SYMBOL: SymbolLayerSpecification = {
	id: 'PCMMRK_RDOCAL_SYMBOL',
	type: 'symbol',
	...SOURCE_DESC,
	filter: ['all', ['==', ['get', 'OBJL'], 104], ['match', ['get', 'CATEGORY'], [1, 2, 3], true, false]],
	layout: {
		'icon-allow-overlap': true,
		'icon-image': [
			'case',
			['==', ['get', 'CATEGORY'], 1],
			'RCLDEF01',
			['==', ['get', 'CATEGORY'], 2],
			'RDOCAL02',
			['==', ['get', 'CATEGORY'], 3],
			'RDOCAL03',
			'RCLDEF01',
		],
		'icon-rotate': [
			'case',
			['==', ['get', 'CATEGORY'], 1],
			['get', 'VAL1'],
			['==', ['get', 'CATEGORY'], 2],
			['get', 'VAL1'],
			['==', ['get', 'CATEGORY'], 3],
			['get', 'VAL1'],
			0,
		],
	},
	paint: {},
}

const symbols: SymbolLayerSpecification[] = [PCMMRK_RDOCAL_SYMBOL]

export default {
	symbols,
}
