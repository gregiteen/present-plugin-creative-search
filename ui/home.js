const views = { query: 'Search', categories: 'Categories', deep: 'Research', health: 'Health', engines: 'Engines', stats: 'Engine statistics', 'home-settings': 'Settings', 'home-search':'Search', sources: 'Archive catalog', source: 'Archive search', search: 'Archive search' };

function sourceAddress(value) {
  try {
    const url = new URL(value);
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) {
      return (url.origin + url.pathname).slice(0, 240);
    }
  } catch { /* Invalid external URL. */ }
  return '';
}

class CreativeSearchHome extends HTMLElement {
  _host = null;
  _unsubTheme = null;
  _unsubScope = null;
  _scopeEpoch = 0;
  _scopeState = 'resolving';

  _applyTheme(theme) {
    const mode = (typeof theme === "object" ? (theme?.darkMode ? "dark" : "light") : theme) === "dark" ? "dark" : "light";
    if (typeof this.setAttribute === "function") this.setAttribute("data-theme", mode);
  }

  set host(value) {
    if (typeof this._unsubTheme === "function") { try { this._unsubTheme(); } catch {} this._unsubTheme = null; }
    this._host = value || null;this._scopeEpoch++;this._scopeState='resolving';this._scopeKey=null;this.pending=false;
    const initial = value?.surface?.theme?.();
    if (initial) this._applyTheme(initial);
    if (typeof value?.surface?.onThemeChange === "function") {
      this._unsubTheme = value.surface.onThemeChange(next => this._applyTheme(next));
    }
    this.bindScope();
  }

  get host() { return this._host; }

  bindScope(){this._unsubScope?.();this._unsubScope=null;const host=this.host;const change=state=>{if(host!==this.host||!this.isConnected||!this.shadowRoot)return;const ready=state?.status==='ready'||(!host?.scope&&typeof host?.run==='function');const key=ready?(state?.key??'owner'):null;if(this._scopeState===(ready?'ready':'unavailable')&&this._scopeKey===key)return;this._scopeState=ready?'ready':'unavailable';this._scopeKey=key;this._scopeEpoch++;this.pending=false;this.archiveSources=[];this.footageSources=[];this.shadowRoot.getElementById('sources').replaceChildren();this.shadowRoot.getElementById('diagnostics').replaceChildren();this.shadowRoot.getElementById('archive-source').replaceChildren(new Option('Configured search',''));this.shadowRoot.getElementById('category').replaceChildren(new Option('Instance defaults',''));this.shadowRoot.getElementById('catalog-status').textContent=ready?'Loading sources…':'Selected scope unavailable.';this.shadowRoot.getElementById('search-status').textContent=ready?'Ready to search.':'Selected scope unavailable.';this.shadowRoot.getElementById('diagnostic-status').textContent='';for(const el of this.shadowRoot.querySelectorAll('button,input,select'))el.disabled=!ready;if(ready)void this.request('sources',[],'catalog');};if(typeof host?.onScopeChange==='function')this._unsubScope=host.onScopeChange(change);change(host?.scope);}

  disconnectedCallback() {
    this._unsubScope?.();this._unsubScope=null;this._scopeEpoch++;this.pending=false;this._scopeState='resolving';
    if (typeof this._unsubTheme === "function") { try { this._unsubTheme(); } catch {} this._unsubTheme = null; }
  }

