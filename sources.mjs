/**
 * Creative Search — universal free-source adapters.
 *
 * Each adapter queries one public, key-free API (or a configured SearXNG bang)
 * and returns normalized { title, url, snippet, source, meta } results. Paid or
 * rate-limited sources fall back to SearXNG bangs or report an honest error.
 */

const stripTags = value => String(value ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const decode = value => String(value ?? '')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (whole, n) => { const cp = Number(n); return Number.isSafeInteger(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : whole; });

const UA = 'Present-CreativeSearch/2.4.0 (+https://github.com/gregiteen/tr-plugin-creative-search)';

async function getJson(url, fetchImpl, timeoutMs = 12000) {
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs), headers: { accept: 'application/json', 'user-agent': UA } });
  if (!res.ok) {
    const error = new Error(`HTTP ${res.status}`);
    error.status = res.status;
    throw error;
  }
  try { return await res.json(); }
  catch { const error = new Error('Expected JSON response from search provider'); error.status = res.status; throw error; }
}

async function getText(url, fetchImpl, timeoutMs = 12000) {
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs), headers: { 'user-agent': UA } });
  if (!res.ok) {
    const error = new Error(`HTTP ${res.status}`);
    error.status = res.status;
    throw error;
  }
  return res.text();
}

const clamp = (value, min, max) => Math.min(Math.max(Number(value) || 0, min), max);

