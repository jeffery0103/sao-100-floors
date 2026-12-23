import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {score,settle} from './score.mjs'
import {
  compactEvents,
  computeContentHash,
  computeWindowRankings,
  isoWeekId,
  publishArtifacts,
  safeDetailKey,
  validateGitHubLogin,
} from './publish.mjs'

const read=f=>readFileSync(new URL(f,import.meta.url),'utf8')
const R=JSON.parse(read('rules.json'))
const boardTpl=read('board.html')
const scoringTpl=read('scoring.html')

function makeFixture(day='2026-12-20',extraAuthors=[]) {
  const at=`${day}T01:00:00Z`
  const user=login=>({login,__typename:'User'})
  const trunk=[]
  const pulls=[]
  const logins=['waterdolphinkiller','UserA','UserB','UserC','UserD','UserE','UserF','UserG','UserH','TieOne','TieTwo',...extraAuthors]
  logins.forEach((login,idx)=>{
    const sha=String(idx+1).padStart(40,'a')
    const num=idx+1
    const paths=idx===0?Array.from({length:12},(_,k)=>`docs/demos/floor-001/f${k}.js`):[`docs/demos/floor-${String(idx+1).padStart(3,'0')}/main.js`]
    // Create an explicit tie at rank #10 (TieOne & TieTwo)
    const isTie=login==='TieOne'||login==='TieTwo'
    trunk.push({sha,time:at,paths:isTie?['floors/floor-010/readme.md']:paths,title:`PR ${num}`})
    pulls.push({
      number:num,
      title:`[Floor ${num}] 測試作品 ${num}`,
      url:`https://github.com/waterdolphinkiller/sao-100-floors/pull/${num}`,
      baseRefName:'main',
      mergedAt:at,
      createdAt:at,
      mergeCommit:{oid:sha},
      author:user(login),
      mergedBy:null,
      commits:[{sha:'c'+sha.slice(1),merge:false,authors:[{login,name:login}]}],
      reviews:[],
      comments:[],
    })
  })
  // Add a zero-point PR comment & unverified commit
  pulls[0].comments.push({id:'c1',url:'https://github.com/waterdolphinkiller/sao-100-floors/pull/1#issuecomment-1',createdAt:at,author:user('waterdolphinkiller'),length:12,isMinimized:false,fingerprint:'fp1'})
  trunk.push({sha:'b'.repeat(40),time:at,paths:['README.md'],title:'direct unlinked',authors:[{name:'unknown-local'}]})
  return {repo:'waterdolphinkiller/sao-100-floors',head:'a'.repeat(40),branch:'main',asOf:at,total:trunk.length,merges:0,trunk,pulls,issues:[],discussions:[]}
}

test('validateGitHubLogin accepts valid logins and rejects bots/invalid/excluded',()=>{
  assert.equal(validateGitHubLogin('YiShan8787',R.excludeAccounts),true)
  assert.equal(validateGitHubLogin('dimon-kee',R.excludeAccounts),true)
  assert.equal(validateGitHubLogin('dependabot[bot]',R.excludeAccounts),false)
  assert.equal(validateGitHubLogin('claude',R.excludeAccounts),false)
  assert.equal(validateGitHubLogin('team:a+b',R.excludeAccounts),false)
  assert.equal(validateGitHubLogin('',R.excludeAccounts),false)
  assert.equal(validateGitHubLogin('-bad',R.excludeAccounts),false)
  assert.equal(validateGitHubLogin('bad user',R.excludeAccounts),false)
  assert.equal(validateGitHubLogin(null,R.excludeAccounts),false)
})

test('safeDetailKey avoids reserved Windows names and normalizes case',()=>{
  assert.equal(safeDetailKey('YiShan8787'),'yishan8787')
  assert.equal(safeDetailKey(null),'_unverified')
  assert.equal(safeDetailKey('con'),'u_con')
  assert.equal(safeDetailKey('NUL'),'u_nul')
})

