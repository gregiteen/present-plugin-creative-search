// Direct owner public metadata query; no generic CLI, paid/keyed adapters, binaries or arbitrary URL.
import {createHash} from 'node:crypto';
import {listSources,searchSource} from './sources.mjs';
const engines={
 web:['wikipedia','loc','internetarchive'],
 images:['openverse','commons'],
 footage:['prelingerfootage','commonsfootage','nasafootage'],
 audio:['internetarchive'],
 documents:['dnb','loc','openlibrary','internetarchive','crossref','arxiv','chroniclingamerica'],
};
const defaults={web:['wikipedia'],images:['openverse'],footage:['prelingerfootage','commonsfootage'],audio:['internetarchive'],documents:['loc']};
const own=(o,k)=>Object.hasOwn(o,k);
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>own(o,k));
const safeError=(status,code)=>Object.assign(Error('Creative Search unavailable'),{status,code});
const opaqueAccount=auth=>'acct-'+createHash('sha256').update('present-home:'+String(auth.profile_principal)).digest('hex').slice(0,16);
function verify(auth,scope){
 if(!['dashboard_session','pat'].includes(auth?.type)||auth.local===true||typeof auth.profile_principal!=='string'||!auth.profile_principal||
    scope?.account!==opaqueAccount(auth)||scope?.node?.local!==true||scope.node.online!==true||scope?.workspace?.id!=='global'||scope.profile||
    (auth.type==='pat'&&!auth.scopes?.some(s=>s==='config:read'||s==='*')))throw safeError(403,'search-denied');
}
const text=(v,n=300)=>typeof v==='string'?v.replace(/[\x00-\x1f]/g,' ').slice(0,n):'';
function safePage(value){
 try{const u=new URL(value);if(u.protocol==='https:'&&!u.username&&!u.password&&!u.hash&&u.hostname&&!/^(?:localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[)/.test(u.hostname))return u.href.slice(0,1000);}catch{}
 return '';
}
const metaKeys=['license','rights','licenseBucket','rightsStatus','reuseConditions','rightsScope','availability','date','creator','credit','attributionRequired','mime','provider','collection','observedAt','licenseVersion','usageTerms','commercialEditable'];
function project(row,id,type){
 const url=safePage(row.url);if(!url||typeof row.title!=='string')return null;
 if(type==='audio'&&row.meta?.mediaType!=='audio')return null;
 const meta=Object.fromEntries(metaKeys.map(k=>[k,text(row.meta?.[k])]).filter(([,v])=>v));
 for(const k of ['licenseUrl','policyUrl'])if(safePage(row.meta?.[k]))meta[k]=safePage(row.meta[k]);
 for(const k of ['shareAlike','thirdPartyAudioNotice'])if(typeof row.meta?.[k]==='boolean')meta[k]=row.meta[k];
 return {title:text(row.title,240),url,snippet:text(row.snippet,320),source:id,mediaType:type,meta};
}
export async function dispatchScopedCreativeSearch(auth,scope,operation,input,{signal,fetchImpl=fetch,search=searchSource}={}){
 verify(auth,scope);
 if(operation==='catalog'){
  if(!exact(input,[]))throw safeError(400,'search-invalid');
  const available=listSources().filter(s=>s.kind==='api'&&s.needsKey===false);
  return {ok:true,mediaTypes:Object.keys(engines).map(id=>({id,engines:engines[id].map(n=>available.find(s=>s.id===n)).filter(Boolean).map(s=>({id:s.id,label:s.label,qualification:s.qualification||'documented public metadata'}))}))};
 }
 if(operation!=='query'||!exact(input,['query','mediaType','engineId'])||typeof input.query!=='string'||!input.query.trim()||input.query.length>300||/[\x00-\x1f]/u.test(input.query)||
    !own(engines,input.mediaType)||typeof input.engineId!=='string'||(input.engineId!=='auto'&&!engines[input.mediaType].includes(input.engineId)))throw safeError(400,'search-invalid');
 const query=input.query.trim(),type=input.mediaType,ids=input.engineId==='auto'?defaults[type]:[input.engineId];
 const deadline=AbortSignal.timeout(18000),combined=signal?AbortSignal.any([signal,deadline]):deadline;
 const boundedFetch=(url,options={})=>fetchImpl(url,{...options,redirect:'error',signal:options.signal?AbortSignal.any([combined,options.signal]):combined});
 const phrase='"'+query.replace(/[\\"]/g,' ')+'"';
 const outcomes=await Promise.all(ids.map(async id=>{
   try{
    combined.throwIfAborted();
    const q=id==='internetarchive'?(type==='audio'?'mediatype:audio AND '+phrase:type==='documents'?'mediatype:texts AND '+phrase:phrase):query;
    const data=await search(id,q,{limit:8,fetchImpl:boundedFetch,timeoutMs:17000});
    const results=(data.results||[]).map(row=>project(row,id,type)).filter(Boolean);
    return {id,ok:data.ok===true,count:results.length,results};
   }catch{return {id,ok:false,count:0,results:[]};}
 }));
 if(combined.aborted)throw safeError(503,'search-cancelled');
 const seen=new Set(),results=outcomes.flatMap(o=>o.results).filter(r=>!seen.has(r.url)&&seen.add(r.url)).slice(0,12);
 return {ok:outcomes.some(o=>o.ok),status:outcomes.every(o=>o.ok)?(results.length?'ok':'empty'):(outcomes.some(o=>o.ok)?'degraded':'error'),results,outcomes:outcomes.map(({id,ok,count})=>({id,ok,count}))};
}