function xmlBlocks(text, tag) {
  return [...String(text).matchAll(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'g'))].map(match => match[1]);
}
function xmlValue(block, tag) {
  return decode(stripTags(block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`))?.[1] ?? ''));
}

// These adapters return public catalogue metadata only. A rights statement is
// provider-supplied evidence, not a grant to download or redistribute a work.
const asList = v => Array.isArray(v) ? v : v == null ? [] : [v];
const textField = v => decode(stripTags(asList(v).join('; '))).slice(0, 300);
function publicUrl(value) {
  try {
    const url = new URL(value);
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch {}
  return null;
}
function endpoint(base, params) {
  const url = new URL(base);
  for (const [key, value] of Object.entries(params)) for (const v of asList(value)) url.searchParams.append(key, String(v));
  return url.href;
}
function requireRows(value, label, error) {
  const hasError = Array.isArray(error) ? error.length > 0 : Boolean(error);
  if (hasError || !Array.isArray(value)) throw new Error(label + ': ' + (hasError ? textField(error) : 'unexpected response shape'));
  return value;
}
function resultEnvelope(rows, total, label, sourceRows) {
  if (!rows.length && (sourceRows.length || Number(total) > 0)) throw new Error(label + ': response contains no usable item links');
  return { results: rows, total: total != null && Number.isSafeInteger(Number(total)) && Number(total) >= rows.length ? Number(total) : rows.length };
}
async function locCatalogue(query, { limit, fetchImpl }, source, collection) {
  const url = endpoint(collection ? 'https://www.loc.gov/collections/chronicling-america/' : 'https://www.loc.gov/search/', {q:query, fo:'json', c:clamp(limit,1,25), at:'results,pagination'});
  const data = await getJson(url, fetchImpl, 20000);
  const rows = requireRows(data.results, 'Library of Congress', data.error || data.errors);
  const records = rows.filter(item => publicUrl(item.id || item.url)).map(item => ({
    title: textField(item.title) || 'Library of Congress record', url: publicUrl(item.id || item.url),
    snippet: textField(item.description || item.extract || item.subject), source,
    meta: { date: textField(item.date), format: textField(item.original_format), collection: textField(item.partof), rights: textField(item.rights), availability: 'catalogue metadata; inspect item record' },
  }));
  return resultEnvelope(records, data.pagination?.total, 'Library of Congress', rows);
}
// Footage metadata only: never retrieve media files or assume collection-wide copyright clearance.
function footageLicense(value, label, restrictions = '') {
  if (restrictions || /\b(?:noncommercial|non-commercial|no derivatives|all rights reserved|restricted)\b/i.test(label)) return null;
  const url = publicUrl(value);
  if (!url) return null;
  const u = new URL(url);
  if (u.hostname !== 'creativecommons.org' || u.search || u.hash) return null;
  const path = u.pathname.replace(/\/$/, '');
  const cc = path.match(/^\/licenses\/(by|by-sa)\/(1\.0|2\.0|2\.5|3\.0|4\.0)$/);
  const pd = /^\/(?:publicdomain\/(?:zero|mark)\/1\.0|licenses\/publicdomain)$/.test(path);
  if (!cc && !pd) return null;
  if (/\bCC BY-(?:NC|ND)\b/i.test(label) || (cc && /public domain|CC0/i.test(label)) || (pd && /CC BY/i.test(label)) || (cc?.[1] === 'by' && /share.?alike|BY-SA/i.test(label))) return null;
  const shareAlike = cc?.[1] === 'by-sa';
  return {
    licenseUrl: u.href, license: label || (pd ? 'Provider public-domain designation' : 'CC ' + cc[1].toUpperCase() + ' ' + cc[2]),
    commercialEditable: 'conditional', licenseBucket: shareAlike ? 'share-alike' : pd ? 'public-domain' : 'attribution', shareAlike: Boolean(shareAlike), rightsStatus: 'provider-asserted',
    rightsScope: 'visual-work copyright metadata only; verify rights in audio, third-party content, releases, and jurisdiction',
    reuseConditions: shareAlike ? 'Credit creator, link license, identify changes; adapted work must use compatible license.' : pd
      ? 'Verify public-domain designation, provenance and relevant jurisdiction.' : 'Credit creator, link license and identify changes.',
    observedAt: new Date().toISOString(),
  };
}

async function commonsFootage(query, { limit, fetchImpl }) {
  const u = endpoint('https://commons.wikimedia.org/w/api.php', {
    action:'query', generator:'search', gsrsearch: query + ' filetype:video', gsrnamespace:6,
    gsrlimit:clamp(limit * 3,1,50), prop:'imageinfo',
    iiprop:'url|mime|mediatype|extmetadata',
    iiextmetadatafilter:'LicenseShortName|LicenseUrl|UsageTerms|Artist|Credit|AttributionRequired|ImageDescription|Restrictions',
    format:'json', formatversion:2,
  });
  const data = await getJson(u, fetchImpl);
  if (data.error) throw new Error('Wikimedia Commons: '+textField(data.error.info || data.error.code));
  if (!data.query && data.batchcomplete !== true && data.batchcomplete !== '') throw new Error('Wikimedia Commons: unexpected response shape');
  const rows = requireRows(data.query?.pages ?? [], 'Wikimedia Commons footage');
  const records = rows.sort((a,b)=>(a.index ?? 0)-(b.index ?? 0)).flatMap(row => {
    const info = row.imageinfo?.[0];
    if (!info || info.mediatype !== 'VIDEO' || !/^(?:video\/[a-z0-9.+-]+|application\/ogg)$/i.test(info.mime || '') || !Number.isInteger(row.pageid)) return [];
    const field = key => textField(info.extmetadata?.[key]?.value);
    const rights = footageLicense(field('LicenseUrl'),field('LicenseShortName'),field('Restrictions'));
    if (!rights || (!field('Artist') && !rights.licenseUrl.includes('/publicdomain'))) return [];
    const url = 'https://commons.wikimedia.org/wiki/Special:Redirect/page/' + row.pageid;
    return [{title:textField(row.title) || 'Commons footage',url,snippet:field('ImageDescription'),source:'commonsfootage',
      meta:{id:String(row.pageid),mediaType:'video',mime:info.mime,creator:field('Artist'),credit:field('Credit'),attributionRequired:field('AttributionRequired'),...rights}}];
  });
  return {results:records.slice(0,limit),total:records.length};
}

async function prelingerFootage(query, { limit, fetchImpl }) {
  // Literal user words only; collection and media type are server AND client constraints.
  const literal = String(query).replace(/[\\"]/g,' ').trim();
  const u = endpoint('https://archive.org/advancedsearch.php', {q:'collection:prelinger AND mediatype:movies AND licenseurl:* AND "'+literal+'"',output:'json',rows:clamp(limit * 3,1,50),page:1,
    'fl[]':['identifier','title','creator','date','mediatype','collection','description','rights','licenseurl']});
  const data=await getJson(u,fetchImpl);
  const rows=requireRows(data.response?.docs,'Prelinger footage',data.error || data.responseHeader?.status && 'provider search error');
  const records=rows.flatMap(row=>{
    if (row.mediatype !== 'movies' || !asList(row.collection).includes('prelinger') || typeof row.identifier !== 'string' || !/^[A-Za-z0-9._-]+$/.test(row.identifier)) return [];
    const links=asList(row.licenseurl);
    // Multiple competing licenses and unexplained rights assertions need manual review.
    if (links.length !== 1 || (row.rights && !/^(public domain|cc0|cc by(?:-sa)? [\d.]+)$/i.test(textField(row.rights)))) return [];
    const rights=footageLicense(links[0],textField(row.rights));
    if (!rights || (!textField(row.creator) && !rights.licenseUrl.includes('/publicdomain'))) return [];
    return [{title:textField(row.title)||row.identifier,url:'https://archive.org/details/'+encodeURIComponent(row.identifier),snippet:textField(row.description),source:'prelingerfootage',
      meta:{id:row.identifier,mediaType:'video',catalogueMediaType:'movies',creator:textField(row.creator),credit:textField(row.creator),date:textField(row.date),...rights}}];
  });
  return {results:records.slice(0,limit),total:records.length};
}

async function nasaFootage(query, {limit,fetchImpl}) {
  const u=endpoint('https://images-api.nasa.gov/search',{q:query,media_type:'video',page_size:clamp(limit,1,25)});
  const data=await getJson(u,fetchImpl);
  const rows=requireRows(data.collection?.items,'NASA Image and Video Library', data.error);
  const records=rows.flatMap(row=>{
    const item=row.data?.[0];
    if (item?.media_type !== 'video' || !/^[A-Za-z0-9._-]+$/.test(item.nasa_id || '')) return [];
    // General NASA policy is NOT an item license, particularly for supplied soundtracks.
    return [{title:textField(item.title)||item.nasa_id,url:'https://images.nasa.gov/details/'+encodeURIComponent(item.nasa_id),snippet:textField(item.description),source:'nasafootage',
      meta:{id:item.nasa_id,mediaType:'video',creator:textField(item.photographer||item.center),credit:textField(item.secondary_creator||item.center),date:textField(item.date_created),
        rightsStatus:'manual-review',commercialEditable:'unverified',policyUrl:'https://www.nasa.gov/nasa-brand-center/images-and-media/',
        rightsScope:'general NASA policy only, no item-specific license; verify third-party footage, soundtrack, publicity and logo rights',
        thirdPartyAudioNotice:/music provided|production music|soundtrack|music courtesy/i.test(item.description || ''),observedAt:new Date().toISOString()}}];
  });
  return {results:records,total:records.length};
}

/** Public key-free API adapters. Reachability varies by provider; errors stay explicit. */
export const API_ADAPTERS = {
  prelingerfootage: {
    label:'Prelinger Archive footage', categories:['footage'], description:'Movie-only metadata with explicit compatible item license, not collection-wide permission; rights review required',
    qualification:'provider metadata verified; rights conditional',search:prelingerFootage,
  },
  commonsfootage: {
    label:'Wikimedia Commons footage', categories:['footage'], description:'Video-only file-page metadata with explicit compatible CC license; attribution and ShareAlike recorded',
    qualification:'provider metadata verified; rights conditional',search:commonsFootage,
  },
  nasafootage: {
    label:'NASA Image and Video Library', categories:['footage-review'], description:'Video metadata discovery only; NASA policy is not item clearance, third-party music may be present',
    qualification:'provider metadata verified; manual rights review',search:nasaFootage,
  },
  internetarchive: {
    label: 'Internet Archive', categories: ['archives','history','genealogy','books','reference'],
    description: 'Public item metadata; digitization and access vary by item, not full-text person search', qualification: 'live-verified metadata search',
    async search(query, { limit, fetchImpl }) {
      const u = endpoint('https://archive.org/advancedsearch.php', { q:query, output:'json', rows:clamp(limit,1,25), page:1,
        'fl[]':['identifier','title','creator','date','mediatype','description','rights','licenseurl'] });
      const data = await getJson(u, fetchImpl);
      const rows = requireRows(data.response?.docs,'Internet Archive',data.error || data.responseHeader?.status && 'provider search error');
      const records = rows.filter(row => typeof row.identifier === 'string' && /^[A-Za-z0-9._-]+$/.test(row.identifier)).map(row => ({
        title: textField(row.title) || row.identifier, url: 'https://archive.org/details/' + encodeURIComponent(row.identifier),
        snippet: textField(row.description), source: 'internetarchive',
        meta: { identifier: row.identifier, creator: textField(row.creator), date: textField(row.date), mediaType: textField(row.mediatype), rights: textField(row.rights), licenseUrl: publicUrl(asList(row.licenseurl)[0]), availability:'item metadata only; inspect access and rights' },
      }));
      return resultEnvelope(records, data.response.numFound, 'Internet Archive', rows);
    },
  },
  dnb: {
    label: 'German National Library', categories: ['archives','history','genealogy','books','reference'],
    description: 'German bibliography via SRU; catalogue metadata, not parish registers or proof of digitization', qualification: 'live-verified metadata search',
    async search(query, { limit, fetchImpl }) {
      // Quote literal keywords in the documented SRU word index, not arbitrary CQL.
      const quoted = String(query).replace(/[\\"]/g, ' ').trim();
      const u = endpoint('https://services.dnb.de/sru/dnb', {version:'1.1',operation:'searchRetrieve',query:'WOE="'+quoted+'"',recordSchema:'oai_dc',maximumRecords:clamp(limit,1,25)});
      const xml = await getText(u, fetchImpl);
      if (!/<(?:\w+:)?searchRetrieveResponse\b/.test(xml) || /<(?:\w+:)?diagnostic\b/.test(xml)) throw new Error('German National Library: SRU diagnostic or unexpected response');
      const countText = xml.match(/<(?:\w+:)?numberOfRecords>(\d+)<\/(?:\w+:)?numberOfRecords>/)?.[1];
      if (countText === undefined) throw new Error('German National Library: missing record count');
      const rows = [...xml.matchAll(/<(?:\w+:)?record(?=[\s>])[^>]*>([\s\S]*?)<\/(?:\w+:)?record>/g)].map(m=>m[1]);
      const records = rows.map(row => {
        const idn = row.match(/<dc:identifier\b[^>]*xsi:type="dnb:IDN"[^>]*>([0-9X]+)<\/dc:identifier>/)?.[1];
        const linkId = xmlBlocks(row,'dc:identifier').map(v=>v.match(/^https?:\/\/d-nb\.info\/([0-9X]+)(?:\/|$)/)?.[1]).find(Boolean);
        const id = idn || linkId;
        if (!id) return null;
        return {title:xmlValue(row,'dc:title') || 'DNB '+id, url:'https://d-nb.info/'+id, snippet:textField(xmlBlocks(row,'dc:creator').concat(xmlBlocks(row,'dc:publisher'))),
          source:'dnb', meta:{idn:id,date:xmlValue(row,'dc:date'),language:xmlValue(row,'dc:language'),subject:textField(xmlBlocks(row,'dc:subject')),availability:'bibliographic metadata; check holdings and digital access'}};
      }).filter(Boolean);
      return resultEnvelope(records, Number(countText), 'German National Library', rows);
    },
  },
  loc: {
    label: 'Library of Congress', categories: ['archives','history','genealogy','reference','images'],
    description: 'Public digital-collection records; not the complete library catalog', qualification: 'documented-api; live qualification pending',
    search(query, options) { return locCatalogue(query, options, 'loc', false); },
  },
  chroniclingamerica: {
    label: 'Chronicling America', categories: ['archives','history','genealogy','news'],
    description: 'Historic US newspaper collection through current LoC API; OCR and date coverage vary', qualification: 'documented-api; live qualification pending',
    search(query, options) { return locCatalogue(query, options, 'chroniclingamerica', true); },
  },
  commons: {
    label: 'Wikimedia Commons', categories: ['archives','history','images','reference'],
    description: 'Public file-page image metadata with reported license and attribution; verify each original', qualification: 'live-verified metadata search',
    async search(query, { limit, fetchImpl }) {
      const u = endpoint('https://commons.wikimedia.org/w/api.php',{action:'query',generator:'search',gsrsearch:query,gsrnamespace:6,gsrlimit:clamp(limit,1,25),prop:'imageinfo',iiprop:'url|mime|extmetadata',iiextmetadatafilter:'LicenseShortName|UsageTerms|Artist|Credit|AttributionRequired|ImageDescription',format:'json',formatversion:2});
      const data = await getJson(u, fetchImpl);
      if (data.error) throw new Error('Wikimedia Commons: '+textField(data.error.info || data.error.code));
      if (!data.query && data.batchcomplete !== true && data.batchcomplete !== '') throw new Error('Wikimedia Commons: unexpected response shape');
      const rows = requireRows(data.query?.pages ?? [], 'Wikimedia Commons');
      const records = rows.map(row => {
        const info = row.imageinfo?.[0];
        if (!info || !String(info.mime).startsWith('image/')) return null;
        const url = publicUrl(info.descriptionurl) || (Number.isInteger(row.pageid) ? 'https://commons.wikimedia.org/?curid='+row.pageid : null);
        if (!url) return null;
        const field = key => textField(info.extmetadata?.[key]?.value);
        return {title:textField(row.title) || 'Commons image',url,snippet:field('ImageDescription'),source:'commons',meta:{license:field('LicenseShortName'),usageTerms:field('UsageTerms'),creator:field('Artist'),credit:field('Credit'),attributionRequired:field('AttributionRequired'),mime:info.mime,availability:'file metadata only; verify original license'}};
      }).filter(Boolean);
      // Generator does not provide a global hit count. Filtered non-images are not errors.
      return {results:records,total:records.length};
    },
  },
  openverse: {
    label: 'Openverse images', categories: ['archives','history','images','reference'],
    description: 'Open-license image discovery across institutions; provider metadata only, verify original license', qualification: 'live-verified metadata search',
    async search(query, { limit, fetchImpl }) {
      const u = endpoint('https://api.openverse.org/v1/images/',{q:query,page_size:clamp(limit,1,20)});
      const data = await getJson(u,fetchImpl);
      const rows = requireRows(data.results,'Openverse',data.detail);
      const records = rows.map(row=>{
        const url = publicUrl(row.foreign_landing_url);
        return url ? {title:textField(row.title)||'Image record',url,snippet:textField(row.attribution),source:'openverse',meta:{creator:textField(row.creator),license:textField(row.license),licenseVersion:textField(row.license_version),licenseUrl:publicUrl(row.license_url),provider:textField(row.provider),collection:textField(row.source),availability:'indexed image metadata; verify source license'}} : null;
      }).filter(Boolean);
      return resultEnvelope(records,data.result_count,'Openverse',rows);
    },
  },
  arxiv: {
    label: 'arXiv', categories: ['science', 'academic'], description: 'arXiv preprints (Atom API)',
    async search(query, { limit, fetchImpl }) {
      const xml = await getText(`http://export.arxiv.org/api/query?search_query=${encodeURIComponent(`all:${query}`)}&max_results=${clamp(limit, 1, 50)}`, fetchImpl);
      const entries = xmlBlocks(xml, 'entry').map(entry => ({
        title: xmlValue(entry, 'title'),
        url: xmlValue(entry, 'id'),
        snippet: xmlValue(entry, 'summary').slice(0, 300),
        source: 'arxiv',
        meta: { published: xmlValue(entry, 'published'), authors: xmlBlocks(entry, 'author').map(a => xmlValue(a, 'name')).filter(Boolean).slice(0, 5) },
      }));
      return { results: entries, total: entries.length };
    },
  },
  openalex: {
    label: 'OpenAlex', categories: ['science', 'academic'], description: 'OpenAlex scholarly works (no key, shared daily budget)',
    async search(query, { limit, fetchImpl }) {
      const data = await getJson(`https://api.openalex.org/works?search=${encodeURIComponent(query)}&per-page=${clamp(limit, 1, 50)}&mailto=creative-search@local`, fetchImpl);
      const works = (data.results || []).map(work => ({
        title: work.display_name || work.title || 'Untitled',
        url: work.doi || work.id || '',
        snippet: stripTags(work.abstract_inverted_index ? Object.keys(work.abstract_inverted_index).slice(0, 60).join(' ') : `${work.publication_year || ''} ${work.primary_location?.source?.display_name || ''}`).trim(),
        source: 'openalex',
        meta: { year: work.publication_year, citedBy: work.cited_by_count, venue: work.primary_location?.source?.display_name },
      }));
      return { results: works, total: data.meta?.count ?? works.length };
    },
  },
  semanticscholar: {
    label: 'Semantic Scholar', categories: ['science', 'academic'], description: 'Semantic Scholar Graph API (rate-limited without a key; set SEMANTIC_SCHOLAR_API_KEY for higher limits)',
    async search(query, { limit, fetchImpl }) {
      const key = process.env.SEMANTIC_SCHOLAR_API_KEY;
      const data = await getJson(`https://api.semanticscholar.org/graph/v1/paper/search?query=${encodeURIComponent(query)}&limit=${clamp(limit, 1, 50)}&fields=title,url,abstract,year,authors,venue`, fetchImpl, 15000);
      const papers = (data.data || []).map(paper => ({
        title: paper.title || 'Untitled', url: paper.url || '', snippet: (paper.abstract || '').slice(0, 300), source: 'semanticscholar',
        meta: { year: paper.year, venue: paper.venue, authors: (paper.authors || []).map(a => a.name).slice(0, 5) },
      }));
      return { results: papers, total: data.total ?? papers.length, keyed: Boolean(key) };
    },
  },
  hackernews: {
    label: 'Hacker News', categories: ['tech', 'news', 'community'], description: 'Hacker News search (Algolia API)',
    async search(query, { limit, fetchImpl }) {
      const data = await getJson(`https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(query)}&hitsPerPage=${clamp(limit, 1, 50)}`, fetchImpl);
      const hits = (data.hits || []).map(hit => ({
        title: hit.title || hit.story_title || `Comment on ${hit.story_id || 'HN'}`,
        url: hit.url || `https://news.ycombinator.com/item?id=${hit.objectID}`,
        snippet: stripTags(hit._highlightResult?.title?.value || hit.comment_text || '').slice(0, 300),
        source: 'hackernews',
        meta: { points: hit.points, comments: hit.num_comments, author: hit.author, created: hit.created_at },
      }));
      return { results: hits, total: data.nbHits ?? hits.length };
    },
  },
  github: {
    label: 'GitHub', categories: ['code', 'tech'], description: 'GitHub repository search (unauthenticated; rate-limited)',
    async search(query, { limit, fetchImpl }) {
      const data = await getJson(`https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&per_page=${clamp(limit, 1, 50)}`, fetchImpl);
      if (Array.isArray(data.errors)) throw new Error(data.errors.map(e => e.message || e.resource).join('; '));
      const repos = (data.items || []).map(repo => ({
        title: repo.full_name, url: repo.html_url, snippet: (repo.description || '').slice(0, 300), source: 'github',
        meta: { stars: repo.stargazers_count, language: repo.language, updated: repo.updated_at },
      }));
      return { results: repos, total: data.total_count ?? repos.length };
    },
  },
  wikipedia: {
    label: 'Wikipedia', categories: ['general', 'reference'], description: 'Wikipedia full-text search (MediaWiki API)',
    async search(query, { limit, fetchImpl }) {
      const data = await getJson(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&srlimit=${clamp(limit, 1, 50)}&origin=*`, fetchImpl);
      const hits = (data.query?.search || []).map(item => ({
        title: item.title, url: `https://en.wikipedia.org/wiki/${encodeURIComponent(item.title.replaceAll(' ', '_'))}`,
        snippet: stripTags(item.snippet).slice(0, 300), source: 'wikipedia', meta: { pageid: item.pageid, size: item.size },
      }));
      return { results: hits, total: data.query?.searchinfo?.totalhits ?? hits.length };
    },
  },
  pubmed: {
    label: 'PubMed', categories: ['science', 'medical'], description: 'PubMed biomedical literature (NCBI E-utilities, no key)',
    async search(query, { limit, fetchImpl }) {
      const n = clamp(limit, 1, 50);
      const search = await getJson(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${encodeURIComponent(query)}&retmode=json&retmax=${n}`, fetchImpl);
      const ids = search.esearchresult?.idlist || [];
      if (!ids.length) return { results: [], total: Number(search.esearchresult?.count || 0) };
      const summary = await getJson(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=${ids.join(',')}&retmode=json`, fetchImpl);
      const results = ids.map(id => summary.result?.[id]).filter(Boolean).map(item => ({
        title: item.title || `PubMed ${item.uid}`, url: `https://pubmed.ncbi.nlm.nih.gov/${item.uid}/`,
        snippet: `${item.fulljournalname || item.source || ''} ${item.pubdate || ''}`.trim(), source: 'pubmed',
        meta: { authors: (item.authors || []).map(a => a.name).slice(0, 5), pubdate: item.pubdate, journal: item.fulljournalname || item.source },
      }));
      return { results, total: Number(search.esearchresult?.count || results.length) };
    },
  },
  openlibrary: {
    label: 'Open Library', categories: ['books', 'reference'], description: 'Open Library book search',
    async search(query, { limit, fetchImpl }) {
      const data = await getJson(`https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=${clamp(limit, 1, 50)}`, fetchImpl);
      const books = (data.docs || []).map(doc => ({
        title: doc.title || 'Untitled', url: `https://openlibrary.org${doc.key || ''}`, snippet: (doc.author_name || []).join(', ').slice(0, 300),
        source: 'openlibrary', meta: { year: doc.first_publish_year, authors: (doc.author_name || []).slice(0, 5), editionCount: doc.edition_count },
      }));
      return { results: books, total: data.numFound ?? books.length };
    },
  },
  crossref: {
    label: 'Crossref', categories: ['science', 'academic'], description: 'Crossref DOI metadata (no key)',
    async search(query, { limit, fetchImpl }) {
      const data = await getJson(`https://api.crossref.org/works?query=${encodeURIComponent(query)}&rows=${clamp(limit, 1, 50)}&mailto=creative-search@local`, fetchImpl);
      const items = (data.message?.items || []).map(item => ({
        title: (item.title || ['Untitled'])[0], url: item.URL || (item.DOI ? `https://doi.org/${item.DOI}` : ''),
        snippet: (item['container-title'] || []).join(', ').slice(0, 300), source: 'crossref',
        meta: { doi: item.DOI, year: item.issued?.['date-parts']?.[0]?.[0], authors: (item.author || []).map(a => `${a.given || ''} ${a.family || ''}`.trim()).slice(0, 5) },
      }));
      return { results: items, total: data.message?.['total-results'] ?? items.length };
    },
  },
  stackexchange: {
    label: 'Stack Exchange', categories: ['qa', 'code'], description: 'Stack Overflow / Stack Exchange Q&A (API 2.3)',
    async search(query, { limit, fetchImpl, site = 'stackoverflow' }) {
      const data = await getJson(`https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&q=${encodeURIComponent(query)}&site=${encodeURIComponent(site)}&pagesize=${clamp(limit, 1, 50)}&filter=default`, fetchImpl);
      const items = (data.items || []).map(item => ({
        title: decode(item.title), url: item.link, snippet: (item.tags || []).join(', '), source: 'stackexchange',
        meta: { score: item.score, answers: item.answer_count, accepted: item.is_answered, tags: item.tags },
      }));
      return { results: items, total: data.total ?? items.length, quota: data.quota_remaining };
    },
  },
  europepmc: {
    label: 'Europe PMC', categories: ['science', 'medical'], description: 'Europe PMC life-science literature (no key)',
    async search(query, { limit, fetchImpl }) {
      const data = await getJson(`https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(query)}&format=json&pageSize=${clamp(limit, 1, 50)}&resultType=core`, fetchImpl);
      const items = (data.resultList?.result || []).map(item => ({
        title: item.title || 'Untitled', url: item.pmid ? `https://europepmc.org/article/MED/${item.pmid}` : `https://europepmc.org/article/${item.source}/${item.id}`,
        snippet: stripTags(item.abstractText || '').slice(0, 300), source: 'europepmc',
        meta: { authors: item.authorString, year: item.pubYear, journal: item.journalTitle, pmid: item.pmid, doi: item.doi },
      }));
      return { results: items, total: data.hitCount ?? items.length };
    },
  },
  npm: {
    label: 'npm', categories: ['packages', 'code'], description: 'npm registry package search',
    async search(query, { limit, fetchImpl }) {
      const data = await getJson(`https://registry.npmjs.org/-/v1/search?text=${encodeURIComponent(query)}&size=${clamp(limit, 1, 50)}`, fetchImpl);
      const packages = (data.objects || []).map(obj => ({
        title: obj.package?.name || 'package', url: obj.package?.links?.npm || `https://www.npmjs.com/package/${obj.package?.name || ''}`,
        snippet: (obj.package?.description || '').slice(0, 300), source: 'npm', meta: { version: obj.package?.version, date: obj.package?.date },
      }));
      return { results: packages, total: data.total ?? packages.length };
    },
  },
  pypi: {
    label: 'PyPI', categories: ['packages', 'code'], description: 'PyPI package lookup by exact package name',
    async search(query, { fetchImpl }) {
      const name = String(query).trim().split(/\s+/)[0];
      const data = await getJson(`https://pypi.org/pypi/${encodeURIComponent(name)}/json`, fetchImpl);
      const info = data.info || {};
      return { results: [{ title: info.name || name, url: info.package_url || `https://pypi.org/project/${name}/`, snippet: (info.summary || '').slice(0, 300), source: 'pypi', meta: { version: info.version, requires: info.requires_python } }], total: 1 };
    },
  },
};

