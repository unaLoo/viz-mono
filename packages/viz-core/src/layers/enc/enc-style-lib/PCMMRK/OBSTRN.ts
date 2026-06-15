import { SymbolLayerSpecification } from 'mapbox-gl'
import { SOURCE_DESC } from './_source'

const PCMMRK_OBSTRN_SYMBOL: SymbolLayerSpecification = {
    id: 'PCMMRK_OBSTRN_SYMBOL',
    type: 'symbol',
    ...SOURCE_DESC,
    filter: [
        'all',
        ['==', ['get', 'OBJL'], 86],
        ['match', ['get', 'CATEGORY'], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], true, false],
    ],
    layout: {
        'icon-allow-overlap': true,
        'icon-image': [
            'case',
            ['==', ['get', 'CATEGORY'], 1],
            'ACHARE02',
            ['==', ['get', 'CATEGORY'], 2],
            // 'FLTHAZ02',
            'FOULAR01',
            ['==', ['get', 'CATEGORY'], 3],
            'FOULAR01',
            ['==', ['get', 'CATEGORY'], 4],
            'FOULGND1',
            ['==', ['get', 'CATEGORY'], 5],
            'ISODGR51',
            // 'OBSTRN01',
            ['==', ['get', 'CATEGORY'], 6],
            'OBSTRN01',
            // 'ISODGR51',
            ['==', ['get', 'CATEGORY'], 7],
            'OBSTRN03',
            ['==', ['get', 'CATEGORY'], 8],
            'OBSTRN11',
            ['==', ['get', 'CATEGORY'], 9],
            'DANGER01',
            ['==', ['get', 'CATEGORY'], 10],
            'DANGER51',
            ['==', ['get', 'CATEGORY'], 11],
            'DANGER52',
            ['==', ['get', 'CATEGORY'], 12],
            // 'DANGER53', // node: not found？？？
            'DANGER52',
            ['==', ['get', 'CATEGORY'], 13],
            'LNDARE01',
            'ACHARE02', // nothing matched use a default
        ],
    },
    paint: {
        'icon-opacity': 0.0 // temp
    },
}

const symbols: SymbolLayerSpecification[] = [PCMMRK_OBSTRN_SYMBOL]

export default {
    symbols,
}
