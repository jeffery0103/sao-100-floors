import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'

export const SITE_BASE='https://waterdolphinkiller.github.io/sao-100-floors'
export const BOARD_URL=SITE_BASE+'/leaderboard/'
export const SCORING_URL=BOARD_URL+'scoring.html'
export const WEEKLY_URL=BOARD_URL+'weekly/'
export const OG_IMAGE_URL=SITE_BASE+'/og-image.jpg'
export const REPO_OWNER='waterdolphinkiller'
export const LANE_KEYS=['交付','评审','维护','互助']

export const LANE_LABELS={
  '交付':'交付',
  '评审':'評審',
  '维护':'維護',
  '互助':'互助',
}

export const CATEGORY_LABELS={
  '共用系统':'共用系統',
  '可玩楼层':'可玩樓層',
  '世界与叙事':'世界與敘事',
  '美术与音频':'美術與音訊',
  '测试与工具':'測試與工具',
  '站点与文档':'站點與文件',
  '正式评审':'正式評審',
  '简短评审':'簡短評審',
  '简短意见':'簡短意見',
  '不计评审':'不計評審',
  '合并维护':'合併維護',
  '结案维护':'結案維護',
  '问题报告':'問題報告',
  '采纳解答':'採納解答',
  '协作留言':'協作留言',
  '简短留言':'簡短留言',
  '作者回复或折叠':'作者回覆或摺疊',
  '楼层认领':'樓層認領',
  '提案与问题':'提案與問題',
  '发起讨论':'發起討論',
  '已结案待复核':'已結案待複核',
  '待合并':'待合併',
  '未合并':'未合併',
  '草稿':'草稿',
  '自动产物':'自動產物',
  '待核对':'待核對',
}

export const SOURCE_LABELS={
  '已合并 PR':'已合併 PR',
  '主线提交':'主線提交',
  'PR':'PR',
  '合并':'合併',
  'Review':'Review',
  'Issue':'Issue',
  'Issue 结案':'Issue 結案',
  'PR 留言':'PR 留言',
  'Issue 留言':'Issue 留言',
  'Discussion':'Discussion',
  '讨论回复':'討論回覆',
}

export const NOTE_LABELS={
  '未计入主线交付':'未計入主線交付',
  '仅生成文件或空变更':'僅生成檔或空變更',
  '留档，可人工复核':'留檔，可人工覆核',
  '标记 bug 且由他人完成关闭':'標記 bug 且由他人完成關閉',
  '同一主题已计分':'同一主題已計分',
  '相同文字已计分':'相同文字已計分',
}

export const FAQ_ITEMS=[
  {
    q:'這份排行榜使用什麼計分演算法？會影響玩家卡或層主資格嗎？',
    a:'本頁沿用「v1.1 · 共同作品先計分」公開規則，按可查證的 GitHub 合併交付、有效評審、維護結案與協作互助計分，單人與各作者組合各自享有每日上限與重複遞減。這裡的分數僅反映可追溯的公開協作活動，不修改黑鐵宮玩家卡、永久稱號、層主資格或 LA 獎勵。',
  },
  {
    q:'前 10 名 GitHub 個人連結如何計算？遇到同分並列怎麼處理？',
    a:'依預設視窗綜合分排序，採用 rank <= 10 的規則展示前 10 名榮譽席並附上經過驗證的 GitHub 個人帳號連結；若第 10 名出現同分並列，所有並列者都會一併收錄，不會依字母順序硬性截斷。',
  },
  {
    q:'為什麼首屏預設隱藏零分紀錄？原始稽核資料還在嗎？',
    a:'為避免折疊回覆、簡短留言與認領單淹沒實際成果，右側個人明細預設只顯示得分項，一鍵勾選「顯示零分留檔」即可展開全部記錄。完整稽核資料仍保留於 ledger.json 與可懶載入的 ledger.slim.json，並可在 GitHub 核對每一筆事件 ID 與原始連結。',
  },
  {
    q:'每週總貢獻快照如何保存？與即時 90 天榜單有什麼不同？',
    a:'即時榜單會隨 PR 編輯、刪除或 overrides 覆核而重算可見歷史；每週快照（snapshots/YYYY-Www.json）採熱冷分離獨立封存，一經結週即保持唯讀不可篡改，用於顯示排名漲跌箭頭（▲／▼／NEW）、週活躍趨勢折線與靜態週報歸檔。',
  },
]

const GH_LOGIN_RE=/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/
const WIN_RESERVED=/^(?:con|prn|aux|nul|com[0-9]|lpt[0-9])$/i
const DAY_MS=86400000

const num=n=>+Number(n||0).toFixed(2)
const fmtNum=n=>String(num(n))
const round4=n=>Math.round(Number(n||0)*10000)/10000
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const safeJson=obj=>JSON.stringify(obj).replaceAll('</','<\\/').replaceAll('<','\\u003c')
const tCat=k=>CATEGORY_LABELS[k]||k
const tSrc=k=>SOURCE_LABELS[k]||k
const tLane=k=>LANE_LABELS[k]||k
const tNote=s=>{
  if(!s) return ''
  if(NOTE_LABELS[s]) return NOTE_LABELS[s]
  if(s.startsWith('复核 · ')) return '覆核 · '+s.slice(5)
  return s
}

export function validateGitHubLogin(login,excludeAccounts=[]) {
  if(typeof login!=='string'||!GH_LOGIN_RE.test(login)) return false
  const low=login.toLowerCase()
  if(low.endsWith('[bot]')||low.startsWith('team:')) return false
  return !excludeAccounts.some(a=>String(a).toLowerCase()===low)
}

export function safeExternalUrl(url) {
  if(typeof url!=='string') return ''
  try {
    const u=new URL(url)
    return u.protocol==='https:'&&!u.username&&!u.password?u.toString():''
  } catch {
    return ''
  }
}

export function safeDetailKey(name) {
  if(!name) return '_unverified'
  const clean=String(name).toLowerCase().replace(/[^a-z0-9-]/g,'_')
  if(!clean) return '_unverified'
  return WIN_RESERVED.test(clean)?'u_'+clean:clean
}

export function isoWeekId(dateStr) {
  const [y,m,d]=dateStr.split('-').map(Number)
  const dt=new Date(Date.UTC(y,m-1,d))
  const dayNum=dt.getUTCDay()||7
  dt.setUTCDate(dt.getUTCDate()+4-dayNum)
  const yearStart=new Date(Date.UTC(dt.getUTCFullYear(),0,1))
  const weekNo=Math.ceil(((dt-yearStart)/DAY_MS+1)/7)
  return `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2,'0')}`
}

export function loadFloorMeta(docsDir) {
  const out={}
  if(!docsDir) return out
  const file=join(docsDir,'floors-data.json')
  if(!existsSync(file)) return out
  try {
    const floors=JSON.parse(readFileSync(file,'utf8'))
    for(const f of floors) {
      const pad=String(f.floor).padStart(3,'0')
      const hasDemo=Boolean(f.has_demo)||existsSync(join(docsDir,'demos','floor-'+pad,'index.html'))
      out[pad]={
        floor:f.floor,
        name:f.name_zh||f.name||`第 ${f.floor} 層`,
        hasDemo,
        demoKind:f.demo_kind||'3d',
        href:hasDemo?`../demos/floor-${pad}/`:`https://github.com/waterdolphinkiller/sao-100-floors/tree/main/floors/floor-${pad}`,
      }
    }
  } catch {
    return {}
  }
  return out
}