/**
 * Paid providers, keyed from Auth (never from a hardcoded settings value).
 * The key is read from the auth plugin's secrets store (owner helper), env is
 * only a fallback for a standalone run. A missing key is reported as an honest
 * "unavailable" error, never silently skipped.
 */
async function loadAuthKey(...names) {
  for (const name of names) {
    if (process.env[name]) return process.env[name];
  }
  try {
    const host = process.env.TR_PACKAGE_ROOT;
    const runtime = host
      ? await import(new URL(`file://${host}/src/core/plugin-runtime.mjs`).href)
      : await import('total-recall-brain/src/core/plugin-runtime.mjs');
    const store = await runtime.loadPluginModule('auth', 'secrets-store');
    const { hostSecretsBrainDir } = await runtime.loadPluginModule('auth', 'host-secrets-store');
    const brain = hostSecretsBrainDir();
    for (const name of names) {
      const result = await store.getSecret(brain, name, { actor: 'creative-search-plugin', action: 'use' });
      if (result?.found && typeof result.value === 'string' && result.value.trim()) return result.value.trim();
    }
  } catch { /* Auth unavailable: honest error below */ }
  return null;
}

export const PAID_ADAPTERS = {
  brave: {
    label: 'Brave Search', categories: ['general', 'web', 'tech'], description: 'Brave Search API (paid; key from Auth BRAVE_SEARCH_API_KEY)', keys: ['BRAVE_SEARCH_API_KEY', 'brave_api_key'],
    async search(query, { limit = 10, fetchImpl = fetch } = {}) {
      const key = await loadAuthKey(...this.keys);
      if (!key) throw new Error('Brave Search key not in Auth (BRAVE_SEARCH_API_KEY)');
      const res = await fetchImpl(`https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=${Math.min(limit, 20)}`, {
        signal: AbortSignal.timeout(12000), headers: { accept: 'application/json', 'X-Subscription-Token': key, 'user-agent': UA },
      });
      if (!res.ok) { const error = new Error(`HTTP ${res.status}`); error.status = res.status; throw error; }
      const data = await res.json();
      const results = (data.web?.results || []).slice(0, limit).map(r => ({ title: r.title || 'Untitled', url: r.url || '', snippet: stripTags(r.description || '').slice(0, 300), source: 'brave', meta: { age: r.age, site: r.meta_url?.hostname } }));
      return { results, total: results.length };
    },
  },
  exa: {
    label: 'Exa Search', categories: ['general', 'web', 'tech'], description: 'Exa Search API (paid; key from Auth exa_api_key)', keys: ['exa_api_key', 'EXA_API_KEY'],
    async search(query, { limit = 10, fetchImpl = fetch } = {}) {
      const key = await loadAuthKey(...this.keys);
      if (!key) throw new Error('Exa key not in Auth (exa_api_key)');
      const res = await fetchImpl('https://api.exa.ai/search', {
        method: 'POST', signal: AbortSignal.timeout(15000),
        headers: { 'content-type': 'application/json', 'x-api-key': key, 'user-agent': UA },
        body: JSON.stringify({ query, numResults: Math.min(limit, 20), type: 'auto' }),
      });
      if (!res.ok) { const error = new Error(`HTTP ${res.status}`); error.status = res.status; throw error; }
      const data = await res.json();
      const results = (data.results || []).slice(0, limit).map(r => ({ title: r.title || 'Untitled', url: r.url || '', snippet: stripTags(r.text || r.highlights?.join(' ') || '').slice(0, 300), source: 'exa', meta: { publishedDate: r.publishedDate, author: r.author } }));
      return { results, total: results.length };
    },
  },
  tavily: {
    label: 'Tavily Search', categories: ['general', 'web', 'tech'], description: 'Tavily Search API (paid; key from Auth tavily_api_key)', keys: ['tavily_api_key', 'TAVILY_API_KEY'],
    async search(query, { limit = 10, fetchImpl = fetch } = {}) {
      const key = await loadAuthKey(...this.keys);
      if (!key) throw new Error('Tavily key not in Auth (tavily_api_key)');
      const res = await fetchImpl('https://api.tavily.com/search', {
        method: 'POST', signal: AbortSignal.timeout(15000),
        headers: { 'content-type': 'application/json', 'user-agent': UA },
        body: JSON.stringify({ api_key: key, query, max_results: Math.min(limit, 20), include_answer: false }),
      });
      if (!res.ok) { const error = new Error(`HTTP ${res.status}`); error.status = res.status; throw error; }
      const data = await res.json();
      const results = (data.results || []).slice(0, limit).map(r => ({ title: r.title || 'Untitled', url: r.url || '', snippet: stripTags(r.content || '').slice(0, 300), source: 'tavily', meta: { score: r.score } }));
      return { results, total: results.length };
    },
  },
};

