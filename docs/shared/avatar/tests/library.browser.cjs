// ai_assisted: true, human_reviewed: false
const { chromium } = require('playwright')
const fs = require('fs'),
  http = require('http'),
  path = require('path'),
  assert = require('node:assert/strict')
const server = http.createServer((req, res) => {
  const p = path.join(process.cwd(), new URL(req.url, 'http://localhost').pathname)
  const f = p.endsWith('/') ? p + 'index.html' : p
  if (!f.startsWith(process.cwd() + '/docs/') || !fs.existsSync(f)) {
    res.writeHead(404)
    res.end()
    return
  }
  res.setHeader(
    'content-type',
    {
      js: 'text/javascript',
      mjs: 'text/javascript',
      html: 'text/html',
      css: 'text/css',
      json: 'application/json',
      jpg: 'image/jpeg',
      webp: 'image/webp',
    }[f.split('.').at(-1)] || 'application/octet-stream',
  )
  fs.createReadStream(f).pipe(res)
})
;(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const b = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
    headless: true,
    args: [
      '--mute-audio',
      '--enable-unsafe-swiftshader',
      '--use-angle=swiftshader',
      '--disable-background-networking',
    ],
  })
  try {
    const p = await b.newPage({ viewport: { width: 1400, height: 920 }, reducedMotion: 'reduce' })
    const errors = []
    p.on('pageerror', (e) => {
      console.log('pageerror', e.message)
      errors.push(e.message)
    })
    p.on('console', (m) => {
      if (m.type() === 'error') {
        console.log('error', m.text().slice(0, 220))
        errors.push(m.text())
      }
    })
    p.on('response', (r) => {
      if (r.status() >= 400) console.log('missing', r.url())
    })
    p.setDefaultTimeout(30000)
    const addr = process.env.AVATAR_OFFLINE
      ? require('node:url').pathToFileURL(process.env.AVATAR_OFFLINE).href
      : 'http://127.0.0.1:' + server.address().port + '/docs/shared/avatar/library.html'
    const shot = async (name) => {
      if (process.env.AVATAR_SCREENSHOTS)
        await p.screenshot({ path: process.env.AVATAR_SCREENSHOTS + '/' + name + '.png' })
    }
    if (process.env.AVATAR_OFFLINE) await p.context().setOffline(true)
    await p.goto(addr)
    await p.waitForSelector('.card')
    await p.waitForFunction(() =>
      Array.from(document.querySelectorAll('img'))
        .slice(0, 4)
        .every((i) => i.complete),
    )
    await shot('home')
    if (!process.env.AVATAR_OFFLINE) {
      assert.equal(
        await p.evaluate(async () => {
          const m = await (await fetch('./catalog.json')).json()
          const loader = (await import('../models/rig-loader.js')).getSmartGltfLoader()
          const T = await import('three')
          let total = 0
          for (const a of m.assets.filter((a) => a.type !== 'reference')) {
            const g = await loader.loadAsync('../../' + a.path.slice(5))
            const box = new T.Box3().setFromObject(g.scene)
            if (box.isEmpty() || !Number.isFinite(box.max.y)) throw Error(a.path)
            total++
          }
          return total
        }),
        42,
      )
    }
    const open = async (key) => {
      await p.evaluate((k) => (location.hash = 'item/' + encodeURIComponent(k)), key)
      await p.waitForSelector('dialog[open] .tools button')
      await p.waitForTimeout(130)
    }
    const close = async () => {
      await p.locator('#close').click()
      await p.waitForSelector('dialog[open]', { state: 'hidden' })
    }
    await p.locator('#q').fill('M11')
    assert.equal(await p.locator('.card').count(), 2)
    await p.locator('.card a[href*="legacy"]').click()
    await p.waitForSelector('dialog[open]')
    assert.equal(await p.locator('dialog canvas, dialog [download]').count(), 0)
    await close()
    await p.locator('#q').fill('')
    await open('weapon_liberator_paladin_shield')
    assert.match(await p.locator('#mount').innerText(), /左前臂/)
    await close()
    await open('npc_intel_ranger')
    await shot('model')
    await close()
    await open('avatar@2/SkillSlant')
    await p.locator('.tools button', { hasText: '+1 格' }).click()
    await shot('motion')
    assert.ok(Number(await p.getByLabel('動畫秒數').inputValue()) > 0)
    await p.locator('.tools button', { hasText: '−1 格' }).click()
    assert.equal(Number(await p.getByLabel('動畫秒數').inputValue()), 0)
    await p.getByRole('button', { name: '骨架', exact: true }).click()
    await p.getByRole('button', { name: '播放', exact: true }).click()
    await p.waitForFunction(() => document.querySelector('.tools input').valueAsNumber > 0)
    await p.getByLabel('角色骨架').selectOption('11')
    await p.waitForSelector('.viewport span:text("11 骨")')
    await close()
    await open('hero_asuna')
    await p.locator('.tools button', { hasText: '微笑' }).click()
    await p.getByLabel('模型精細度').selectOption('low')
    await p.waitForSelector('.viewport span:text("遠距版")')
    await close()
    await p.setViewportSize({ width: 390, height: 844 })
    await shot('mobile')
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await p.getByRole('button', { name: '鐵匠', exact: true }).click()
    assert.equal(await p.locator('.card').count(), 4)
    await p.locator('.card a').first().click()
    await p.waitForSelector('.tools button')
    await shot('mobileDetail')
    await close()
    await p.locator('nav a[href="#ai"]').click()
    await p.waitForSelector('#prompt')
    await p.locator('#give').click()
    await p.waitForSelector('#toast:text("已複製")')
    console.log(
      'AI text',
      await p
        .locator('#prompt')
        .innerText()
        .then((s) => s.length),
    )
    await p.locator('#task').selectOption('5')
    assert.match(await p.locator('#prompt').innerText(), /TurnLeft/)
    await p.locator('nav a[href="#make"]').click()
    await p.waitForSelector('#extra .flow')
    await p.locator('nav a[href="#home"]').click()
    await p.waitForSelector('#cards .card')
    await p.locator('.fav').first().click()
    await p.locator('#saved').click()
    assert.equal(await p.locator('.card').count(), 1)
    console.log('DONE', errors.length)
    assert.equal(errors.length, 0)
  } finally {
    await b.close()
  }
})()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => server.close())