export function loadProfileLinks(linksFile) {
  const out={}
  if(!linksFile||!existsSync(linksFile)) return out
  try {
    const raw=JSON.parse(readFileSync(linksFile,'utf8'))
    const map=raw&&typeof raw.links==='object'&&!Array.isArray(raw.links)?raw.links:raw
    for(const [login,items] of Object.entries(map||{})) {
      if(login.startsWith('_')||!Array.isArray(items)) continue
      const safeItems=[]
      for(const item of items) {
        const href=safeExternalUrl(item?.url)
        const label=String(item?.label||'').trim().slice(0,24)
        if(href&&label) safeItems.push({label,url:href})
      }
      if(safeItems.length) out[login.toLowerCase()]=safeItems.slice(0,3)
    }
  } catch {
    return {}
  }
  return out
}

export function formatRoleTag(parts,catCounts={}) {
  let topLane='交付',topVal=-1
  for(const k of LANE_KEYS) {
    const v=parts[k]||0
    if(v>topVal) {topVal=v;topLane=k}
  }
  if(topVal<=0) return '參與記錄'
  if(topLane==='评审') return '評審把關'
  if(topLane==='维护') return '整合維護'
  if(topLane==='互助') return '社群互助'
  const topCat=Object.entries(catCounts).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0]?.[0]
  if(topCat==='可玩楼层') return '可玩樓層建造'
  if(topCat==='共用系统') return '共用系統建造'
  if(topCat==='世界与叙事') return '世界觀架構'
  if(topCat==='美术与音频') return '美術與音訊'
  if(topCat==='测试与工具') return '測試與工具'
  if(topCat==='站点与文档') return '站點與文件'
  return '樓層與系統建造'
}

export function computeContentHash(result) {
  const digest={
    head:result.head,
    version:result.rules.version,
    today:result.today,
    stats:result.stats,
    events:result.events.length,
    latest:result.events[0]?.at||'',
    sums:{},
  }
  for(const e of result.events) {
    const k=(e.name||'').toLowerCase()
    digest.sums[k]=Math.round(((digest.sums[k]||0)+e.points)*100)
  }
  const ordered=Object.fromEntries(Object.entries(digest.sums).sort((a,b)=>a[0].localeCompare(b[0])))
  digest.sums=ordered
  return createHash('sha256').update(JSON.stringify(digest)).digest('hex').slice(0,16)
}

export function buildAuditLedger(result) {
  const events=result.events.map(e=>{
    const {paths,commits,...rest}=e
    const out={...rest}
    if(Array.isArray(paths)) out.pathCount=paths.length
    if(Array.isArray(commits)) out.commitCount=commits.length
    if(typeof out.ratio==='number') out.ratio=round4(out.ratio)
    return out
  })
  return {
    schema:'sao-ledger-audit-v1',
    repo:result.repo,
    head:result.head,
    asOf:result.asOf,
    today:result.today,
    branch:result.branch,
    stats:result.stats,
    warnings:result.warnings,
    rules:result.rules,
    events,
  }
}

export function compactEvents(events,repo) {
  const repoBase='https://github.com/'+repo+'/'
  const titles=[]
  const titleIdx=new Map()
  const getTi=t=>{
    const key=t||''
    if(!titleIdx.has(key)) {titleIdx.set(key,titles.length);titles.push(key)}
    return titleIdx.get(key)
  }
  const rows=events.map(e=>{
    const o={
      id:e.id,
      at:e.at,
      date:e.date,
      source:e.source,
      lane:e.lane,
      category:e.category,
      ti:getTi(e.title),
      u:e.url?.startsWith(repoBase)?e.url.slice(repoBase.length):e.url,
      name:e.name,
      base:e.base,
      share:e.share,
      factor:e.factor,
      points:e.points,
      ratio:round4(e.ratio),
    }
    if(e.manual) o.manual=true
    if(e.note) o.note=e.note
    if(e.blocked) o.blocked=e.blocked
    if(e.sha) o.sha=e.sha
    if(e.floors?.length) o.floors=e.floors
    if(e.tags?.length) o.tags=e.tags
    if(e.labels?.length) o.labels=e.labels
    if(e.state) o.state=e.state
    if(e.length!==undefined) o.length=e.length
    if(e.inline) o.inline=e.inline
    if(e.team) o.team=e.team
    if(Array.isArray(e.paths)) o.pc=e.paths.length
    else if(typeof e.pathCount==='number') o.pc=e.pathCount
    if(Array.isArray(e.commits)) o.cc=e.commits.length
    else if(typeof e.commitCount==='number') o.cc=e.commitCount
    return o
  })
  return {repoBase,titles,events:rows}
}

export function computeWindowRankings({
  events,
  rules,
  today,
  windowDays,
  lane='综合',
  prevSnapshot=null,
  floorMeta={},
  profileLinks={},
  repoOwner=REPO_OWNER,
}) {
  const end=Date.parse(today)
  const minTs=events.length?Math.min(...events.map(e=>Date.parse(e.date))):end
  const effDays=windowDays||Math.max(1,1+Math.round((end-minTs)/DAY_MS))
  const first=end-(effDays-1)*DAY_MS
  const filtered=events.filter(e=>{
    const t=Date.parse(e.date)
    return t>=first&&t<=end&&(lane==='综合'||e.lane===lane)
  })
  const map=new Map()
  for(const e of filtered) {
    const rawName=e.name||null
    const displayName=rawName||'待核對'
    const key=safeDetailKey(rawName)
    if(!map.has(key)) {
      map.set(key,{
        key,
        name:displayName,
        login:rawName,
        total:0,
        parts:{'交付':0,'评审':0,'维护':0,'互助':0},
        catCounts:{},
        events:0,
        zeroEvents:0,
        floorSet:new Set(),
        daily:{},
      })
    }
    const a=map.get(key)
    a.total+=e.points||0
    a.parts[e.lane]=(a.parts[e.lane]||0)+(e.points||0)
    a.events++
    if(!(e.points>0)) a.zeroEvents++
    else if(e.lane==='交付') a.catCounts[e.category]=(a.catCounts[e.category]||0)+e.points
    if(e.floors?.length) for(const f of e.floors) a.floorSet.add(f)
    a.daily[e.date]=num((a.daily[e.date]||0)+(e.points||0))
  }

  const prevByKey=new Map()
  if(prevSnapshot?.ranking?.length) {
    for(const r of prevSnapshot.ranking) {
      prevByKey.set(r.key||safeDetailKey(r.login||r.name),r)
    }
  }

  const list=[...map.values()].map(a=>({
    ...a,
    total:num(a.total),
    parts:Object.fromEntries(LANE_KEYS.map(k=>[k,num(a.parts[k]||0)])),
    floors:[...a.floorSet].sort(),
  })).sort((a,b)=>Math.round(b.total*100)-Math.round(a.total*100)||a.name.localeCompare(b.name))

  list.forEach((a,i)=>{
    a.rank=!a.total?'–':i&&fmtNum(list[i-1].total)===fmtNum(a.total)?list[i-1].rank:i+1
    a.isGitHub=validateGitHubLogin(a.login,rules.excludeAccounts)
    a.githubUrl=a.isGitHub?'https://github.com/'+a.login:''
    a.isMaintainer=Boolean(a.login&&a.login.toLowerCase()===repoOwner.toLowerCase())
    a.role=formatRoleTag(a.parts,a.catCounts)
    a.demoFloors=a.floors.filter(f=>floorMeta[f]?.hasDemo).slice(0,5)
    a.extraLinks=(a.isGitHub&&typeof a.rank==='number'&&a.rank<=10)?(profileLinks[a.login.toLowerCase()]||[]):[]
    if(prevSnapshot&&lane==='综合'&&windowDays===rules.windowDays) {
      const prev=prevByKey.get(a.key)
      if(!prev||typeof prev.rank!=='number') {
        a.isNew=typeof a.rank==='number'
        a.rankDelta=null
        a.scoreDelta=num(a.total)
      } else if(typeof a.rank==='number') {
        a.isNew=false
        a.rankDelta=prev.rank-a.rank
        a.scoreDelta=num(a.total-prev.total)
      }
    }
    delete a.floorSet
    delete a.catCounts
  })

  const top10=list.filter(a=>typeof a.rank==='number'&&a.rank<=10)
  return {
    windowDays,
    lane,
    totalPoints:num(list.reduce((s,a)=>s+a.total,0)),
    activeCount:list.filter(a=>a.total>0).length,
    totalCount:list.length,
    top10,
    list,
  }
}

