import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,mkdir} from 'node:fs/promises';
import path from 'node:path';import {pathToFileURL} from 'node:url';
import {createHmac,randomBytes} from 'node:crypto';
import {dispatchScopedCreativeSearch} from './home-search.mjs';
const root=process.cwd(),hostRoot=process.env.CSEARCH_TYPED_HOST;
if(!hostRoot)throw Error('Exact staged typed host path required');
const core=path.join(process.env.HOME,'github/total-recall');
const {chromium}=createRequire(path.join(core,'package.json'))('playwright');
const express=createRequire(path.join(core,'package.json'))('express');
const {createScopedRouter}=await import(pathToFileURL(path.join(hostRoot,'scoped-routes.mjs')));
const key=randomBytes(32),signed=createHmac('sha256',key).update('fixture-owner').digest('hex'),calls=[],auth={type:'dashboard_session',profile_principal:'fixture-owner'};
let wait=false;
const app=express().use(express.json());
app.get('/',(_req,res)=>{res.set('Set-Cookie','fixture='+signed+'; HttpOnly; SameSite=Strict; Path=/');res.send('<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}</style><script type="module">import "/home.js";import{createScopedHost}from"/scoped-host.js";const host=createScopedHost({pluginId:"creative-search",selection:{node:"fixture-node",workspace:"global"},request:async(path,init)=>{const r=await fetch(path,{method:init.method,headers:{"Content-Type":"application/json"},body:JSON.stringify(init.body),signal:init.signal,credentials:"same-origin"});const j=await r.json();if(!r.ok)throw Object.assign(Error(j.error),{code:j.code,status:r.status});return j;}});const el=document.createElement("tr-creative-search-home");el.host=host;document.body.append(el);window.fixtureHost=host;void host.resolve();</script>');});
app.get(['/home.js','/scoped-host.js'],async(req,res)=>res.set('Content-Type','application/javascript').send(await readFile(req.path==='/home.js'?path.join(root,'ui/home.js'):path.join(hostRoot,'ui/scoped-host.js'),'utf8')));
app.get('/api/plugins/creative-search/logo',async(_req,res)=>res.set('Content-Type','image/svg+xml').send(await readFile(path.join(root,'ui/logo.svg'),'utf8')));
app.use(createScopedRouter({Router:express.Router,requireAuth:(req,res,next)=>{if(req.headers.cookie!=='fixture='+signed)return res.sendStatus(401);req.auth=auth;next();},requireScope:()=>((_req,_res,next)=>next()),deps:{indexFile:async()=>'/nonexistent-fixture-index',roster:async()=>[{id:'fixture-node',name:'Fixture node',local:true,online:true},{id:'peer',name:'Peer',local:false,online:true}],resolveBrain:async(ids)=>ids.map(brainId=>({brainId,name:'Fixture workspace',brainDir:'/fixture'})),creativeSearch:(a,s,op,input,options)=>dispatchScopedCreativeSearch(a,s,op,input,{...options,search:async(id,query)=>{calls.push({id,query});if(wait)await new Promise(r=>setTimeout(r,2200));return {ok:true,results:[{title:'Fixture public record',url:'https://archive.org/details/fixture',snippet:'Example metadata',meta:{license:'CC BY-SA 4.0',rightsStatus:'provider-asserted',shareAlike:true,thirdPartyAudioNotice:true,licenseUrl:'https://creativecommons.org/licenses/by-sa/4.0/'}}]};}})}}));
const server=await new Promise(r=>{const s=app.listen(0,'127.0.0.1',()=>r(s));});let browser;
try{
 const origin='http://127.0.0.1:'+server.address().port;browser=await chromium.launch({args:['--mute-audio']});
 for(const [w,h,touch]of [[320,668,true],[390,844,true],[1440,900,false]]){
  const page=await browser.newPage({viewport:{width:w,height:h},hasTouch:touch});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(origin);const home=page.locator('tr-creative-search-home');
  await home.getByText('Ready to search.').waitFor();await home.getByRole('button',{name:'Footage',exact:true})[touch?'tap':'click']();await home.getByRole('combobox',{name:'Search engine'}).selectOption('prelingerfootage');
  await home.getByRole('textbox',{name:'Search query'}).fill('Harbor');await home.getByRole('button',{name:'Search',exact:true})[touch?'tap':'click']();await home.getByText('Fixture public record',{exact:true}).waitFor();assert.equal(calls.at(-1).id,'prelingerfootage');assert(await home.getByText('CC BY-SA 4.0',{exact:false}).isVisible());
  await page.waitForTimeout(220);const dim=await home.evaluate(el=>({client:el.clientWidth,scroll:el.shadowRoot.querySelector('main').scrollWidth,button:el.shadowRoot.querySelector('#submit').getBoundingClientRect().height}));assert(dim.scroll<=dim.client+1,JSON.stringify(dim));assert(dim.button>=48);
  if(process.env.CSEARCH_SCREENSHOT_DIR){await mkdir(process.env.CSEARCH_SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:path.join(process.env.CSEARCH_SCREENSHOT_DIR,w+'.png'),fullPage:true});}
  wait=true;await home.getByRole('textbox',{name:'Search query'}).fill('Cancel test');await home.getByRole('button',{name:'Search',exact:true})[touch?'tap':'click']();await home.getByRole('button',{name:'Cancel search'})[touch?'tap':'click']();await home.getByText('Search cancelled.').waitFor({timeout:5000});await page.waitForTimeout(2300);assert.equal(await home.locator('.card').count(),0);wait=false;
  const before=calls.length;await page.evaluate(()=>window.fixtureHost.select({account:'wrong'}));await home.getByText('Search unavailable in this selection.').waitFor();assert(await home.getByRole('button',{name:'Search',exact:true}).isDisabled());assert.equal(calls.length,before);assert.deepEqual(errors,[]);await page.close();
 }
 console.log(JSON.stringify({ok:true,actualScopedRouter:true,signedFixture:true,physicalMouse:true,physicalTouch:true,viewports:[320,390,1440],cancelled:true,crossOwnerDenied:true,providerNetworkCalls:0}));
}finally{await browser?.close();server.closeAllConnections();server.close();}