/** SearXNG engine bangs for sources that have no free JSON API of their own. */
export const BANG_ADAPTERS = {
  googlescholar: { label: 'Google Scholar', categories: ['science', 'academic'], bang: '!gos', description: 'Google Scholar via the SearXNG instance' },
  pypi_bang: { label: 'PyPI (SearXNG)', categories: ['packages', 'code'], bang: '!pypi', description: 'PyPI via the SearXNG instance' },
  npm_bang: { label: 'npm (SearXNG)', categories: ['packages', 'code'], bang: '!npm', description: 'npm via the SearXNG instance' },
  crates: { label: 'crates.io', categories: ['packages', 'code'], bang: '!crates', description: 'crates.io via the SearXNG instance' },
  dockerhub: { label: 'Docker Hub', categories: ['packages', 'code'], bang: '!dh', description: 'Docker Hub via the SearXNG instance' },
  goodreads: { label: 'Goodreads', categories: ['books', 'reference'], bang: '!good', description: 'Goodreads via the SearXNG instance' },
  reddit: { label: 'Reddit', categories: ['community'], bang: '!reddit', description: 'Reddit via the SearXNG instance' },
};

const BANG_ALIASES = { 'google-scholar': 'googlescholar', 'semantic-scholar': 'semanticscholar', 'stack-overflow': 'stackexchange', stackoverflow: 'stackexchange', hn: 'hackernews', 'open-library': 'openlibrary', docker: 'dockerhub', 'internet-archive': 'internetarchive', 'library-of-congress': 'loc', 'chronicling-america': 'chroniclingamerica', 'wikimedia-commons': 'commons', 'german-national-library': 'dnb' };