function readJsonIfExists(file) {
  if(!file||!existsSync(file)) return null
  try {return JSON.parse(readFileSync(file,'utf8'))} catch {return null}
}

export function updateSnapshots({
  result,
  ranking90,
  snapshotsDir,
  contentHash,
  floorsCovered,
  updateCurrentWeek=true,
}) {
  mkdirSync(snapshotsDir,{recursive:true})
  const week=isoWeekId(result.today)
  const indexPath=join(snapshotsDir,'index.json')
  const existingIndex=readJsonIfExists(indexPath)||{
    schema:'sao-ledger-snapshots-v1',
    repo:result.repo,
    algorithm:`v${result.rules.version}`,
    weeks:[],
  }
  const byWeek=new Map()
  for(const w of existingIndex.weeks||[]) byWeek.set(w.week,w)

  const snapPath=join(snapshotsDir,week+'.json')
  const existingWeekSnap=readJsonIfExists(snapPath)
  const shouldWrite=!existingWeekSnap||(updateCurrentWeek&&existingWeekSnap.contentHash!==contentHash)

  const currentSnapshot=shouldWrite?{
    schema:'sao-ledger-snapshot-v1',
    week,
    asOf:result.asOf,
    today:result.today,
    head:result.head,
    contentHash,
    rulesVersion:result.rules.version,
    windowDays:result.rules.windowDays,
    stats:result.stats,
    totalPoints:ranking90.totalPoints,
    activeContributors:ranking90.activeCount,
    totalContributors:ranking90.totalCount,
    floorsCovered,
    ranking:ranking90.list.map(a=>({
      rank:a.rank,
      key:a.key,
      name:a.name,
      login:a.login,
      total:a.total,
      parts:a.parts,
      events:a.events,
      floors:a.floors,
      role:a.role,
    })),
  }:existingWeekSnap

  if(shouldWrite) {
    writeFileSync(snapPath,JSON.stringify(currentSnapshot)+'\n','utf8')
  }

  byWeek.set(week,{
    week,
    date:currentSnapshot.today,
    head:currentSnapshot.head.slice(0,7),
    contentHash:currentSnapshot.contentHash,
    totalPoints:currentSnapshot.totalPoints,
    activeContributors:currentSnapshot.activeContributors,
    mergedPrs:currentSnapshot.stats?.merged||0,
    floorsCovered:currentSnapshot.floorsCovered||0,
    top3:currentSnapshot.ranking.filter(r=>typeof r.rank==='number'&&r.rank<=3).map(r=>({
      rank:r.rank,
      name:r.name,
      total:r.total,
    })),
  })

  const weeks=[...byWeek.values()].sort((a,b)=>a.week.localeCompare(b.week))
  const index={
    schema:'sao-ledger-snapshots-v1',
    repo:result.repo,
    algorithm:`v${result.rules.version}`,
    updatedAt:result.asOf,
    weeks,
  }
  if(shouldWrite||!existsSync(indexPath)) {
    writeFileSync(indexPath,JSON.stringify(index,null,2)+'\n','utf8')
  }

  const prevMeta=[...weeks].reverse().find(w=>w.week<week)
  const previousSnapshot=prevMeta?readJsonIfExists(join(snapshotsDir,prevMeta.week+'.json')):null

  return {
    week,
    changed:shouldWrite,
    index,
    currentSnapshot,
    previousSnapshot,
    weeks,
  }
}

function deltaBadgeHtml(a) {
  if(a.isNew) return '<span class="delta new" title="本週新進榜">NEW</span>'
  if(typeof a.rankDelta==='number'&&a.rankDelta>0) return `<span class="delta up" title="較上週上升 ${a.rankDelta} 名">▲${a.rankDelta}</span>`
  if(typeof a.rankDelta==='number'&&a.rankDelta<0) return `<span class="delta down" title="較上週下降 ${Math.abs(a.rankDelta)} 名">▼${Math.abs(a.rankDelta)}</span>`
  if(typeof a.scoreDelta==='number'&&a.scoreDelta!==0) {
    return `<span class="delta flat" title="較上週 ${a.scoreDelta>0?'+':''}${fmtNum(a.scoreDelta)} 分">–</span>`
  }
  return ''
}

function deltaTextMd(a) {
  if(a.isNew) return 'NEW'
  if(typeof a.rankDelta==='number'&&a.rankDelta>0) return `▲${a.rankDelta}`
  if(typeof a.rankDelta==='number'&&a.rankDelta<0) return `▼${Math.abs(a.rankDelta)}`
  return '–'
}

export function buildWeeklyTrendSvg(weeks) {
  if(!weeks?.length) return ''
  const recent=weeks.slice(-16)
  const maxPts=Math.max(1,...recent.map(w=>w.totalPoints||0))
  const slot=recent.length===1?220:Math.max(36,Math.floor(560/recent.length))
  const width=Math.max(320,recent.length*slot+24)
  const h=110
  const bars=recent.map((w,i)=>{
    const bh=Math.max(6,Math.round(((w.totalPoints||0)/maxPts)*66))
    const x=12+i*slot+Math.round(slot*0.18)
    const bw=Math.max(16,Math.round(slot*0.64))
    const y=78-bh
    const label=w.week.slice(5)
    return `<g><rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="3" fill="${i===recent.length-1?'#69e0cf':'#3a6e7c'}"><title>${esc(w.week)} · ${esc(w.date)} · 總分 ${fmtNum(w.totalPoints)} · ${w.activeContributors} 人 · ${w.mergedPrs} PR</title></rect><text x="${x+bw/2}" y="${y-5}" text-anchor="middle" fill="#cfe6e2" font-size="10">${fmtNum(w.totalPoints)}</text><text x="${x+bw/2}" y="96" text-anchor="middle" fill="#9cafc3" font-size="10">${esc(label)}</text></g>`
  }).join('')
  return `<svg class="weekly-svg" viewBox="0 0 ${width} ${h}" role="img" aria-label="每週總貢獻分趨勢圖">${bars}<line x1="8" y1="79" x2="${width-8}" y2="79" stroke="#2c4154"/></svg>`
}

