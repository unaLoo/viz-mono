import type { LayerStore, LayerEntry } from './LayerStore'

const EYE_ON  = `<svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M1 8s3-5 7-5 7 5 7 5-3 5-7 5-7-5-7-5z" stroke="currentColor" stroke-width="1.4"/><circle cx="8" cy="8" r="2" fill="currentColor"/></svg>`
const EYE_OFF = `<svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M1 8s3-5 7-5 7 5 7 5-3 5-7 5-7-5-7-5z" stroke="currentColor" stroke-width="1.4" opacity="0.35"/><line x1="3" y1="3" x2="13" y2="13" stroke="currentColor" stroke-width="1.4"/></svg>`
const CLOSE   = `<svg width="12" height="12" viewBox="0 0 12 12" fill="none"><line x1="2" y1="2" x2="10" y2="10" stroke="currentColor" stroke-width="1.4"/><line x1="10" y1="2" x2="2" y2="10" stroke="currentColor" stroke-width="1.4"/></svg>`
const DRAG    = `⠿`

export class Sidebar {
  private _el: HTMLElement
  private _store: LayerStore
  private _onRemove: (id: string) => void

  constructor(
    el: HTMLElement,
    store: LayerStore,
    onRemove: (id: string) => void,
  ) {
    this._el = el
    this._store = store
    this._onRemove = onRemove
  }

  render() {
    const { layers, activeId } = this._store
    this._el.innerHTML = ''

    if (layers.length === 0) {
      this._el.innerHTML = `<p style="padding:16px 14px;font-size:11px;color:var(--text-sec)">暂无图层，在下方输入 URL 添加</p>`
      return
    }

    // 倒序展示（最新在上）
    ;[...layers].reverse().forEach(entry => {
      this._el.appendChild(this._buildItem(entry, activeId === entry.id))
    })
  }

  private _buildItem(entry: LayerEntry, isActive: boolean): HTMLElement {
    const item = document.createElement('div')
    item.className = `layer-item${isActive ? ' active' : ''}`
    item.dataset['id'] = entry.id
    item.innerHTML = `
      <span class="layer-drag-handle" title="拖拽排序">${DRAG}</span>
      <button class="layer-visibility${entry.visible ? '' : ' hidden'}" title="${entry.visible ? '隐藏' : '显示'}">
        ${entry.visible ? EYE_ON : EYE_OFF}
      </button>
      <span class="layer-name" title="${entry.name}">${entry.name}</span>
      <span class="layer-type-badge">${entry.type}</span>
      <button class="layer-remove" title="移除图层">${CLOSE}</button>
    `

    // 点击条目 → 激活
    item.addEventListener('click', (e) => {
      const target = e.target as HTMLElement
      if (target.closest('.layer-visibility') || target.closest('.layer-remove')) return
      this._store.setActive(entry.id)
    })

    // 可见性切换
    item.querySelector('.layer-visibility')!.addEventListener('click', (e) => {
      e.stopPropagation()
      this._store.setVisible(entry.id, !entry.visible)
    })

    // 移除
    item.querySelector('.layer-remove')!.addEventListener('click', (e) => {
      e.stopPropagation()
      this._onRemove(entry.id)
    })

    return item
  }
}
