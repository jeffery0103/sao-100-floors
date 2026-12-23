const query = new URLSearchParams(location.search)
// The coast opens at night. Use ?light=day or ?light=dusk for the other hours.
export const requestedHour = {day:0, dusk:1}[query.get('light')] ?? 2
export const debug = query.has('debug') && query.get('debug') !== '0'
export const englishUI = query.get('lang') === 'en'
export const requestedView = query.get('view')
export const statsRequested = location.hash === '#stats'
export const settingsRequested = () => location.hash === '#settings'
export const requestedCat = query.get('cat')
export const destination = query.get('stop')
export const directLink = [requestedView, requestedCat, destination].some(value => value !== null)
export const startup = debug ? query.get('startup') : null

export function linkOptions(includeDestination = false) {
  const options = new URLSearchParams()
  if (englishUI) options.set('lang', 'en')
  if (debug) options.set('debug', '1')
  if (includeDestination) {
    for (const key of ['cat', 'view', 'stop']) {
      if (query.has(key)) options.set(key, query.get(key))
    }
  }
  return options
}
