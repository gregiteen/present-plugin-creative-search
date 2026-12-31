import {it,expect,vi} from 'vitest';
import {createHash} from 'node:crypto';
import {dispatchScopedCreativeSearch} from './home-search.mjs';
const auth={type:'dashboard_session',profile_principal:'fixture-owner'},account='acct-'+createHash('sha256').update('present-home:fixture-owner').digest('hex').slice(0,16),scope={account,node:{id:'fixture-node',local:true,online:true},workspace:{id:'global'}};
const fixture={query:'Harbor',mediaType:'footage',engineId:'prelingerfootage'};
it('catalog lists exact public choices, rejects cross-owner, peer and paid before provider call',async()=>{
 const search=vi.fn();const result=await dispatchScopedCreativeSearch(auth,scope,'catalog',{}, {search});
 expect(result.mediaTypes.map(x=>x.id)).toEqual(['web','images','footage','audio','documents']);
 for(const [a,s,i] of [[auth,{...scope,account:'wrong'},fixture],[auth,{...scope,node:{local:false}},fixture],[auth,scope,{...fixture,engineId:'brave'}],[auth,scope,{...fixture,query:'bad\nquery'}],[{...auth,local:true},scope,fixture]])await expect(dispatchScopedCreativeSearch(a,s,'query',i,{search})).rejects.toThrow();
 expect(search).not.toHaveBeenCalled();
});
it('preserves exact rights and discards unsafe links, unprojected media URL, and unverified type',async()=>{
 const search=vi.fn().mockResolvedValue({ok:true,results:[{title:'Harbor',url:'https://archive.org/details/fixture',snippet:'Metadata',meta:{license:'CC BY-SA 4.0',rightsStatus:'provider-asserted',shareAlike:true,thirdPartyAudioNotice:true,licenseUrl:'https://creativecommons.org/licenses/by-sa/4.0/',media_url:'https://example.invalid/track.mp3'}},{title:'Unsafe',url:'http://127.0.0.1/private'}]});
 const r=await dispatchScopedCreativeSearch(auth,scope,'query',fixture,{search});
 expect(r.results).toHaveLength(1);expect(r.results[0].meta).toMatchObject({shareAlike:true,thirdPartyAudioNotice:true,rightsStatus:'provider-asserted'});expect(JSON.stringify(r)).not.toContain('track.mp3');
 const audio=await dispatchScopedCreativeSearch(auth,scope,'query',{query:'A "sound"',mediaType:'audio',engineId:'auto'},{search});
 expect(search.mock.lastCall[1]).toMatch(/^mediatype:audio AND "/);expect(audio.results).toHaveLength(0);
});
it('cancellation propagates through actual provider metadata fetch signal',async()=>{
 const ctl=new AbortController();let started;const wait=new Promise(r=>started=r);
 const pending=dispatchScopedCreativeSearch(auth,scope,'query',{query:'Lake',mediaType:'web',engineId:'wikipedia'},{signal:ctl.signal,fetchImpl:(_u,o)=>new Promise((_r,j)=>{started();o.signal.addEventListener('abort',()=>j(Error('cancelled')),{once:true});})});
 await wait;ctl.abort();await expect(pending).rejects.toMatchObject({code:'search-cancelled'});
});
