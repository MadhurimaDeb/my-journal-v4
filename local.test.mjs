import {start} from './start.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {join} from 'node:path'

const folder = fs.mkdtempSync(join(process.cwd(),'.test-journal-'))
let server
try {
  server = await start(folder)
  const [owner,member,guest] = server.profiles.map(p=>p.origin)
  const page = (origin,route='/')=>fetch(origin+route,{headers:{connection:'close'}})
  const post = (origin,route,body,from=origin)=>fetch(origin+route,{method:'POST',headers:{connection:"close",origin:from,'x-journal':'7'},body})
  const shared = (origin,op,options={})=>post(origin,'/api/shared',JSON.stringify({op,room:'sample-trip',...options}))
  const personal = (origin,op,body)=>post(origin,'/api/personal?op='+op,body)
  assert.match(await (await page(owner)).text(),/Admin portal/)
  assert.doesNotMatch(await (await page(member)).text(),/Admin portal/)
  assert.doesNotMatch(await (await page(guest)).text(),/Admin portal|Daily thoughts/)
  assert.equal((await page(guest,'/manage')).status,403)
  assert.equal((await page(guest,'/journal')).status,403)
  assert.equal((await page(member,'/manage')).status,403)
  assert.equal((await personal(guest,'status')).status,403)
  assert.equal((await post(owner,'/api/personal?op=status','',member)).status,403)
  assert.equal((await shared(guest,'invite',{email:'test@example.test'})).status,403)
  assert.equal((await (await shared(guest,'list')).json()).rooms.length,1)
  const room=await (await shared(owner,'create',{kind:'Study',name:'Sample'})).json()
  const invitation=await (await shared(owner,'invite',{room:room.id,email:'member@example.test'})).json()
  assert.ok(invitation.token)
  assert.equal((await shared(member,'accept',{token:invitation.token})).status,200)
  assert.equal((await shared(guest,'read',{room:room.id})).status,403)
  const snapshot=JSON.stringify({format:'my-journal-v4',version:1,profiles:[{entries:{}}]})
  assert.equal((await personal(owner,'save&rev=0',snapshot)).status,200)
  const fd=new FormData()
  for (const [key,value] of Object.entries({op:'post',room:'sample-trip',kind:'File',body:'Test ticket'})) fd.set(key,value)
  fd.set('file',new Blob(['sample ticket']),'sample.txt')
  assert.equal((await post(member,'/api/shared',fd)).status,200)
  await server.close()
  server=null
  server = await start(folder)
  assert.equal(await (await personal(owner,'read&rev=1')).text(),snapshot)
  assert.equal((await (await personal(member,'status')).json()).rev,0)
  const info = await (await shared(guest,'read')).json()
  assert.equal(info.posts.length,1)
  assert.equal(await (await shared(guest,'download',{id:info.posts[0].id})).text(),'sample ticket')
  console.log('Local launch, access checks, invitations, file sharing and restart passed.')
} finally {
  if (server) await server.close()
  fs.rmSync(folder,{recursive:true,force:true})
}
