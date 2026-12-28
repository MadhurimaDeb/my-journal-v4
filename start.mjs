// Desktop test harness for one tester. Never run this as a hosted service.
import {createServer} from 'node:http'
import {fileURLToPath} from 'node:url'
import {join, dirname} from 'node:path'
import fs from 'node:fs'
import {spawn} from 'node:child_process'

const [major, minor] = process.versions.node.split('.').map(Number)
if (major < 22 || (major === 22 && minor < 13) || (major === 23 && minor < 4)) {
  console.error('Install Node.js 24 LTS or later, then start My Journal again.')
  process.exit(1)
}
const {DatabaseSync} = await import('node:sqlite')
const root = dirname(fileURLToPath(import.meta.url))
process.chdir(root)
const host = '127.0.0.1'
const profiles = ['creator', 'member', 'guest'].map((name, i) => ({
  name, email: name+'@example.test', uid: 'local-v4-'+name,
  port: 43140+i, origin: 'http://'+host+':'+(43140+i)
}))
const origins = Object.fromEntries(profiles.map(p => [p.email, p.origin]))
const creator = profiles[0]
process.env.JOURNAL_OWNER = creator.email
await import('./build.mjs')
const {default: worker} = await import('./dist/server/index.js')

function storage(folder) {
  fs.mkdirSync(folder,{recursive:true,mode:0o700})
  const db = new DatabaseSync(join(folder, 'journal.sqlite'))
  db.exec('PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS local_migrations(name TEXT PRIMARY KEY); CREATE TABLE IF NOT EXISTS local_files(key TEXT PRIMARY KEY, data BLOB NOT NULL)')
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      db.exec('COMMIT')
      return result
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  transaction(() => {
    const done = name => db.prepare('SELECT name FROM local_migrations WHERE name=?').get(name)
    const record = name => db.prepare('INSERT INTO local_migrations VALUES(?)').run(name)
    for (const name of fs.readdirSync('drizzle').filter(f => /^\d+_.+\.sql$/.test(f)).sort()) {
      if (done(name)) continue
      db.exec(fs.readFileSync(join('drizzle', name),'utf8'))
      record(name)
    }
    if (done('sample-accounts')) return
    for (const p of profiles.slice(0,2)) {
      db.prepare('INSERT INTO plans VALUES(?,?,?)').run(p.email, 'Lifetime', 253402300799000)
    }
    db.prepare('INSERT INTO rooms VALUES(?,?,?,?)').run('sample-trip','A weekend in Goa','Trip',creator.email)
    for (const [i,p] of profiles.entries()) {
      db.prepare('INSERT INTO seats VALUES(?,?,?,?,NULL,0)').run('sample-trip',p.email,p.uid,['Owner','Member','Guest'][i])
    }
    record('sample-accounts')
  })
  return {
    close: () => db.close(),
    DB: {
      prepare(sql) {
        const statement = db.prepare(sql)
        let values = []
        return {
          bind(...params) {values=params;return this},
          first: () => statement.get(...values) ?? null,
          all: () => ({results:statement.all(...values)}),
          run: () => ({meta:statement.run(...values)})
        }
      },
      batch: entries => transaction(() => entries.map(entry => entry.run()))
    },
    BUCKET: {
      async put(key, body) {
        const bytes = new Uint8Array(await new Response(body).arrayBuffer())
        db.prepare('INSERT OR REPLACE INTO local_files VALUES(?,?)').run(key,bytes)
      },
      get(key) {
        const file = db.prepare('SELECT data FROM local_files WHERE key=?').get(key)
        return file ? {body:file.data} : null
      },
      delete(key) {db.prepare('DELETE FROM local_files WHERE key=?').run(key)}
    }
  }
}

