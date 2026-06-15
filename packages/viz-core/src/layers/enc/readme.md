# enc 集成

S-57 海图共分6个尺度， 大致对应如下区间
```txt
name : Overview | General | Cosatal | Approach | Harbour | Berthing
level:     1    |    2    |    3    |    4     |    5    |    6
zoom :  [0, 5]  |  [5-8]  |  [8-11] |  [11-13] | [13-16] | [16-18+]
```

```ts
import { EncOverlayCustomLayer } from './enc';

const encOverlay = new EncOverlayCustomLayer({
  theme: 'DAY_BRIGHT',
  showLand: true,
  showSoundings: true,
  encLevel: 1, // 内部基于尺度字典，决定不同图层的 minzoom/maxzoom
  sourceBaseUrl: 'https://localhost:3000/mbtiles',
  iconBaseUrl: 'https://localhost:3000/static/all',
});

map.addLayer(encOverlay);
```