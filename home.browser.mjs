import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseHomeSearch} from './cli.mjs';
const root=process.cwd(), hostRoot=process.env.PRESENT_HOME_HOST||path.join(process.env.HOME,'github/tr-plugin-vibebrain-remote');
const core=process.env.PLAYWRIGHT_HOST||path.join(process.env.HOME,'github/total-recall');
const {chromium}=createRequire(path.join(core,'package.json'))('playwright');
const {validateOperation}=await import(pathToFileURL(path.join(hostRoot,'scoped-bridge.mjs')).href);
const manifest=JSON.parse(await readFile(path.join(root,'plugin.json'),'utf8')),calls=[];
const descriptor={valid:true,id:'creative-search',manifest};for(const op of ['fetch','config','remember','query','source','deep'])assert.throws(()=>validateOperation(descriptor,op,[]));assert.throws(()=>validateOperation(descriptor,'home-settings',['unexpected']));
const scope={node:{id:'local',name:'Fixture node',local:true},workspace:{id:'global',name:'Fixture workspace'},account:'operator'};
const server=createServer(async(req,res)=>{
 if(req.url==='/'){res.setHeader('Content-Type','text/html');res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#ede6e5}</style><script type="module">import "/home.js";import {createScopedHost} from "/scoped-host.js";const host=createScopedHost({pluginId:"creative-search",selection:{node:"local",workspace:"global"},request:async(path,init)=>{const r=await fetch(path,{method:init.method,headers:{"Content-Type":"application/json"},body:JSON.stringify(init.body)});const j=await r.json();if(!r.ok)throw Object.assign(Error(j.error),{code:j.code,status:r.status});return j;}});const el=document.createElement("tr-creative-search-home");el.setAttribute("data-host-surface","compact-drawer");el.host=host;document.body.append(el);window.fixtureHost=host;void host.resolve();</script>');return;}
 if(req.url==='/home.js'||req.url==='/scoped-host.js'){res.setHeader('Content-Type','text/javascript');res.end(await readFile(req.url==='/home.js'?path.join(root,'ui/home.js'):path.join(hostRoot,'ui/scoped-host.js')));return;}
 if(req.url?.startsWith('/api/present-home/')){try{let body='';for await(const chunk of req)body+=chunk;const b=JSON.parse(body||'{}');res.setHeader('Content-Type','application/json');if(b.scope.node==='denied'){res.statusCode=403;res.end(JSON.stringify({code:'grant-denied',error:'Denied fixture'}));return;}if(req.url.endsWith('/scope')){res.end(JSON.stringify({scope,scopeKey:'fixture'}));return;}const {operation,args}=b;validateOperation({valid:true,id:'creative-search',manifest},operation,args);assert(manifest.native_home_reads.includes(operation));calls.push({operation,args});
 let result;if(operation==='sources')result={ok:true,sources:[{id:'internetarchive',label:'Internet Archive',kind:'api',needsKey:false,categories:['archives'],qualification:'live-verified metadata search'}]};
 else if(operation==='home-search'){const parsed=parseHomeSearch(args);assert(parsed.includes('German records 1832'));result={ok:true,results:[{title:'Fixture archive result',url:'https://example.invalid/item',snippet:'Fixture evidence only.',source:'Archive',meta:{license:'Public domain',date:'1832'}}]};}
 else if(operation==='home-settings')result={ok:true,endpointConfigured:true,defaultLang:'en',maxResults:10,timeoutMs:10000};
 else if(operation==='categories')result={ok:true,categories:['general','news']};
 else result={ok:true,engines:['Fixture engine'],status:'ok',count:1,ms:10};
 res.end(JSON.stringify({scopeKey:'fixture',result}));}catch(e){res.statusCode=e.status||400;res.end(JSON.stringify({error:e.message,code:e.code}));}return;}res.statusCode=404;res.end();
});
let browser;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--mute-audio']});
 for(const [w,h,dark] of [[360,800,false],[390,844,true],[1440,900,false],[1440,900,true]]){
  const page=await browser.newPage({viewport:{width:w,height:h}});let errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(origin);const home=page.locator('tr-creative-search-home');await page.waitForFunction(()=>document.querySelector('tr-creative-search-home').shadowRoot.getElementById('catalog-status').textContent.includes('1 archive and 0 footage sources.'));await home.evaluate((el,dark)=>el.setAttribute('data-theme',dark?'dark':'light'),dark);
  await home.getByRole('textbox',{name:'Search query'}).fill('German records 1832');await home.getByRole('button',{name:'Search',exact:true}).click();await home.getByText('Fixture archive result',{exact:true}).waitFor();assert.equal(await home.getByRole('link',{name:'Open source record: Fixture archive result'}).getAttribute('href'),'https://example.invalid/item');
  const source=home.locator('.source');await source.click({button:'right'});assert(await home.getByRole('button',{name:'Copy source'}).isVisible());await source.focus();await page.keyboard.press('Escape');assert.equal(await home.getByRole('button',{name:'Copy source'}).isVisible(),false);
  const dims=await home.evaluate(el=>({width:el.clientWidth,scroll:el.shadowRoot.querySelector('main').scrollWidth,height:el.shadowRoot.querySelector('#search').getBoundingClientRect().height,radius:getComputedStyle(el.shadowRoot.querySelector('#search')).borderTopLeftRadius,stage:getComputedStyle(el).backgroundColor}));assert(dims.scroll<=dims.width+1,JSON.stringify(dims));assert(dims.height>=48);assert.equal(dims.radius,'14px');
  if(process.env.CSEARCH_SCREENSHOT_DIR){await mkdir(process.env.CSEARCH_SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:path.join(process.env.CSEARCH_SCREENSHOT_DIR,w+'-'+(dark?'dark':'light')+'.png'),fullPage:true});}
  await page.evaluate(()=>window.fixtureHost.select({node:'denied'}));await page.waitForFunction(()=>document.querySelector('tr-creative-search-home').shadowRoot.getElementById('catalog-status').textContent==='Selected scope unavailable.');assert.equal(await home.locator('.source').count(),0);assert(await home.getByRole('button',{name:'Search',exact:true}).isDisabled());assert.deepEqual(errors,[]);await page.close();
 }
 console.log(JSON.stringify({ok:true,viewports:[360,390,1440],themes:['light','dark'],actualScopedHost:true,validatedTypedQuery:true,staleScopeCleared:true,contextMenu:true,networkProviderCalls:0,operations:[...new Set(calls.map(x=>x.operation))]}));
}finally{await browser?.close();server.closeAllConnections();server.close();}
