// Диагностика: вычисленные стили и геометрия ключевых элементов.
// Запуск: node scripts/probe.mjs --w 1440 --selector ".crystal"
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'

const args = process.argv.slice(2)
const getArg = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i === -1 ? fallback : args[i + 1]
}
const width = Number(getArg('w', 1440))
const height = Number(getArg('h', 900))
const expression = getArg('expr', null)

const root = resolve(process.cwd())
const port = Number(getArg('port', 8124))

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' }
const server = createServer(async (req, res) => {
  try {
    const p = decodeURIComponent((req.url || '/').split('?')[0])
    const f = join(root, p === '/' ? 'index.html' : p)
    const body = await readFile(f)
    res.writeHead(200, { 'Content-Type': TYPES[extname(f).toLowerCase()] || 'application/octet-stream' }).end(body)
  } catch {
    res.writeHead(404).end('nf')
  }
})
await new Promise((r) => server.listen(port, '127.0.0.1', r))

const browser = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((p) => existsSync(p))

const profile = join(tmpdir(), `cdp-probe-${process.pid}`)
const child = spawn(browser, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' })

let wsUrl
for (let i = 0; i < 200 && !wsUrl; i++) {
  try {
    const txt = await readFile(join(profile, 'DevToolsActivePort'), 'utf8')
    const p = txt.split('\n')[0]
    const j = await (await fetch(`http://127.0.0.1:${p}/json/version`)).json()
    wsUrl = j.webSocketDebuggerUrl
  } catch {}
  if (!wsUrl) await new Promise((r) => setTimeout(r, 200))
}

const ws = new WebSocket(wsUrl)
await new Promise((r) => ws.addEventListener('open', r, { once: true }))
let seq = 0
const pending = new Map()
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data)
  if (m.id && pending.has(m.id)) {
    const { res, rej } = pending.get(m.id)
    pending.delete(m.id)
    m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result)
  }
})
const send = (method, params = {}, sessionId) =>
  new Promise((res, rej) => {
    const id = ++seq
    pending.set(id, { res, rej })
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }))
  })

const t = await send('Target.getTargets')
const page = t.targetInfos.find((x) => x.type === 'page')
const { sessionId } = await send('Target.attachToTarget', { targetId: page.targetId, flatten: true })
const call = (m, p) => send(m, p, sessionId)

await call('Page.enable')
await call('Runtime.enable')
await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
await call('Page.navigate', { url: `http://127.0.0.1:${port}/index.html` })
await new Promise((r) => setTimeout(r, 1800))

const probe = `(() => {
  const out = {};
  const css = [...document.styleSheets].map(s => {
    try { return { href: s.href && s.href.split('/').pop(), rules: s.cssRules.length } }
    catch(e) { return { href: s.href, err: String(e) } }
  });
  out.sheets = css;
  out.bodyBg = getComputedStyle(document.body).backgroundColor;
  out.bodyFont = getComputedStyle(document.body).fontFamily;
  const pick = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return { sel, w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y),
      display: cs.display, fontSize: cs.fontSize, bg: cs.backgroundColor, color: cs.color,
      position: cs.position, zIndex: cs.zIndex, gridTemplateColumns: cs.gridTemplateColumns, overflow: cs.overflow };
  };
  out.el = ['.top', '.hero', '.hero-grid', '.hero h1', '.hero-role', '.dossier', '.facts', '.step', '.sec-head', '.project', '.matrix', '.callout']
    .map(pick);
  const svg = document.querySelector('.mark svg');
  if (svg) { const r = svg.getBoundingClientRect(); out.markSvg = { w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y) }; }
  const cry = document.querySelector('.crystal');
  if (cry) { const r = cry.getBoundingClientRect(); out.crystal = { w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y) }; }
  out.docH = document.documentElement.scrollHeight;
  out.errors = window.__errs || [];
  return JSON.stringify(out, null, 1);
})()`

const res = await call('Runtime.evaluate', { expression: expression ?? probe, returnByValue: true, awaitPromise: true })
console.log(res.result.value ?? JSON.stringify(res))

ws.close()
child.kill()
server.close()
process.exit(0)