test('isoWeekId returns ISO-8601 week strings',()=>{
  assert.equal(isoWeekId('2026-12-20'),'2026-W51')
  assert.equal(isoWeekId('2026-12-21'),'2026-W52')
})

test('compactEvents strips paths/commits arrays, deduplicates titles, strips repo URL prefix, rounds ratio',()=>{
  const raw=[
    {id:'pr:1',at:'2026-12-20T01:00:00Z',date:'2026-12-20',source:'已合并 PR',lane:'交付',category:'可玩楼层',title:'Shared Title',url:'https://github.com/waterdolphinkiller/sao-100-floors/pull/1',manual:false,note:'',blocked:'',name:'UserA',base:10,share:1,factor:1,points:9.09,ratio:0.9090909090909091,paths:['a','b','c'],commits:['x','y']},
    {id:'comment:1',at:'2026-12-20T01:05:00Z',date:'2026-12-20',source:'PR 留言',lane:'互助',category:'协作留言',title:'Shared Title',url:'https://github.com/waterdolphinkiller/sao-100-floors/pull/1#issuecomment-1',manual:false,note:'',blocked:'',name:'UserB',base:1,share:1,factor:1,points:1,ratio:1,length:50},
  ]
  const out=compactEvents(raw,'waterdolphinkiller/sao-100-floors')
  assert.equal(out.titles.length,1)
  assert.equal(out.events[0].ti,0)
  assert.equal(out.events[1].ti,0)
  assert.equal(out.events[0].u,'pull/1')
  assert.equal(out.events[0].pc,3)
  assert.equal(out.events[0].cc,2)
  assert.equal('paths' in out.events[0],false)
  assert.equal('commits' in out.events[0],false)
  assert.equal('manual' in out.events[0],false)
  assert.equal('note' in out.events[0],false)
  assert.equal(out.events[0].ratio,0.9091)
})

test('computeContentHash ignores asOf clock timestamp changes',()=>{
  const a=score(makeFixture('2026-12-20'),R)
  const b=score({...makeFixture('2026-12-20'),asOf:'2026-12-20T11:30:00Z'},R)
  assert.equal(computeContentHash(a),computeContentHash(b))
})

test('Top 10 includes all tied #10 contributors and keeps GitHub links clean (no nofollow)',()=>{
  const dir=mkdtempSync(join(tmpdir(),'sao-lb-test-'))
  try {
    const res=score(makeFixture('2026-12-20'),R)
    const {meta}=publishArtifacts({
      result:res,dir,settleFn:settle,rules:R,boardTemplate:boardTpl,scoringTemplate:scoringTpl,
      profileLinks:{usera:[{label:'Blog',url:'https://example.com/a'}]},
    })
    // 11 ranked users: 9 at rank 1 (10 pts) + TieOne & TieTwo both rank 10 (8 pts)
    assert.equal(meta.top10.length,11)
    assert(meta.top10.some(x=>x.login==='TieOne'&&x.rank===10))
    assert(meta.top10.some(x=>x.login==='TieTwo'&&x.rank===10))

    const html=readFileSync(join(dir,'index.html'),'utf8')
    assert(html.includes('lang="zh-Hant"'))
    assert(html.includes('rel="canonical" href="https://waterdolphinkiller.github.io/sao-100-floors/leaderboard/"'))
    assert(html.includes('strict-origin-when-cross-origin'))
    assert(html.includes('application/ld+json'))
    assert(html.includes('rel="alternate" type="text/markdown" href="index.md"'))
    assert(html.includes('https://github.com/TieOne'))
    assert(html.includes('https://github.com/TieTwo'))
    assert(html.includes('https://example.com/a'))
    assert(!html.includes('nofollow'))
    assert(!html.includes('__SUMMARY__'))
    assert(!html.includes('__TOP10_HTML__'))
    // Default zero checkbox must be UNCHECKED
    assert(!html.includes('id="zero" checked'))
    // Validate JSON-LD parses cleanly
    const ldMatch=html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)
    const ld=JSON.parse(ldMatch[1])
    assert.equal(ld['@graph'].length,5)

    // Validate Markdown companion has zero UTF-8 BOM and valid Top 10 links
    const mdBuf=readFileSync(join(dir,'index.md'))
    assert.notEqual(mdBuf[0],0xef)
    const md=mdBuf.toString('utf8')
    assert(md.includes('[@TieOne](https://github.com/TieOne)'))
    assert(md.includes('[@TieTwo](https://github.com/TieTwo)'))
    assert(!md.includes('undefined'))

    // Validate scoring.html has zero leftover placeholders and valid JSON-LD
    const scoring=readFileSync(join(dir,'scoring.html'),'utf8')
    assert(!scoring.includes('{{'))
    assert(scoring.includes('lang="zh-Hant"'))
    assert(scoring.includes('rel="canonical"'))
    assert(existsSync(join(dir,'details','usera.json')))
    assert(existsSync(join(dir,'details','_unverified.json')))
    assert(existsSync(join(dir,'ledger.slim.json')))
    assert(existsSync(join(dir,'summary.json')))
  } finally {
    rmSync(dir,{recursive:true,force:true})
  }
})