export function resolveSourceId(name) {
  const key = String(name || '').toLowerCase().replace(/\s+/g, '');
  if (API_ADAPTERS[name] || PAID_ADAPTERS[name] || BANG_ADAPTERS[name]) return name;
  if (BANG_ALIASES[key] && (API_ADAPTERS[BANG_ALIASES[key]] || BANG_ADAPTERS[BANG_ALIASES[key]])) return BANG_ALIASES[key];
  if (Object.hasOwn(DISABLED_FOOTAGE,key)) return key;
  if (API_ADAPTERS[key]) return key;
  if (PAID_ADAPTERS[key]) return key;
  if (BANG_ADAPTERS[key]) return key;
  return null;
}

// Metadata-only descriptors; no unauthorized key lookup or external request.
const DISABLED_FOOTAGE = {
  pexelsfootage: {label:'Pexels video',description:'Scoped Auth key and provider qualification required; not enabled',docs:'https://www.pexels.com/api/documentation/'},
  pixabayfootage: {label:'Pixabay video',description:'Scoped Auth key and provider qualification required; not enabled',docs:'https://pixabay.com/api/docs/'},
  coverrfootage: {label:'Coverr video',description:'Scoped Auth key and production tier qualification required; not enabled',docs:'https://coverr.co/api/docs/start'},
};