export function buildTop10Html(ranking,floorMeta={}) {
  const top=ranking.top10
  if(!top.length) return '<p class="empty">目前尚無可計算的前 10 名記錄。</p>'
  const hasTies=top.length>10
  const podium=top.filter(a=>a.rank<=3)
  const rest=top.filter(a=>a.rank>3)

  const renderFloorPills=a=>(a.demoFloors||[]).slice(0,3).map(f=>{
    const m=floorMeta[f]
    return m?`<a class="pill" href="${esc(m.href)}" title="${esc(m.name)}">F${esc(f)}</a>`:''
  }).join('')

  const renderExtraLinks=a=>(a.extraLinks||[]).map(x=>
    `<a class="ext-chip" href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.label)} ↗</a>`
  ).join('')

  const card=(a,featured)=>{
    const cls=`honor-card${featured?' featured':''}${a.rank===1?' rank-1':''}`
    const avatar=a.isGitHub?`<img src="https://github.com/${encodeURIComponent(a.login)}.png?size=96" width="${featured?44:34}" height="${featured?44:34}" loading="lazy" decoding="async" alt="${esc(a.login)} GitHub 頭像">`:''
    const ghLink=a.isGitHub
      ?`<a class="gh-name" href="${esc(a.githubUrl)}" target="_blank" rel="noopener" aria-label="開啟 ${esc(a.login)} 的 GitHub 個人頁面">${esc(a.name)} <span aria-hidden="true">↗</span></a>`
      :`<span class="gh-name">${esc(a.name)}</span>`
    const badge=a.isMaintainer?'<span class="role-tag owner">專案發起人</span>':''
    const delta=deltaBadgeHtml(a)
    return `<article class="${cls}" data-maintainer="${a.isMaintainer?'1':'0'}" data-key="${esc(a.key)}">
      <div class="honor-head">
        <span class="rank-badge r${a.rank}">#${a.rank}</span>
        ${avatar}
        <div class="honor-id">${ghLink}<div class="honor-tags"><span class="role-tag">${esc(a.role)}</span>${badge}${delta}</div></div>
        <b class="honor-score">${fmtNum(a.total)}</b>
      </div>
      <div class="honor-meta">
        <span>交付 ${fmtNum(a.parts['交付']||0)} · 評審 ${fmtNum(a.parts['评审']||0)} · 維護 ${fmtNum(a.parts['维护']||0)} · 互助 ${fmtNum(a.parts['互助']||0)}</span>
        <div class="honor-links">${renderFloorPills(a)}${renderExtraLinks(a)}<button type="button" class="link-btn" data-select="${esc(a.key)}">明細</button></div>
      </div>
    </article>`
  }

  return `<div class="honor-note">收錄依 <code>rank &lt;= 10</code> 判定${hasTies?`（第 10 名有並列，共 ${top.length} 位）`:`（共 ${top.length} 位）`}；外鏈僅連向已驗證的 GitHub 個人主頁。</div>
    <div class="podium-grid">${podium.map(a=>card(a,true)).join('')}</div>
    ${rest.length?`<div class="honor-grid">${rest.map(a=>card(a,false)).join('')}</div>`:''}`
}

export function buildPeopleTableRowsHtml(list,selectedKey='') {
  const max=list[0]?.total||1
  const colors={'交付':'#69e0cf','评审':'#91a8ff','维护':'#f2c17b','互助':'#ec92b3'}
  return list.map(a=>{
    const barTip=LANE_KEYS.map(k=>`${tLane(k)} ${fmtNum(a.parts[k]||0)}`).join(' / ')
    const bars=LANE_KEYS.map(k=>`<i style="background:${colors[k]};width:${((a.parts[k]||0)/max)*100}%"></i>`).join('')
    const isTop10=typeof a.rank==='number'&&a.rank<=10
    const ext=isTop10&&a.isGitHub?` <a class="row-ext" href="${esc(a.githubUrl)}" target="_blank" rel="noopener" title="前往 ${esc(a.login)} 的 GitHub 主頁" aria-label="前往 ${esc(a.login)} 的 GitHub 主頁">↗</a>`:''
    const delta=deltaBadgeHtml(a)
    return `<tr class="person-row${selectedKey===a.key?' selected':''}" data-key="${esc(a.key)}" tabindex="0">
      <td class="${typeof a.rank==='number'&&a.rank<=3?'gold':'dim'}">${a.rank}</td>
      <td class="person-name"><strong>${esc(a.name)}</strong>${ext}${delta}</td>
      <td class="person-bar"><span class="bar" title="${esc(barTip)}">${bars}</span></td>
      <td class="person-score"><b>${fmtNum(a.total)}</b></td>
    </tr>`
  }).join('')||'<tr><td colspan="4" class="empty">沒有符合條件的帳號</td></tr>'
}

export function buildFaqHtml() {
  return FAQ_ITEMS.map(item=>`<details class="faq-item"><summary>${esc(item.q)}</summary><p>${esc(item.a)}</p></details>`).join('')
}

export function buildJsonLd({result,ranking90,contentLastMod,weeks}) {
  const topItems=ranking90.top10.map(a=>{
    const sameAs=[]
    if(a.isGitHub) sameAs.push(a.githubUrl)
    for(const x of a.extraLinks||[]) if(x.url) sameAs.push(x.url)
    return {
      '@type':'ListItem',
      position:a.rank,
      item:{
        '@type':'Person',
        name:a.name,
        ...(a.isGitHub?{alternateName:'@'+a.login,url:a.githubUrl,sameAs}:{}),
      },
    }
  })

  return {
    '@context':'https://schema.org',
    '@graph':[
      {
        '@type':'CollectionPage',
        '@id':BOARD_URL+'#webpage',
        url:BOARD_URL,
        name:`攻略組貢獻排行榜 · SAO 100 Floors`,
        description:`依 v${result.rules.version} 共同作品先計分規則呈現 SAO 100 Floors 公開交付、評審、維護與互助排名，含前 10 名 GitHub 個人連結與每週快照歷史。`,
        inLanguage:'zh-Hant',
        dateModified:contentLastMod,
        isPartOf:{'@id':SITE_BASE+'/#website'},
        mainEntity:{'@id':BOARD_URL+'#top10'},
      },
      {
        '@type':'BreadcrumbList',
        '@id':BOARD_URL+'#breadcrumb',
        itemListElement:[
          {'@type':'ListItem',position:1,name:'SAO 100 Floors',item:SITE_BASE+'/'},
          {'@type':'ListItem',position:2,name:'攻略組貢獻排行榜',item:BOARD_URL},
        ],
      },
      {
        '@type':'Dataset',
        '@id':BOARD_URL+'#dataset',
        name:`SAO 100 Floors 攻略組公開貢獻帳本 (v${result.rules.version})`,
        description:'可追溯的 GitHub 合併 PR、評審、維護與協作留言計分帳本，支援每週不可篡改快照與完整覆核下載。',
        url:BOARD_URL,
        license:'https://creativecommons.org/licenses/by-sa/4.0/',
        dateModified:contentLastMod,
        isAccessibleForFree:true,
        creator:{'@id':SITE_BASE+'/#org'},
        distribution:[
          {'@type':'DataDownload',encodingFormat:'application/json',contentUrl:BOARD_URL+'ledger.json',name:'SLIM 稽核帳本 (JSON)'},
          {'@type':'DataDownload',encodingFormat:'application/json',contentUrl:BOARD_URL+'snapshots/index.json',name:'每週總貢獻快照索引 (JSON)'},
        ],
        ...(weeks?.length?{temporalCoverage:`${weeks[0].date}/${weeks[weeks.length-1].date}`}:{}),
      },
      {
        '@type':'ItemList',
        '@id':BOARD_URL+'#top10',
        name:`前 10 名攻略組貢獻者（含並列，共 ${ranking90.top10.length} 位）`,
        itemListOrder:'https://schema.org/ItemListOrderDescending',
        numberOfItems:ranking90.top10.length,
        itemListElement:topItems,
      },
      {
        '@type':'FAQPage',
        '@id':BOARD_URL+'#faq',
        mainEntity:FAQ_ITEMS.map(item=>({
          '@type':'Question',
          name:item.q,
          acceptedAnswer:{'@type':'Answer',text:item.a},
        })),
      },
    ],
  }
}