function localServer(profile,env) {
  return createServer(async (req,res) => {
    const stop = (status, text) => {res.writeHead(status,{'Content-Type':'text/plain; charset=utf-8'});res.end(text)}
    try {
      if (req.headers.host !== host+':'+profile.port || !/^\/(?![\/\\])/.test(req.url)) return stop(403,'Use the address printed by My Journal.')
      if (!['GET','POST'].includes(req.method)) return stop(405,'Unsupported method')
      if (req.method==='POST' && req.headers.origin!==profile.origin) return stop(403,'Open this account first.')
      const url = new URL(req.url,profile.origin)
      if (url.origin!==profile.origin) return stop(403,'Invalid address')
      res.setHeader('X-Frame-Options','DENY')
      res.setHeader('Cache-Control','no-store')
      if (url.pathname==='/signout-with-chatgpt') {
        return stop(200,'Local test session closed. Stop the launcher to close all test accounts. Opening a local link will start another session.')
      }
      if (url.pathname==='/favicon.ico') {res.writeHead(204);return res.end()}
      const chunks = []
      let length = 0
      for await (const part of req) {
        length+=part.length
        if (length>12*1024*1024) return stop(413,'Maximum request size is 12 MB.')
        chunks.push(part)
      }
      const headers = new Headers()
      for (const key of ['origin','content-type','x-journal']) {
        if (req.headers[key]) headers.set(key,req.headers[key])
      }
      headers.set('content-length',String(length))
      headers.set('oai-authenticated-user-id',profile.uid)
      headers.set('oai-authenticated-user-email',profile.email)
      const result = await worker.fetch(new Request(url,{method:req.method,headers,
        body:req.method==='GET'?undefined:Buffer.concat(chunks)}),env)
      let body = Buffer.from(await result.arrayBuffer())
      if (result.headers.get('content-type')?.startsWith('text/html') && url.pathname!=='/offline.html') {
        let html = body.toString('utf8').replace('<title>', '<title>Local · '+profile.name+' · ')
        if (url.pathname==='/shared'||url.pathname==='/shared/') {
          html = html.replace("url=location.origin+'/shared#'", "url=("+JSON.stringify(origins)+"[result.email]||location.origin)+'/shared#'")
        }
        body = Buffer.from(html)
      }
      res.writeHead(result.status,Object.fromEntries(result.headers))
      res.end(body)
    } catch (error) {
      console.error('Local request failed',error.message)
      if (!res.headersSent) stop(500,'Local save unavailable. Check the launcher window.')
      else res.end()
    }
  })
}

export async function start(folder=join(root,'.local-data')) {
  const env = storage(folder)
  const servers = profiles.map(p => localServer(p,env))
  const close = async () => {
    await Promise.all(servers.filter(s=>s.listening).map(s=>new Promise(done=>s.close(done))))
    env.close()
  }
  try {
    for (const [i,server] of servers.entries()) {
      await new Promise((ok,fail) => {
        server.once('error',fail)
        server.listen(profiles[i].port,host,()=>{server.off('error',fail);ok()})
      })
    }
  } catch(error) {
    await close()
    throw error
  }
  return {close,profiles}
}
if (process.argv[1]===fileURLToPath(import.meta.url)) {
  let running
  try {running = await start()}
  catch(error) {
    console.error(error.code==='EADDRINUSE' ? 'A test port is busy. Close the earlier launcher or free ports 43140–43142, then try again.' : error.message)
    process.exit(1)
  }
  console.log('\nMy Journal V4 · local testing only\n')
  for(const p of profiles) console.log(p.name.padEnd(9),p.origin)
  console.log('\nUse sample data only. Wait for Saved before closing. Press Control+C to stop.\n')
  for(const signal of ['SIGINT','SIGTERM']) process.once(signal,async()=>{await running.close();process.exit(0)})
  if (process.argv.includes('--open')) {
    const [tool,...args] = process.platform==='darwin' ? ['open',creator.origin] :
      process.platform==='win32' ? ['explorer.exe',creator.origin] : ['xdg-open',creator.origin]
    const child=spawn(tool,args,{stdio:'ignore',detached:true})
    child.on('error',()=>console.log('Open '+creator.origin+' in your browser.'))
    child.unref()
  }
}
