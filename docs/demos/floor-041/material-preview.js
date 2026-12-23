import { englishUI } from './options.js'
import { surveys } from './places.js'

// Preview controls keep the same base colour and camera for each comparison.
export function materialPreview({ ground, roughStone, bounce, openSurvey }) {
  const comparisons = new Map()
  const bar = document.createElement('nav')
  bar.id = 'material-preview'
  bar.setAttribute('aria-label', englishUI ? 'Material comparison' : '材質比較')
  document.querySelector('header').append(bar)
  const closeup = document.createElement('button')
  closeup.textContent = englishUI ? 'Paving' : '地磚近景'
  closeup.onclick = () => {
    openSurvey(surveys.length - 1)
  }
  bar.append(closeup)
  function compare(key, label, apply) {
    const button = document.createElement('button')
    button.textContent = key + ' ' + label
    button.setAttribute('aria-pressed', 'true')
    button.classList.add('on')
    button.onclick = () => {
      const enabled = button.classList.toggle('on')
      button.setAttribute('aria-pressed', String(enabled))
      apply(enabled)
    }
    comparisons.set('Key' + key, button)
    bar.append(button)
  }
  compare('B', englishUI ? 'Normals' : '凹凸', on => { ground.material.normalScale.setScalar(+on) })
  compare('T', englishUI ? 'Roughness' : '粗糙度', on => { roughStone.value = +on })
  compare('G', englishUI ? 'Bounce' : '反彈光', on => { bounce.value = +on })
  return comparisons
}