export function buildMarkdownCompanion({result,ranking90,floorsCovered,distinctDays,contentLastMod,weeks}) {
  const top=ranking90.top10
  const lines=[
    '# SAO 100 Floors 攻略組貢獻排行榜',
    '',
    `> 截至 ${result.today}（內容最後變動：${contentLastMod}，快照 \`${result.head.slice(0,7)}\`），SAO 100 Floors 共有 **${ranking90.totalCount} 位帳號**留下公開紀錄、**${result.stats.merged} 個已合併 PR**、覆蓋 **${floorsCovered} 座樓層**（目前累積 ${distinctDays} 天事件紀錄）。本頁採用「**v${result.rules.version} · 共同作品先計分**」規則，積分不修改黑鐵宮玩家卡、永久稱號或層主資格。`,
    '',
    `- 互動排行榜：${BOARD_URL}`,
    `- 計分說明與權重：${SCORING_URL}`,
    `- 稽核帳本 JSON：${BOARD_URL}ledger.json`,
    `- 每週快照索引：${BOARD_URL}snapshots/index.json`,
    `- 週報歸檔：${WEEKLY_URL}`,
    '',
    `## 核心統計（全庫公開紀錄）`,
    '',
    `| 指標 | 數值 | 備註 |`,
    `| :--- | ---: | :--- |`,
    `| 已覆蓋樓層 | ${floorsCovered} | 對應 Floors 檔案與實機 Demo |`,
    `| 已合併 PR | ${result.stats.merged} | ${result.stats.authors} 位 PR 作者 |`,
    `| 主線獨立變更 | ${result.stats.direct} | ${result.stats.total} 次 Git 提交 |`,
    `| 有效與原始評審紀錄 | ${result.stats.reviews} | 原始統計含機器人及重複評審，計分時已篩除 |`,
    `| Issues / 協作留言 | ${result.stats.issues} / ${result.stats.comments} | 含 ${result.stats.claims} 個認領標籤與 ${result.stats.discussions} 個討論串 |`,
    '',
    `## 前 10 名攻略組榮譽席（依 rank <= 10，含並列共 ${top.length} 位）`,
    '',
    '| 名次 | 帳號 | 綜合分 | 交付 | 評審 | 維護 | 互助 | 傾向 | 週變動 | 代表樓層 |',
    '| :---: | :--- | ---: | ---: | ---: | ---: | ---: | :--- | :---: | :--- |',
  ]

  for(const a of top) {
    const nameCell=a.isGitHub?`[@${a.login}](${a.githubUrl})`:a.name
    const floorsCell=a.floors.slice(0,4).map(f=>`F${f}`).join(', ')||'—'
    lines.push(`| #${a.rank} | ${nameCell} | ${fmtNum(a.total)} | ${fmtNum(a.parts['交付'])} | ${fmtNum(a.parts['评审'])} | ${fmtNum(a.parts['维护'])} | ${fmtNum(a.parts['互助'])} | ${a.role} | ${deltaTextMd(a)} | ${floorsCell} |`)
  }

  lines.push(
    '',
    `## 全部貢獻者排行（近 ${result.rules.windowDays} 天，共 ${ranking90.totalCount} 位）`,
    '',
    '| 名次 | 帳號 | 綜合分 | 交付 | 評審 | 維護 | 互助 |',
    '| :---: | :--- | ---: | ---: | ---: | ---: | ---: |',
  )
  for(const a of ranking90.list) {
    const nameCell=typeof a.rank==='number'&&a.rank<=10&&a.isGitHub?`[@${a.login}](${a.githubUrl})`:a.name
    lines.push(`| ${a.rank} | ${nameCell} | ${fmtNum(a.total)} | ${fmtNum(a.parts['交付'])} | ${fmtNum(a.parts['评审'])} | ${fmtNum(a.parts['维护'])} | ${fmtNum(a.parts['互助'])} |`)
  }

  if(weeks?.length) {
    lines.push(
      '',
      '## 每週總貢獻快照歸檔',
      '',
      '| 週次 | 日期 | 總分 | 活躍人數 | 已合併 PR | 覆蓋樓層 | 週報連結 |',
      '| :---: | :---: | ---: | ---: | ---: | ---: | :--- |',
    )
    for(const w of [...weeks].reverse()) {
      lines.push(`| ${w.week} | ${w.date} | ${fmtNum(w.totalPoints)} | ${w.activeContributors} | ${w.mergedPrs} | ${w.floorsCovered} | ${WEEKLY_URL}${w.week}/ |`)
    }
  }

  lines.push(
    '',
    '## 演算法與邊界摘要',
    '',
    `- 規則版本：\`v${result.rules.version}\`（共同作品先計分）`,
    `- 交付每日上限：單人與每個作者組合各 \`${result.rules.dailyCaps['交付']}\` 分；評審 \`${result.rules.dailyCaps['评审']}\` 分；維護 \`${result.rules.dailyCaps['维护']}\` 分；互助 \`${result.rules.dailyCaps['互助']}\` 分。`,
    `- 同日同類同樓層遞減係數：\`${result.rules.repeatFactors.join(' / ')}\`。`,
    `- 完整說明：${SCORING_URL}`,
    '',
  )
  return lines.join('\n')
}

function weeklyPageShell({title,description,canonical,jsonLd,body}) {
  return `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="strict-origin-when-cross-origin">
<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(canonical)}">
<link rel="describedby" href="${SITE_BASE}/llms.txt">
<meta property="og:type" content="article">
<meta property="og:site_name" content="SAO 100 Floors">
<meta property="og:locale" content="zh_TW">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${OG_IMAGE_URL}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${OG_IMAGE_URL}">
<script type="application/ld+json">${safeJson(jsonLd)}</script>
<style>
*{box-sizing:border-box}body{margin:auto;max-width:960px;padding:24px 5% 60px;background:#091018;color:#d6e2ec;font:15px/1.75 "Segoe UI","Microsoft JhengHei",system-ui,sans-serif;font-variant-numeric:tabular-nums}
nav,footer{display:flex;gap:14px;flex-wrap:wrap;justify-content:space-between;font-size:13px;padding:8px 0}
a{color:#69e0cf;text-decoration:none}a:hover{text-decoration:underline}
header{border-block:1px solid #293e50;margin:18px 0 24px;padding:20px 0}
h1,h2{color:#f5f9fc;margin:6px 0 12px}h1{font-size:clamp(24px,4vw,34px)}
.mono{font:12px/1.5 Consolas,monospace;color:#f2c17b;letter-spacing:1.4px}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:18px 0}
.kpis div{background:#0e1824;border:1px solid #263647;border-radius:8px;padding:12px 14px}
.kpis b{display:block;font-size:24px;color:#69e0cf}.kpis small{color:#9cafc3}
table{width:100%;border-collapse:collapse;background:#0e1824;border:1px solid #263647;border-radius:8px;overflow:hidden;font-size:14px}
th,td{padding:10px 10px;border-bottom:1px solid #1d2f40;text-align:left}th{color:#f2c17b;background:#11202e}
td.num,th.num{text-align:right;white-space:nowrap}
.up{color:#69e0cf}.down{color:#ec92b3}.new{color:#f2c17b}
footer{border-top:1px solid #293e50;margin-top:30px;padding-top:16px;color:#9cafc3}
@media(max-width:640px){.kpis{grid-template-columns:repeat(2,1fr)}table{font-size:13px}th,td{padding:8px 6px}}
</style>
</head>
<body>${body}</body>
</html>
`
}

