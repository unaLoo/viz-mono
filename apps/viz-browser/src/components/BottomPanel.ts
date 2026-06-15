import type { LayerStore } from './LayerStore'
import type { ScreenSpaceFlowStyle } from '@viz/schema'

/**
 * 底部面板：三个 Tab 的切换、URL 加载输入、样式编辑、SDK 代码展示
 */
export class BottomPanel {
  private _store: LayerStore
  private _onLoad: (url: string) => Promise<void>

  // DOM refs
  private _inputUrl   = document.getElementById('input-url')    as HTMLInputElement
  private _btnLoad    = document.getElementById('btn-load')      as HTMLButtonElement
  private _hint       = document.getElementById('load-hint')     as HTMLElement
  private _styleEl    = document.getElementById('style-editor')  as HTMLElement
  private _codeLabel  = document.getElementById('code-label')    as HTMLElement
  private _codeBlock  = document.getElementById('code-block')    as HTMLElement

  constructor(store: LayerStore, onLoad: (url: string) => Promise<void>) {
    this._store  = store
    this._onLoad = onLoad
    this._initTabs()
    this._initLoad()
  }

  // ---- Tab 切换 ----
  private _initTabs() {
    document.querySelectorAll('#tab-bar .tab').forEach(btn => {
      btn.addEventListener('click', () => {
        const tab = (btn as HTMLElement).dataset['tab']!
        document.querySelectorAll('#tab-bar .tab').forEach(b => b.classList.remove('active'))
        document.querySelectorAll('#tab-content .tab-pane').forEach(p => p.classList.remove('active'))
        btn.classList.add('active')
        document.querySelector(`.tab-pane[data-tab="${tab}"]`)?.classList.add('active')
      })
    })
  }

  // ---- URL 加载 ----
  private _initLoad() {
    this._btnLoad.addEventListener('click', () => this._handleLoad())
    this._inputUrl.addEventListener('keydown', e => {
      if (e.key === 'Enter') this._handleLoad()
    })
  }

  private async _handleLoad() {
    const url = this._inputUrl.value.trim()
    if (!url) return

    this._btnLoad.disabled = true
    this._setHint('加载中…', '')
    try {
      await this._onLoad(url)
      this._setHint('加载成功', 'success')
      this._inputUrl.value = ''
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      this._setHint(msg, 'error')
    } finally {
      this._btnLoad.disabled = false
    }
  }

  private _setHint(text: string, type: '' | 'success' | 'error') {
    this._hint.textContent = text
    this._hint.className = `hint${type ? ' ' + type : ''}`
  }

  // ---- 渲染样式编辑器 & SDK 代码（在 store 变化时调用）----
  renderActive() {
    const entry = this._store.active
    if (!entry) {
      this._styleEl.innerHTML = `<p class="placeholder-text">选中图层后，此处显示可调参数</p>`
      this._codeLabel.textContent = '当前图层：—'
      this._codeBlock.innerHTML = `<code>// 选中图层后，此处显示接入代码</code>`
      return
    }

    // SDK 代码 Tab
    this._codeLabel.textContent = `当前图层：${entry.name}`
    this._codeBlock.innerHTML = `<code>${this._buildCode(entry.descUrl)}</code>`

    // 样式编辑器 Tab（按 type 分发）
    if (entry.type === 'SCREEN_FLOW') {
      this._renderScreenFlowStyle(entry.desc.style as ScreenSpaceFlowStyle)
    } else {
      this._styleEl.innerHTML = `<p class="placeholder-text">${entry.type} 的样式编辑器即将上线</p>`
    }
  }

  private _buildCode(descUrl: string): string {
    return [
      `import { fromDescription } from '@viz/core'`,
      ``,
      `const layer = await fromDescription('${descUrl}')`,
      `map.addLayer(layer)`,
    ].join('\n')
  }

  private _renderScreenFlowStyle(style: ScreenSpaceFlowStyle) {
    const fields: Array<{ key: keyof ScreenSpaceFlowStyle; label: string; min: number; max: number; step: number }> = [
      { key: 'particleNum',    label: 'particleNum',    min: 1024,  max: 262144, step: 1024 },
      { key: 'velocityFactor', label: 'velocityFactor', min: 0.1,   max: 50,     step: 0.1  },
      { key: 'aaWidth',        label: 'aaWidth',        min: 0.5,   max: 5,      step: 0.1  },
      { key: 'fillWidth',      label: 'fillWidth',      min: 0.5,   max: 10,     step: 0.1  },
      { key: 'fadeFactor',     label: 'fadeFactor',     min: 0.8,   max: 0.999,  step: 0.001},
      { key: 'framePerStep',   label: 'framePerStep',   min: 1,     max: 600,    step: 1    },
    ]

    this._styleEl.innerHTML = fields.map(f => `
      <div class="style-field">
        <label>${f.label}</label>
        <input type="range"  id="sf-${f.key}" min="${f.min}" max="${f.max}" step="${f.step}" value="${style[f.key] ?? 0}" />
        <input type="number" id="sn-${f.key}" min="${f.min}" max="${f.max}" step="${f.step}" value="${style[f.key] ?? 0}" />
      </div>
    `).join('')

    // 联动 range ↔ number，并触发 setStyle
    fields.forEach(f => {
      const range  = document.getElementById(`sf-${f.key}`) as HTMLInputElement
      const number = document.getElementById(`sn-${f.key}`) as HTMLInputElement

      const sync = (val: string, source: 'range' | 'number') => {
        const n = parseFloat(val)
        if (isNaN(n)) return
        if (source === 'range')  number.value = val
        if (source === 'number') range.value  = val
        // 透传给图层实例（如果图层支持动态更新）
        const entry = this._store.active
        if (entry && 'setStyle' in entry.mapLayer) {
          ;(entry.mapLayer as any).setStyle({ [f.key]: n })
        }
        // 同步到 desc.style，保证 SDK 代码刷新时值是最新的
        ;(entry?.desc.style as any)[f.key] = n
      }

      range.addEventListener('input',  () => sync(range.value,  'range'))
      number.addEventListener('input', () => sync(number.value, 'number'))
    })
  }
}