  connectedCallback() {
    if (typeof this.hasAttribute === "function" && !this.hasAttribute("data-theme")) {
      const dark = typeof globalThis.matchMedia === "function" && globalThis.matchMedia("(prefers-color-scheme: dark)").matches;
      this._applyTheme(this._host?.surface?.theme?.() || (dark ? "dark" : "light"));
    }
    if (this.shadowRoot) {this.bindScope();return;}
    this.attachShadow({ mode: 'open' }).innerHTML = `
      <style>
        :host{overscroll-behavior:contain;display:block;min-height:100%;box-sizing:border-box;--desk-stage:#f1eae5;--desk-paper:#fbf7f3;--desk-ink:#382431;--desk-muted:#665660;--desk-border:#d1bcc4;--desk-accent:#773b54;--desk-detail:#a04c32;background:var(--ph-stage-bg,var(--desk-stage));color:var(--ph-obj-ink,var(--desk-ink));font:15px/1.45 system-ui,sans-serif}
        :host([data-theme=dark]){--desk-stage:#343034;--desk-paper:#494348;--desk-ink:#f1e7eb;--desk-muted:#d2c0cb;--desk-border:#71656d;--desk-accent:#c487a2;--desk-detail:#f0b09a}
        main{box-sizing:border-box;padding:clamp(12px,2.5vw,26px);max-width:960px;margin:auto}p,h2,h3{margin:.22em 0}h2{font:700 clamp(1.65rem,4vw,2.6rem)/1.12 Georgia,serif;letter-spacing:-.02em}
        :host([data-host-surface=compact-drawer]) main{padding:12px}
        header{display:flex;align-items:center;gap:12px;margin-bottom:12px}.mark{display:grid;place-items:center;flex:none;width:46px;height:46px;border-radius:var(--glass-radius-button,14px);background:#773b54;color:#fff;font:700 25px Georgia,serif}.mark svg{width:26px;height:26px}.search-box{display:flex;gap:7px;align-items:center}.search-box input{flex:1;min-width:0}.search-box button{width:50px;display:grid;place-items:center}.glyph{display:grid;place-items:center}.glyph svg,summary svg,.open-record svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linejoin:round;stroke-linecap:round}.label,.label-small{color:var(--desk-detail)}
        :host([data-theme=dark]) .primary{background:#773b54;color:#fff}
        @media(prefers-reduced-motion:no-preference){button,a{transition:background .18s ease,transform .15s ease}button:active{transform:scale(.97)}}
        .label{font:650 .68rem ui-monospace,monospace;letter-spacing:.06em;text-transform:uppercase}
        .query{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:9px;margin:8px 0}
        label{display:grid;gap:.15em;font-weight:650;font-size:.85rem}input,select,button,summary{font:inherit;min-height:48px}
        input,select,button{box-sizing:border-box;min-width:0;max-width:100%;padding:.35em .7em;background:var(--ph-obj-bg,var(--desk-paper));color:inherit;border:1px solid var(--ph-obj-border,var(--desk-border));border-radius:var(--glass-radius-button,14px)}
        input::placeholder{color:var(--ph-muted,var(--desk-muted));opacity:1}select{width:100%}.scope-bar{display:flex;gap:7px;align-items:center;margin:8px 0}.scope-bar .muted{margin:0;min-width:0;overflow-wrap:anywhere}.scope-bar button{min-width:48px;padding:0}.src-actions{display:flex;gap:8px;align-items:center}.open-record{display:grid;place-items:center;min-width:48px;min-height:48px;text-decoration:none;border:1px solid var(--ph-obj-border,var(--desk-border));border-radius:var(--glass-radius-button,14px);color:var(--desk-accent);background:var(--ph-obj-bg,var(--desk-paper))}
        button,summary{cursor:pointer}.actions{display:flex;flex-wrap:wrap;gap:var(--spacing-sm,8px);margin:.8em 0}
        .primary{background:#773b54;color:#fff}button:disabled{opacity:.55;cursor:default}
        button:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible,a:focus-visible{outline:2px solid var(--color-primary,#773b54);outline-offset:3px}
        ol{list-style:none;padding:0;display:grid;gap:10px;margin:10px 0}.source{padding:12px;overflow-wrap:anywhere;border:1px solid var(--ph-obj-border,var(--desk-border));background:var(--ph-obj-bg,var(--desk-paper));border-radius:var(--glass-radius-card,20px);box-shadow:0 3px 12px #28202b0b}.source-header{display:flex;gap:8px;align-items:center;justify-content:space-between}.source strong{font-size:1rem;min-width:0}.source p,.muted{color:var(--ph-muted,var(--desk-muted))}.address{color:var(--desk-accent);font: .76rem ui-monospace,monospace}.source-context{margin-top:8px;display:flex;gap:8px;flex-wrap:wrap}.source-context[hidden]{display:none}.source-context button{font-size:.8rem}
        details{background:var(--ph-obj-bg,var(--desk-paper));padding:0 12px;border:1px solid var(--ph-obj-border,var(--desk-border));border-radius:var(--glass-radius-card,20px);margin:9px 0}summary{line-height:48px;font-weight:650}details[open]{padding-bottom:10px}
        #search-status{font-size:.78rem;color:var(--ph-muted,var(--desk-muted));min-height:1em}
        @media(max-width:330px){.query{grid-template-columns:minmax(0,1fr)}}
      </style>
      <main>
        <header><span class="mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="6"/><path d="m15 15 6 6M6 10h8M10 6v8"/></svg></span><div><div class="label">Creative Search</div><h2>Source Desk</h2></div></header>
        <div class="search-box">
          <input id="query" aria-label="Search query" placeholder="Search sources…" maxlength="500" required>
          <button type="button" class="primary glyph" id="search" aria-label="Search" title="Search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg></button>
        </div>
        <details><summary>Sources &amp; category</summary>
          <div class="query">
            <label>Category<select id="category"><option value="">Instance defaults</option></select></label>
            <label>Source<select id="archive-source"><option value="">Search configured instance</option></select></label>
          </div>
          <div class="scope-bar"><button type="button" class="glyph" id="load-archives" title="Refresh sources" aria-label="Refresh sources"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 8a8 8 0 1 0 0 8M20 3v5h-5"/></svg></button><button type="button" class="glyph" id="load-categories" aria-label="Load categories" title="Load categories"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M7 12h10M10 18h4"/></svg></button><p id="catalog-status" role="status" class="muted"></p></div>
        </details>
        <div class="actions"><button type="button" id="deep">Deep research</button></div>
        <section aria-labelledby="sources-title">
          <h3 id="sources-title">Results</h3>
          <p id="search-status" role="status"></p>
          <ol id="sources" aria-label="Ranked sources"></ol>
        </section>
        <details>
          <summary>Search settings</summary>
          <div class="actions">
            <button type="button" data-check="health">Check connection</button>
            <button type="button" data-check="engines">Observed engines</button>
            <button type="button" data-check="stats">Engine statistics</button>
            <button type="button" data-check="home-settings">Settings</button>
          </div>
          <p id="diagnostic-status" role="status">Choose a check.</p>
          <ul id="diagnostics" aria-label="Evidence details"></ul>
        </details>

      </main>`;
    const root = this.shadowRoot;
    root.getElementById('search').addEventListener('click', () => this.search());
    root.getElementById('deep').addEventListener('click', () => this.search(true));
    root.getElementById('load-categories').addEventListener('click', () => this.request('categories', ['list'], 'categories'));
    root.getElementById('load-archives').addEventListener('click', () => this.request('sources', [], 'catalog'));
    this.bindScope();
    root.getElementById('query').addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); void this.search(); }
    });
    for (const button of root.querySelectorAll('[data-check]')) {
      const command = button.dataset.check;
      button.addEventListener('click', () => this.request(command, [], 'diagnostic'));
    }
  }

  search(deep = false) {
    const root = this.shadowRoot;
    const query = root.getElementById('query').value.trim();
    const category = root.getElementById('category').value;
    if (!query) {
      root.getElementById('search-status').textContent = 'Enter a query to start.';
      return;
    }
    const archive = root.getElementById('archive-source').value;
    if (archive && deep) {
      root.getElementById('search-status').textContent = 'Deep research uses the configured search instance.';return;
    }
    const bytes=new TextEncoder().encode(JSON.stringify({query,category,archive,deep}));if(bytes.length>1050){root.getElementById('search-status').textContent='Shorten the query.';return;}const safe=btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');const parts=safe.match(/.{1,179}/g).map(p=>'q'+p);return this.request('home-search',parts,'sources');
  }

  async request(command, args, area) {
    if (this.pending || this._scopeState!=='ready') return;
    const epoch=this._scopeEpoch;
    this.pending = true;
    const root = this.shadowRoot;
    const buttons = root.querySelectorAll('button');
    const status = root.getElementById(area === 'catalog' ? 'catalog-status' : area === 'diagnostic' ? 'diagnostic-status' : 'search-status');
    if (area === 'sources') root.getElementById('sources').replaceChildren();
    if (area === 'diagnostic') root.getElementById('diagnostics').replaceChildren();
    for (const button of buttons) button.disabled = true;
    status.textContent = 'Running ' + views[command].toLowerCase() + '…';
    try {
      const options = args.includes('--') ? ['--json', ...args] : [...args, '--json'];
      const response = await this.host.run(command, options);
      if(epoch!==this._scopeEpoch)return;
      const output = response?.output ?? response;
      const data = typeof output === 'string' ? JSON.parse(output) : output;
      if (area === 'sources' && data?.results && data.ok === false) { status.textContent = this.showSources(data); return; }
      if (!data || response?.success === false || data.ok === false) throw new Error('Unavailable evidence');
      if (area === 'catalog') status.textContent = this.showArchiveCatalog(data.sources);
      else if (area === 'categories') status.textContent = this.showCategories(data.categories);
      else if (area === 'sources') status.textContent = this.showSources(data);
      else status.textContent = this.showDiagnostics(command, data);
    } catch {
      if(epoch===this._scopeEpoch)status.textContent = views[command] + ' unavailable. Check the selected source or connection.';
    } finally {
      if(epoch===this._scopeEpoch){this.pending = false;for (const button of buttons) button.disabled = this._scopeState!=='ready';}
    }
  }

  showArchiveCatalog(sources) {
    if (!Array.isArray(sources)) throw new Error('Missing archive catalog');
    this.archiveSources = sources.filter(s => s.kind === 'api' && s.needsKey === false && Array.isArray(s.categories) && s.categories.includes('archives'));
    this.footageSources = sources.filter(s => s.kind === 'api' && s.needsKey === false && Array.isArray(s.categories) && (s.categories.includes('footage') || s.categories.includes('footage-review')));
    const unavailable = sources.filter(s => s.kind === 'disabled' && s.categories?.includes('footage-keyed'));
    const select = this.shadowRoot.getElementById('archive-source');
    const previous = select.value;
    select.replaceChildren(new Option('Search configured instance',''),
      ...(this.archiveSources.length ? [new Option('Verified archive search','all-archives')] : []),
      ...this.archiveSources.map(s => new Option(s.label + (s.qualification==='documented-api; live qualification pending' ? ' · live check pending' : ''), s.id)),
      ...(this.footageSources.some(s=>s.categories.includes('footage')) ? [new Option('Footage · compatible item-license metadata','all-footage')] : []),
      ...this.footageSources.map(s=>new Option(s.label+(s.categories.includes('footage-review')?' · manual rights review':' · conditional rights'),s.id)),
      ...unavailable.map(s=>{const option=new Option(s.label+' · unavailable (Auth scope required)',s.id);option.disabled=true;return option;}));
    if ([...select.options].some(o=>o.value===previous)) select.value = previous;
    return this.archiveSources.length + ' archive and ' + this.footageSources.length + ' footage sources. Footage licenses are conditional; verify rights before use.';
  }

  showCategories(categories) {
    if (!Array.isArray(categories)) throw new Error('Missing categories');
    const select = this.shadowRoot.getElementById('category');
    const options = [...new Set(categories.filter(value => typeof value === 'string' && value.trim() && value.length <= 100))].slice(0, 40);
    select.replaceChildren(new Option('Instance defaults', ''), ...options.map(value => new Option(value, value)));
    return options.length ? options.length + ' configured categories loaded.' : 'The instance reported no categories.';
  }

  showSources(data) {
    if (!Array.isArray(data.results)) throw new Error('Missing sources');
    const items = data.results.slice(0, 12).map(row => {
      const li = document.createElement('li');
      li.className = 'source';
      const title = document.createElement('strong');
      title.textContent = typeof row.title === 'string' ? row.title.slice(0, 240) : 'Untitled source';
      const address = document.createElement('a');
      address.className = 'open-record';
      const verified=sourceAddress(row.url);
      if (verified) { address.href = row.url; address.target = '_blank'; address.rel = 'noopener noreferrer'; address.title = 'Open source record'; address.setAttribute('aria-label','Open source record: '+title.textContent);address.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M20 13v7H4V4h7"/></svg>'; }
      const excerpt = document.createElement('p');
      excerpt.textContent = typeof (row.snippet ?? row.content) === 'string' ? (row.snippet ?? row.content).slice(0, 320) : '';
      const head=document.createElement('div');head.className='source-header';head.append(title);if(verified)head.append(address);li.append(head);
      const provenance = document.createElement('p');
      provenance.className = 'muted';
      provenance.textContent = [(row.sources || [row.source || row.engine]).filter(Boolean).join(', '),row.meta?.date,row.meta?.creator,row.meta?.license ? 'Reported license: '+row.meta.license : null,row.meta?.rights ? 'Reported rights: '+row.meta.rights : null,row.meta?.availability,row.meta?.licenseBucket,row.meta?.rightsStatus,row.meta?.reuseConditions,row.meta?.rightsScope,row.meta?.thirdPartyAudioNotice ? 'Third-party soundtrack notice: review, do not reuse audio' : null,row.meta?.observedAt].filter(Boolean).join(' · ');
      if (provenance.textContent) li.append(provenance);
      const rightsLink = row.meta?.licenseUrl || row.meta?.policyUrl;
      if (rightsLink && sourceAddress(rightsLink)) {
        const license = document.createElement('a'); license.className='address'; license.textContent='Read reported license or policy'; license.href=rightsLink; license.target='_blank'; license.rel='noopener noreferrer'; li.append(license);
      }
      if(verified){const context=document.createElement('div');context.className='source-context';context.hidden=true;const copy=document.createElement('button');copy.textContent='Copy source';copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(row.url);copy.textContent='Copied';}catch{copy.textContent='Copy unavailable';}});context.append(copy);li.append(context);li.tabIndex=0;const toggle=e=>{e?.preventDefault();context.hidden=!context.hidden;};li.addEventListener('contextmenu',toggle);li.addEventListener('keydown',e=>{if(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10')toggle(e);else if(e.key==='Escape')context.hidden=true;});let press=null,start=null;const cancel=()=>{clearTimeout(press);press=null;start=null;};li.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch'||e.target.closest('button,a'))return;start=[e.clientX,e.clientY];press=setTimeout(()=>{context.hidden=false;press=null;},550);});li.addEventListener('pointermove',e=>{if(start&&Math.hypot(e.clientX-start[0],e.clientY-start[1])>10)cancel();});for(const ev of ['pointerup','pointercancel','pointerleave'])li.addEventListener(ev,cancel);}
      if (excerpt.textContent) li.append(excerpt);
      return li;
    });
    this.shadowRoot.getElementById('sources').replaceChildren(...items);
    const outcomes = (data.outcomes || []).map(o => o.source+': '+(o.ok ? o.count+' results' : 'unavailable')).join(' · ');
    if (!items.length) return (data.ok === false ? 'Search unavailable: '+(data.error || 'provider error') : 'No sources returned.') + (outcomes ? ' '+outcomes : '');
    return 'Showing ' + items.length + ' of ' + data.results.length + ' sources.' +
      (data.status === 'degraded' ? ' Some engines reported failures.' : '') + (outcomes ? ' '+outcomes : '');
  }

  showDiagnostics(command, data) {
    let values;
    let message;
    if (command === 'home-settings') {
      const sources = { auth: 'Shared Auth', settings: 'Plugin settings', environment: 'Runtime environment' };
      values = [
        'Endpoint · ' + (data.endpointConfigured ? sources[data.endpointSource] || 'Configured' : 'Not configured'),
        'Language · ' + data.defaultLang,
        'Result limit · ' + data.maxResults,
        'Request timeout · ' + data.timeoutMs + ' ms',
      ];
      message = 'Current search settings.';
    } else if (command === 'stats') {
      values = data.probes.map(probe => probe.label + ' · ' + probe.status + ' · ' + probe.ms + ' ms');
      message = 'Engine probes · ' + data.status;
    } else {
      values = data.engines;
      message = command === 'health' ? 'Connection · ' + data.status + ' · ' + data.ms + ' ms' : data.count + ' engines observed · ' + data.status;
    }
    this.shadowRoot.getElementById('diagnostics').replaceChildren(...values.slice(0, 16).map(value => {
      const item = document.createElement('li');
      item.textContent = value;
      return item;
    }));
    return message;
  }
}

if (!customElements.get('tr-creative-search-home')) customElements.define('tr-creative-search-home', CreativeSearchHome);