export function buildWeeklyArchivePages({weeks,snapshotsDir,outDir,rules}) {
  const weeklyDir=join(outDir,'weekly')
  mkdirSync(weeklyDir,{recursive:true})
  const sorted=[...weeks].sort((a,b)=>b.week.localeCompare(a.week))

  const indexRows=sorted.map(w=>`<tr>
    <td><a href="${esc(w.week)}/"><strong>${esc(w.week)}</strong></a></td>
    <td>${esc(w.date)}</td>
    <td class="num">${fmtNum(w.totalPoints)}</td>
    <td class="num">${w.activeContributors}</td>
    <td class="num">${w.mergedPrs}</td>
    <td class="num">${w.floorsCovered}</td>
    <td>${(w.top3||[]).map(t=>`#${t.rank} ${esc(t.name)}`).join(' · ')}</td>
  </tr>`).join('')

  const indexLd={
    '@context':'https://schema.org',
    '@graph':[
      {
        '@type':'CollectionPage',
        url:WEEKLY_URL,
        name:'SAO 100 Floors 攻略組每週貢獻快照歸檔',
        inLanguage:'zh-Hant',
        isPartOf:{'@id':SITE_BASE+'/#website'},
      },
      {
        '@type':'BreadcrumbList',
        itemListElement:[
          {'@type':'ListItem',position:1,name:'SAO 100 Floors',item:SITE_BASE+'/'},
          {'@type':'ListItem',position:2,name:'攻略組貢獻排行榜',item:BOARD_URL},
          {'@type':'ListItem',position:3,name:'每週快照歸檔',item:WEEKLY_URL},
        ],
      },
    ],
  }

  writeFileSync(join(weeklyDir,'index.html'),weeklyPageShell({
    title:'每週貢獻快照歸檔 · 攻略組貢獻排行榜 | SAO 100 Floors',
    description:'SAO 100 Floors 攻略組不可篡改的每週總貢獻快照列表，追蹤各週活躍人數、已合併 PR、覆蓋樓層與前 3 名變化。',
    canonical:WEEKLY_URL,
    jsonLd:indexLd,
    body:`<nav><a href="../">← 返回即時排行榜</a><a href="../scoring.html">計分說明與權重 ↗</a></nav>
<header><div class="mono">SAO 100 FLOORS / WEEKLY ARCHIVES</div><h1>每週貢獻快照歸檔</h1><p>以下快照採熱冷分離封存，反映各週結榜當下依 <code>v${esc(rules.version)} · 共同作品先計分</code> 計算的近 ${rules.windowDays} 天總貢獻，已結束的週次保持唯讀。</p></header>
<table><thead><tr><th>週次</th><th>快照日期</th><th class="num">總分</th><th class="num">活躍人數</th><th class="num">已合併 PR</th><th class="num">覆蓋樓層</th><th>當週前 3 名</th></tr></thead><tbody>${indexRows}</tbody></table>
<footer><a href="../">← 返回即時排行榜</a><a href="../snapshots/index.json">下載快照索引 JSON</a></footer>`,
  }),'utf8')

  for(let i=0;i<weeks.length;i++) {
    const w=weeks[i]
    const snap=readJsonIfExists(join(snapshotsDir,w.week+'.json'))
    if(!snap) continue
    const prevMeta=i>0?weeks[i-1]:null
    const nextMeta=i<weeks.length-1?weeks[i+1]:null
    const prevSnap=prevMeta?readJsonIfExists(join(snapshotsDir,prevMeta.week+'.json')):null
    const prevMap=new Map((prevSnap?.ranking||[]).map(r=>[r.key||safeDetailKey(r.login||r.name),r]))
    const top=snap.ranking.filter(r=>typeof r.rank==='number'&&r.rank<=10)
    const rows=top.map(r=>{
      const pr=prevMap.get(r.key||safeDetailKey(r.login||r.name))
      let delta='—'
      if(prevSnap) {
        if(!pr||typeof pr.rank!=='number') delta='<span class="new">NEW</span>'
        else if(pr.rank>r.rank) delta=`<span class="up">▲${pr.rank-r.rank}</span>`
        else if(pr.rank<r.rank) delta=`<span class="down">▼${r.rank-pr.rank}</span>`
      }
      const isGh=validateGitHubLogin(r.login,rules.excludeAccounts)
      const who=isGh?`<a href="https://github.com/${encodeURIComponent(r.login)}" target="_blank" rel="noopener">${esc(r.name)} ↗</a>`:esc(r.name)
      return `<tr><td>#${r.rank}</td><td>${who}</td><td>${delta}</td><td class="num"><b>${fmtNum(r.total)}</b></td><td class="num">${fmtNum(r.parts?.['交付']||0)}</td><td class="num">${fmtNum(r.parts?.['评审']||0)}</td><td class="num">${fmtNum(r.parts?.['维护']||0)}</td><td class="num">${fmtNum(r.parts?.['互助']||0)}</td><td>${(r.floors||[]).slice(0,4).map(f=>'F'+esc(f)).join(' ')}</td></tr>`
    }).join('')

    const canonical=WEEKLY_URL+w.week+'/'
    const pageDir=join(weeklyDir,w.week)
    mkdirSync(pageDir,{recursive:true})
    const ld={
      '@context':'https://schema.org',
      '@graph':[
        {
          '@type':'Article',
          headline:`SAO 100 Floors 攻略組週報 ${w.week}（${w.date}）`,
          datePublished:w.date,
          dateModified:w.date,
          inLanguage:'zh-Hant',
          mainEntityOfPage:canonical,
          isPartOf:{'@id':SITE_BASE+'/#website'},
          author:{'@id':SITE_BASE+'/#org'},
          publisher:{'@id':SITE_BASE+'/#org'},
        },
        {
          '@type':'BreadcrumbList',
          itemListElement:[
            {'@type':'ListItem',position:1,name:'SAO 100 Floors',item:SITE_BASE+'/'},
            {'@type':'ListItem',position:2,name:'攻略組貢獻排行榜',item:BOARD_URL},
            {'@type':'ListItem',position:3,name:'每週快照歸檔',item:WEEKLY_URL},
            {'@type':'ListItem',position:4,name:w.week,item:canonical},
          ],
        },
      ],
    }

    writeFileSync(join(pageDir,'index.html'),weeklyPageShell({
      title:`${w.week} 攻略組貢獻快照週報 · SAO 100 Floors`,
      description:`截至 ${w.date}，SAO 100 Floors 共 ${w.activeContributors} 位活躍貢獻者、${w.mergedPrs} 個已合併 PR、覆蓋 ${w.floorsCovered} 座樓層，查看 ${w.week} 前 10 名與週變化。`,
      canonical,
      jsonLd:ld,
      body:`<nav><a href="../">← 所有週次歸檔</a><a href="../../">即時排行榜</a></nav>
<header><div class="mono">AINCRAD SNAPSHOT / ${esc(w.week)} · ${esc(w.head)}</div><h1>${esc(w.week)} 攻略組貢獻快照</h1><p>快照日期 ${esc(w.date)}，依 <code>v${esc(snap.rulesVersion)} · 共同作品先計分</code>（近 ${snap.windowDays} 天視窗）記錄當週總貢獻狀態。</p></header>
<div class="kpis"><div><small>視窗總分</small><b>${fmtNum(w.totalPoints)}</b></div><div><small>活躍貢獻者</small><b>${w.activeContributors}</b></div><div><small>已合併 PR</small><b>${w.mergedPrs}</b></div><div><small>覆蓋樓層</small><b>${w.floorsCovered}</b></div></div>
<h2>前 10 名榮譽席（含並列，共 ${top.length} 位）</h2>
<table><thead><tr><th>名次</th><th>帳號</th><th>週變動</th><th class="num">總分</th><th class="num">交付</th><th class="num">評審</th><th class="num">維護</th><th class="num">互助</th><th>樓層</th></tr></thead><tbody>${rows}</tbody></table>
<footer><div>${prevMeta?`<a href="../${esc(prevMeta.week)}/">← 上一週 ${esc(prevMeta.week)}</a>`:'<span>已是最早一週</span>'}</div><div><a href="../../snapshots/${esc(w.week)}.json">下載本週 JSON</a></div><div>${nextMeta?`<a href="../${esc(nextMeta.week)}/">下一週 ${esc(nextMeta.week)} →</a>`:'<span>已是最新一週</span>'}</div></footer>`,
    }),'utf8')
  }
}

