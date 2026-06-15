import { LineLayerSpecification } from 'mapbox-gl'
import ColorTable, { ColorTableType } from '../ColorTable'
import { SOURCE_DESC } from './_source'

export function createSNDWAVLines(colors: ColorTableType) {
	const LCMLIN_SNDWAV_LINE: LineLayerSpecification = {
		id: 'LCMLIN_SNDWAV_LINE',
		type: 'line',
        ...SOURCE_DESC,
		filter: ['==', ['get', 'OBJL'], 118],
		layout: { 'line-cap': 'round', 'line-join': 'round' },
		paint: { 'line-color': colors.CHGRD, 'line-width': 2, 'line-dasharray': [4, 4] },
	}
	return { lines: [LCMLIN_SNDWAV_LINE] as LineLayerSpecification[] }
}

export default createSNDWAVLines(ColorTable)