export function listSources() {
  const api = Object.entries(API_ADAPTERS).map(([id, s]) => ({ id, label: s.label, categories: s.categories, description: s.description, kind: 'api', needsKey: false, ...(s.qualification ? { qualification: s.qualification } : {}) }));
  const paid = Object.entries(PAID_ADAPTERS).map(([id, s]) => ({ id, label: s.label, categories: s.categories, description: s.description, kind: 'paid-api', needsKey: true }));
  const bang = Object.entries(BANG_ADAPTERS).map(([id, s]) => ({ id, label: s.label, categories: s.categories, description: s.description, kind: 'searxng-bang', bang: s.bang }));
  const disabled = Object.entries(DISABLED_FOOTAGE).map(([id,s])=>({id,...s,categories:['footage-keyed'],kind:'disabled',needsKey:true,qualification:'unavailable until scoped Auth credential and release qualification'}));
  return [...api, ...paid, ...bang, ...disabled];
}

export const QUICK_SOURCE_IDS = ['brave', 'github', 'npm', 'stackexchange'];

export function defaultSourceIds(category) {
  const all = listSources();
  if (category) return all.filter(s => s.kind !== 'disabled' && s.categories.includes(category)).map(s => s.id);
  // General-web first (Brave, Auth-keyed), then the strongest key-free sources. Fast and relevant
  // without fanning out to 13 slow endpoints for a simple query.
  return ['brave', 'github', 'npm', 'stackexchange', 'wikipedia', 'hackernews', 'arxiv', 'crossref'];
}

