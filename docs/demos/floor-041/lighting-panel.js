import {defaults} from './lighting.js'

export function lightingPanel(en, resetControls, update) {
  const open = document.querySelector('#lighting-open')
  const panel = document.querySelector('#lighting-panel')
  const title = en ? 'Lighting' : '光影設定'
  open.textContent = title
  open.title = title + ' (O)'
  panel.innerHTML = `
    <div><strong id="lighting-title">${title}</strong>
      <button popovertarget="lighting-panel" popovertargetaction="hide" aria-label="${en?'Close':'關閉'}">×</button>
    </div>
    <label>${en?'Near shadow coverage':'近景陰影範圍'}
      <select id="shadow-span">
        <option value="0">${en?'Auto (112 m)':'自動（112 m）'}</option>
        <option value="126">126 × 126 m</option>
        <option value="240">240 × 240 m</option>
        <option value="480">480 × 480 m</option>
        <option value="720">720 × 720 m</option>
      </select>
    </label>
    <p>${en?'Wider coverage reduces fine shadow detail.':'全城陰影固定涵蓋 720 公尺。近景範圍越大，陰影越粗。'}</p>
    <fieldset></fieldset>
    <div><small></small><button id="lighting-reset">${en?'Reset all':'還原預設'}</button></div>`
  const select = panel.querySelector('select')
  select.onchange = () => update({span:Number(select.value)})
  const fields = panel.querySelector('fieldset')
  const sliders = []
  for (const [key,zh,label,min,max,step] of [
    ['exposure','曝光','Exposure',.25,1.5,.01],
    ['contact','接觸陰影','Contact shadows',0,2,.05],
    ['clouds','雲影強度','Cloud shadows',0,.9,.01],
    ['direct','直射光','Sunlight',0,7,.05],
    ['fill','環境補光','Ambient fill',0,1.5,.01],
    ['haze','霧氣濃度','Haze',0,3,.05],
    ['saturation','飽和度','Saturation',0,1.5,.05],
    ['contrast','對比','Contrast',0,2,.05],
  ]) {
    const row = document.createElement('label')
    row.innerHTML = `${en?label:zh}<output></output><input type="range" id="lighting-${key}" min="${min}" max="${max}" step="${step}">`
    fields.append(row)
    const slider = row.querySelector('input')
    const display = row.querySelector('output')
    function show(value) {
      slider.value = value
      display.value = value.toFixed(2)
    }
    show(defaults[key])
    sliders.push(()=>show(defaults[key]))
    slider.oninput = () => {
      const value = slider.valueAsNumber
      display.value = value.toFixed(2)
      update({[key]:value})
    }
  }
  panel.querySelector('#lighting-reset').onclick = () => {
    select.value = defaults.span
    for (const reset of sliders) reset()
    update(defaults)
  }
  panel.ontoggle = () => {
    const active = panel.matches(':popover-open')
    open.classList.toggle('on',active)
    if (active) resetControls()
  }
  function setDusk(on) {
    fields.disabled = on
    panel.querySelector('small').textContent = on
      ? (en?'Switch to day to adjust':'切回白晝可調整光色')
      : (en?'Live preview':'即時預覽')
  }
  setDusk(false)
  open.disabled = false
  return {setDusk, toggle: () => panel.togglePopover(), show: () => panel.showPopover()}
}
