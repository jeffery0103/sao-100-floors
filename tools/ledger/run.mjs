import {existsSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {collect} from './collect.mjs'
import {score,settle} from './score.mjs'
import {loadProfileLinks,publishArtifacts} from './publish.mjs'

const source=file=>readFileSync(new URL(file,import.meta.url),'utf8')
const rules=JSON.parse(source('rules.json'))
const repo='waterdolphinkiller/sao-100-floors'

function parseArgs(argv) {
  const opts={
    dir:'ledger-report',
    input:'',
    docs:'docs',
    snapshots:'',
    links:fileURLToPath(new URL('links.json',import.meta.url)),
    updateCurrentWeek:true,
    fullLedger:false,
  }
  const positional=[]
  for(let i=0;i<argv.length;i++) {
    const a=argv[i]
    if(a==='--docs') opts.docs=argv[++i]
    else if(a==='--snapshots') opts.snapshots=argv[++i]
    else if(a==='--links') opts.links=argv[++i]
    else if(a==='--no-update-current-week') opts.updateCurrentWeek=false
    else if(a==='--full-ledger') opts.fullLedger=true
    else positional.push(a)
  }
  if(positional[0]) opts.dir=positional[0]
  if(positional[1]) opts.input=positional[1]
  return opts
}

const opts=parseArgs(process.argv.slice(2))
const data=opts.input?JSON.parse(readFileSync(opts.input,'utf8')):await collect(repo,'HEAD')
if(data.repo!==repo) throw Error('倉庫不匹配')

const result=score(data,rules)
const prevMetaFile=join(opts.dir,'meta.json')
const previousMeta=existsSync(prevMetaFile)?JSON.parse(readFileSync(prevMetaFile,'utf8')):null
const profileLinks=loadProfileLinks(opts.links)

const {meta}=publishArtifacts({
  result,
  dir:opts.dir,
  settleFn:settle,
  rules,
  boardTemplate:source('board.html'),
  scoringTemplate:source('scoring.html'),
  docsDir:opts.docs,
  snapshotsDir:opts.snapshots,
  profileLinks,
  previousMeta,
  updateCurrentWeek:opts.updateCurrentWeek,
  fullLedger:opts.fullLedger,
})

console.log(result.stats,result.warnings,{
  contentHash:meta.contentHash,
  contentLastMod:meta.contentLastMod,
  currentWeek:meta.currentWeek,
  snapshotChanged:meta.snapshotChanged,
  top10Count:meta.top10.length,
})