/**
 * Run one named source. Returns a normalized envelope; a source error is a
 * worst-case `ok:false, status:'error'` result reported per source, never hidden.
 */
export async function searchSource(id, query, { limit = 10, fetchImpl = fetch, searchFn, timeoutMs = 0 } = {}) {
  const source = resolveSourceId(id);
  const disabled = source && Object.hasOwn(DISABLED_FOOTAGE,source) ? DISABLED_FOOTAGE[source] : null;
  if (disabled) return {source,label:disabled.label,ok:false,status:'error',count:0,results:[],error:'Source disabled: scoped Auth credential and release qualification required.',ms:0};
  if (!source) throw Object.assign(new Error(`Unknown source: ${id}. Run total-recall csearch sources to list sources.`), { unknownSource: true });
  const started = Date.now();
  const withTimeout = (promise) => timeoutMs > 0
    ? Promise.race([promise, new Promise((_, reject) => { const t = setTimeout(() => reject(Object.assign(new Error(`timed out after ${timeoutMs}ms`), { timeout: true })), timeoutMs); t.unref?.(); const done = () => clearTimeout(t); promise.then(done, done); })])
    : promise;
  try {
    if (API_ADAPTERS[source] || PAID_ADAPTERS[source]) {
      const adapter = API_ADAPTERS[source] || PAID_ADAPTERS[source];
      const data = await withTimeout(adapter.search(query, { limit, fetchImpl }));
      const results = (data.results || []).slice(0, limit);
      return { source, label: adapter.label, ok: true, status: results.length ? 'ok' : 'empty', count: results.length, total: data.total ?? results.length, results, ms: Date.now() - started };
    }
    if (!searchFn) throw new Error('SearXNG host not available for bang sources');
    const bang = BANG_ADAPTERS[source];
    const data = await withTimeout(searchFn(`${bang.bang} ${query}`, { limit }));
    const results = (data.results || []).map(result => ({ title: result.title || 'Untitled', url: result.url || '', snippet: typeof result.content === 'string' ? result.content.slice(0, 300) : '', source, meta: { engine: result.engine } })).slice(0, limit);
    return { source, label: bang.label, ok: true, status: results.length ? 'ok' : 'empty', count: results.length, total: results.length, results, ms: Date.now() - started };
  } catch (error) {
    return { source, label: (API_ADAPTERS[source] || PAID_ADAPTERS[source] || BANG_ADAPTERS[source]).label, ok: false, status: 'error', error: error.message, httpStatus: error.status, count: 0, results: [], ms: Date.now() - started };
  }
}