export function publishArtifacts({
  result,
  dir,
  settleFn,
  rules,
  boardTemplate,
  scoringTemplate,
  docsDir='',
  snapshotsDir='',
  profileLinks={},
  previousMeta=null,
  updateCurrentWeek=true,
  fullLedger=false,
}) {
  mkdirSync(dir,{recursive:true})
  mkdirSync(join(dir,'details'),{recursive:true})
  const resolvedSnapDir=snapshotsDir||join(dir,'snapshots')

  const floorMeta=loadFloorMeta(docsDir)
  const contentHash=computeContentHash(result)
  const contentLastMod=previousMeta?.contentHash===contentHash&&previousMeta?.contentLastMod
    ?previousMeta.contentLastMod
    :result.today

  const floorSet=new Set()
  const daySet=new Set()
  for(const e of result.events) {
    if(e.date) daySet.add(e.date)
    if(e.floors?.length) for(const f of e.floors) floorSet.add(f)
  }
  const floorsCovered=floorSet.size
  const distinctDays=daySet.size
  const dates=[...daySet].sort()
  const minDate=dates[0]||result.today
  const maxDate=dates[dates.length-1]||result.today

  // 預先計算預設 90 天總榜（先不帶上週對照以建立本週快照）
  const base90=computeWindowRankings({
    events:result.events,rules,today:result.today,windowDays:rules.windowDays,
    lane:'综合',prevSnapshot:null,floorMeta,profileLinks,
  })

  // Step 3: 熱冷分離每週快照
  const snap=updateSnapshots({
    result,ranking90:base90,snapshotsDir:resolvedSnapDir,contentHash,floorsCovered,updateCurrentWeek,
  })
  // 若 snapshotsDir 與 dir/snapshots 不同，同步複製輸出至發布目錄
  const outSnapDir=join(dir,'snapshots')
  if(outSnapDir!==resolvedSnapDir) {
    mkdirSync(outSnapDir,{recursive:true})
    writeFileSync(join(outSnapDir,'index.json'),JSON.stringify(snap.index,null,2)+'\n','utf8')
    for(const w of snap.weeks) {
      const src=join(resolvedSnapDir,w.week+'.json')
      if(existsSync(src)) writeFileSync(join(outSnapDir,w.week+'.json'),readFileSync(src))
    }
  }

  // 預先計算所有視窗與分榜的輕量摘要（切換視窗／分榜 0 次下載、0 次重算）
  const windows=[...new Set([rules.windowDays,30,7,0])]
  const laneKeys=['综合',...LANE_KEYS]
  const rankings={}
  for(const w of windows) {
    rankings[String(w)]={}
    for(const l of laneKeys) {
      rankings[String(w)][l]=computeWindowRankings({
        events:result.events,rules,today:result.today,windowDays:w,
        lane:l,prevSnapshot:snap.previousSnapshot,floorMeta,profileLinks,
      })
    }
  }
  const ranking90=rankings[String(rules.windowDays)]['综合']

  // Step 2: 輸出精簡稽核帳本 + 緊湊前端懶載入帳本 + 每人懶載入分片
  const auditLedger=fullLedger?result:buildAuditLedger(result)
  writeFileSync(join(dir,'ledger.json'),JSON.stringify(auditLedger)+'\n','utf8')

  const slim=compactEvents(result.events,result.repo)
  writeFileSync(join(dir,'ledger.slim.json'),JSON.stringify({
    schema:'sao-ledger-slim-v1',
    repo:result.repo,
    head:result.head,
    asOf:result.asOf,
    today:result.today,
    rules:result.rules,
    repoBase:slim.repoBase,
    titles:slim.titles,
    events:slim.events,
  }),'utf8')

  const byAuthor=new Map()
  for(const e of result.events) {
    const key=safeDetailKey(e.name)
    if(!byAuthor.has(key)) byAuthor.set(key,[])
    byAuthor.get(key).push(e)
  }
  for(const [key,evs] of byAuthor) {
    const shard=compactEvents(evs,result.repo)
    writeFileSync(join(dir,'details',key+'.json'),JSON.stringify({
      key,
      repoBase:shard.repoBase,
      titles:shard.titles,
      events:shard.events,
    }),'utf8')
  }

  // 構建首屏輕量 summary.json（authors 與 daily 字典去重，避免跨 20 組視窗×分榜重複！）
  const authors={}
  const allRankList=rankings['0']['综合'].list
  for(const a of allRankList) {
    authors[a.key]={
      name:a.name,
      login:a.login,
      floors:a.floors,
      demoFloors:a.demoFloors,
      role:a.role,
      isGitHub:a.isGitHub,
      isMaintainer:a.isMaintainer,
      ...(a.extraLinks?.length?{extraLinks:a.extraLinks}:{}),
    }
  }
  const dailyByAuthor={}
  for(const e of result.events) {
    if(!(e.points>0)) continue
    const key=safeDetailKey(e.name)
    const li=LANE_KEYS.indexOf(e.lane)
    if(li<0) continue
    if(!dailyByAuthor[key]) dailyByAuthor[key]={}
    const bucket=dailyByAuthor[key][e.date]||(dailyByAuthor[key][e.date]=[0,0,0,0])
    bucket[li]=num(bucket[li]+e.points)
  }
  const compactRankings={}
  for(const [wk,laneObj] of Object.entries(rankings)) {
    compactRankings[wk]={}
    for(const [lk,rObj] of Object.entries(laneObj)) {
      compactRankings[wk][lk]=rObj.list.map(a=>{
        const row=[
          a.rank,
          a.key,
          a.total,
          LANE_KEYS.map(k=>a.parts[k]||0),
          a.events,
          a.zeroEvents,
        ]
        if(a.isNew!==undefined||a.rankDelta!==undefined||a.scoreDelta!==undefined) {
          row.push([a.isNew?1:0,a.rankDelta??null,a.scoreDelta??null])
        }
        return row
      })
    }
  }

  const summary={
    schema:'sao-ledger-summary-v2',
    repo:result.repo,
    head:result.head,
    asOf:result.asOf,
    today:result.today,
    contentHash,
    contentLastMod,
    stats:result.stats,
    warnings:result.warnings,
    rules:result.rules,
    floorsCovered,
    distinctDays,
    minDate,
    maxDate,
    currentWeek:snap.week,
    previousWeek:snap.previousSnapshot?.week||null,
    weeklySeries:snap.weeks.map(w=>({
      week:w.week,date:w.date,totalPoints:w.totalPoints,activeContributors:w.activeContributors,mergedPrs:w.mergedPrs,floorsCovered:w.floorsCovered,
    })),
    floorMeta:Object.fromEntries([...floorSet].map(f=>floorMeta[f]?[f,{name:floorMeta[f].name,hasDemo:floorMeta[f].hasDemo,href:floorMeta[f].href}]:null).filter(Boolean)),
    authors,
    daily:dailyByAuthor,
    rankings:compactRankings,
  }
  writeFileSync(join(dir,'summary.json'),JSON.stringify(summary)+'\n','utf8')

  // Step 1: 生成 scoring.html（統一 zh-Hant + SEO/JSON-LD）
  const base=rules.weights['可玩楼层']
  const series=Array.from({length:5},(_,i)=>base*rules.repeatFactors[Math.min(i,rules.repeatFactors.length-1)])
  const sum=series.reduce((a,b)=>a+b,0)
  const example='同人同日同樓層提交 5 個可玩 PR，每次基分 '+base+'，單人署名。遞減後依序為 '+series.join('、')+' 分，當天沒有其他交付時共得 '+Math.min(sum,rules.dailyCaps['交付'])+' 分。'
  const fields={...rules,...rules.dailyCaps,...rules.weights,repeatFactors:rules.repeatFactors.join('、'),example,contentLastMod}
  const scoringHtml=scoringTemplate.replace(/\{\{([^}]+)\}\}/g,(_,key)=>{
    if(!Object.hasOwn(fields,key)) throw Error('缺少規則 '+key)
    return esc(String(fields[key]))
  })
  writeFileSync(join(dir,'scoring.html'),scoringHtml,'utf8')

  // Step 1: 靜態預渲染 <main> + SEO Meta + @graph JSON-LD
  const jsonLd=buildJsonLd({result,ranking90,contentLastMod,weeks:snap.weeks})
  const defaultKey=ranking90.list[0]?.key||''
  const stampText='快照 · '+new Date(Date.parse(result.asOf)+rules.utcOffset*3600000).toISOString().slice(0,16).replace('T',' ')+' UTC+'+rules.utcOffset
  const leadSummary=`截至 ${result.today}，SAO 100 Floors 共有 <strong>${ranking90.totalCount} 位貢獻帳號</strong>留下公開紀錄、<strong>${result.stats.merged} 個已合併 PR</strong>、覆蓋 <strong>${floorsCovered} 座樓層</strong>${distinctDays<30?`（目前已累積 ${distinctDays} 天事件紀錄）`:''}。本榜依「<strong>v${rules.version} · 共同作品先計分</strong>」統計，積分僅衡量可查證的公開協作，不影響黑鐵宮玩家卡、永久稱號或層主資格。`

  const kpiCards=[
    [floorsCovered,'已覆蓋樓層','對應 Floors 與實機 Demo'],
    [result.stats.merged,'已合併 PR',`${result.stats.authors} 位 PR 作者`],
    [ranking90.activeCount,'有分貢獻帳號',`共 ${ranking90.totalCount} 位留檔`],
    [result.stats.direct,'主線獨立變更',`${result.stats.total} 次 Git 提交`],
    [result.stats.issues,'協作 Issues',`${result.stats.claims} 個認領標籤`],
  ].map(x=>`<div><b>${x[0]}</b><span>${esc(x[1])}</span><small>${esc(x[2])}</small></div>`).join('')

  const rulesHtml=`<p>${esc(Object.entries(rules.weights).map(([k,v])=>tCat(k)+' '+v).join('　/　'))}</p>`
    +`<p>按主線變更歸帳。跨領域取最高一類。同日同類同樓層重複交付依序乘 ${esc(rules.repeatFactors.join('、'))}，之後沿用末檔。多層或無樓層合併為一組。按 UTC+${rules.utcOffset} 自然日分項封頂，超出按比例分攤：${esc(Object.entries(rules.dailyCaps).map(([k,v])=>tLane(k)+' '+v).join(' / '))}。v${esc(rules.version)} 單人和各固定作者組合獨立計算交付額度，團隊先計分再均分或按覆核比例分配。</p>`
    +`<p>同人同主題的留言與評審只取最高一次。普通留言至少 ${rules.commentMin} 個非空白字元，排除連結、機器人和本人回覆。原始統計含機器人及重複記錄（評審 ${result.stats.reviews} 筆、留言 ${result.stats.comments} 筆、討論 ${result.stats.discussions} 個）。</p>`
    +result.warnings.map(s=>`<p class="gold">${esc(tNote(s))}</p>`).join('')

  const windowOptions=windows.map(n=>{
    if(!n) return `<option value="0">全部歷史${distinctDays<=rules.windowDays?`（目前 ${distinctDays} 天）`:''}</option>`
    const tag=n>distinctDays?`（已累積 ${distinctDays} 天）`:''
    return `<option value="${n}">近 ${n} 天${tag}</option>`
  }).join('')

  const replacements={
    __JSON_LD__:()=>safeJson(jsonLd),
    __SUMMARY__:()=>safeJson(summary),
    __SETTLE__:()=>settleFn.toString(),
    __STAMP__:()=>esc(stampText),
    __REF__:()=>esc(`${result.repo} / ${result.head.slice(0,7)}`),
    __LEAD_SUMMARY__:()=>leadSummary,
    __KPIS__:()=>kpiCards,
    __TOP10_HTML__:()=>buildTop10Html(ranking90,floorMeta),
    __WEEKLY_TREND_SVG__:()=>buildWeeklyTrendSvg(snap.weeks),
    __WEEKLY_NOTE__:()=>snap.weeks.length>1
      ?`已封存 ${snap.weeks.length} 週唯讀快照（${esc(snap.weeks[0].week)} ~ ${esc(snap.weeks[snap.weeks.length-1].week)}），本週對比 ${esc(snap.previousSnapshot?.week||'上週')}。`
      :`目前為第 ${esc(snap.week)} 週基準快照，下週起自動顯示排名漲跌箭頭（▲／▼／NEW）與長期成長趨勢。`,
    __RULES_SUMMARY__:()=>esc(`計分規則 v${rules.version}　·　原始統計與進階稽核　·　${result.warnings.length} 項待核對　▾`),
    __RULES_HTML__:()=>rulesHtml,
    __WINDOW_OPTIONS__:()=>windowOptions,
    __COUNT__:()=>esc(`${ranking90.totalCount} 人`),
    __PEOPLE_ROWS__:()=>buildPeopleTableRowsHtml(ranking90.list,defaultKey),
    __FAQ_HTML__:()=>buildFaqHtml(),
    __LAST_MOD__:()=>esc(contentLastMod),
    __WEEK_COUNT__:()=>String(snap.weeks.length),
  }

  let html=boardTemplate
  for(const [token,fn] of Object.entries(replacements)) {
    html=html.replaceAll(token,fn)
  }
  writeFileSync(join(dir,'index.html'),html,'utf8')

  // Step 1: 產出 index.md 伴侶頁 (UTF-8, 無 BOM)
  const md=buildMarkdownCompanion({result,ranking90,floorsCovered,distinctDays,contentLastMod,weeks:snap.weeks})
  writeFileSync(join(dir,'index.md'),md,'utf8')

  // Step 3: 靜態週報歸檔頁
  buildWeeklyArchivePages({weeks:snap.weeks,snapshotsDir:resolvedSnapDir,outDir:dir,rules})

  // 供 scripts/build_seo_files.py 與 CI 使用的 meta.json
  const meta={
    schema:'sao-ledger-meta-v1',
    head:result.head,
    asOf:result.asOf,
    today:result.today,
    contentHash,
    contentLastMod,
    snapshotChanged:snap.changed,
    currentWeek:snap.week,
    previousWeek:snap.previousSnapshot?.week||null,
    algorithm:`v${rules.version} · 共同作品先計分`,
    floorsCovered,
    distinctDays,
    activeContributors:ranking90.activeCount,
    totalContributors:ranking90.totalCount,
    mergedPrs:result.stats.merged,
    top10:ranking90.top10.map(a=>({
      rank:a.rank,
      name:a.name,
      login:a.login,
      total:a.total,
      githubUrl:a.githubUrl,
      role:a.role,
    })),
    weeklyWeeks:snap.weeks.map(w=>({week:w.week,date:w.date})),
  }
  writeFileSync(join(dir,'meta.json'),JSON.stringify(meta,null,2)+'\n','utf8')

  return {
    meta,
    summary,
    ranking90,
    snapshot:snap,
  }
}