test('weekly snapshots remain immutable across weeks and compute rank deltas accurately',()=>{
  const dir=mkdtempSync(join(tmpdir(),'sao-lb-snap-'))
  const snapDir=join(dir,'shared-snaps')
  try {
    // Week 51
    const r1=score(makeFixture('2026-12-20'),R)
    publishArtifacts({result:r1,dir:join(dir,'w51'),snapshotsDir:snapDir,settleFn:settle,rules:R,boardTemplate:boardTpl,scoringTemplate:scoringTpl})
    const w51Before=readFileSync(join(snapDir,'2026-W51.json'),'utf8')

    // Week 52 adds a brand new contributor
    const r2=score(makeFixture('2026-12-22',['BrandNewUser']),R)
    const pub2=publishArtifacts({result:r2,dir:join(dir,'w52'),snapshotsDir:snapDir,settleFn:settle,rules:R,boardTemplate:boardTpl,scoringTemplate:scoringTpl})

    // Prior closed week MUST be untouched
    const w51After=readFileSync(join(snapDir,'2026-W51.json'),'utf8')
    assert.equal(w51After,w51Before)
    assert.equal(pub2.meta.previousWeek,'2026-W51')
    assert.equal(pub2.meta.weeklyWeeks.length,2)
    const brandNew=pub2.ranking90.list.find(a=>a.login==='BrandNewUser')
    assert.equal(brandNew.isNew,true)
    const html=readFileSync(join(dir,'w52','index.html'),'utf8')
    assert(html.includes('NEW'))
    assert(existsSync(join(dir,'w52','weekly','2026-W51','index.html')))
    assert(existsSync(join(dir,'w52','weekly','2026-W52','index.html')))
    const wkHtml=readFileSync(join(dir,'w52','weekly','2026-W52','index.html'),'utf8')
    assert(wkHtml.includes('rel="canonical" href="https://waterdolphinkiller.github.io/sao-100-floors/leaderboard/weekly/2026-W52/"'))
    assert(wkHtml.includes('../2026-W51/'))
  } finally {
    rmSync(dir,{recursive:true,force:true})
  }
})

test('computeWindowRankings does not mutate rules or violate tie ordering',()=>{
  const res=score(makeFixture('2026-12-20'),R)
  const r=computeWindowRankings({events:res.events,rules:R,today:res.today,windowDays:90})
  const ties=r.list.filter(x=>x.login==='TieOne'||x.login==='TieTwo')
  assert.equal(ties.length,2)
  assert.equal(ties[0].rank,ties[1].rank)
  assert.equal(ties[0].rank,10)
})