/**
 * Fan out one query across several sources. Each source outcome is preserved;
 * duplicate URLs are merged so a shared result appears once with all sources.
 */
export async function searchSources(ids, query, options = {}) {
  const sources = (ids?.length ? ids : defaultSourceIds()).map(resolveSourceId).filter(Boolean);
  if (!sources.length) throw new Error('No known sources selected. Run total-recall csearch sources to list sources.');
  const started = Date.now();
  const outcomes = await Promise.all(sources.map(id => searchSource(id, query, { timeoutMs: 8000, ...options })));
  const seen = new Map();
  for (const outcome of outcomes) {
    for (const result of outcome.results || []) {
      const key = result.url || `${outcome.source}:${result.title}`;
      if (seen.has(key)) { const existing = seen.get(key); existing.sources = [...new Set([...(existing.sources || [existing.source]), outcome.source])]; continue; }
      seen.set(key, { ...result, sources: [outcome.source] });
    }
  }
  // Normalize for agent synthesis: decode HTML entities in text fields and attach a stable rank
  // (source order + score) so the calling model can cite [S1].. without re-parsing.
  const clean = (value) => typeof value === 'string' ? decode(value) : value;
  const ranked = [...seen.values()].map((result, index) => ({
    ...result,
    title: clean(result.title), snippet: clean(result.snippet),
    rank: index + 1,
  }));
  const results = ranked.slice(0, options.limit ? Math.max(options.limit * 2, 25) : 50);
  const failed = outcomes.filter(outcome => !outcome.ok);
  const ok = outcomes.some(outcome => outcome.ok);
  return {
    ok,
    status: !ok ? 'error' : failed.length || outcomes.some(outcome => outcome.status === 'degraded') ? (results.length ? 'degraded' : 'error') : results.length ? 'ok' : 'empty',
    query, sources, results, count: results.length, outcomes,
    ...(!ok ? { error: `All ${outcomes.length} sources failed` } : {}),
    ms: Date.now() - started,
  };
}
