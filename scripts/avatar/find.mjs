// ai_assisted: true, human_reviewed: false
import { readFileSync } from 'node:fs'
import { resolveMotion } from '../../docs/shared/avatar/catalog.mjs'
import { entries, search } from '../../docs/shared/avatar/library-data.mjs'
const m = JSON.parse(readFileSync(new URL('../../docs/shared/avatar/catalog.json', import.meta.url)))
const query = process.argv.slice(2).join(' ').trim()
try {
  if (!query) throw Error('Provide a keyword or versioned key')
  if (/^[a-z]\d+$/i.test(query) || query.includes('@'))
    console.log(JSON.stringify(resolveMotion(m, query), null, 2))
  else {
    const rows = search(entries(m), query)
    const list = (type) => rows.filter((x) => x.type === type).map((x) => x.info)
    console.log(
      JSON.stringify(
        {
          library: m.library.path,
          clips: list('motion'),
          assets: rows
            .filter((x) => x.type === 'model' || x.type === 'gear')
            .flatMap((x) => [x.info, x.low].filter(Boolean)),
          routes: list('guide'),
          appearance: list('look'),
          references: list('ref'),
          referenceOnly: list('old').map((c) => resolveMotion(m, c.key)),
        },
        null,
        2,
      ),
    )
    if (!rows.length) process.exitCode = 1
  }
} catch (error) {
  console.error(JSON.stringify({ error: error.message }))
  process.exitCode = 2
}
