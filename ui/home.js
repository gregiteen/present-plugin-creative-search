const views = { query: 'Search', categories: 'Categories', deep: 'Research', health: 'Health', engines: 'Engines', stats: 'Engine statistics', config: 'Settings', sources: 'Archive catalog', source: 'Archive search', search: 'Archive search' };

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

  _applyTheme(theme) {
    const mode = (typeof theme === "object" ? (theme?.darkMode ? "dark" : "light") : theme) === "dark" ? "dark" : "light";
    if (typeof this.setAttribute === "function") this.setAttribute("data-theme", mode);
  }

  set host(value) {
    if (typeof this._unsubTheme === "function") { try { this._unsubTheme(); } catch {} this._unsubTheme = null; }
    this._host = value || null;
    const initial = value?.surface?.theme?.();
    if (initial) this._applyTheme(initial);
    if (typeof value?.surface?.onThemeChange === "function") {
      this._unsubTheme = value.surface.onThemeChange(next => this._applyTheme(next));
    }
    if (this.isConnected && this.shadowRoot && value?.run && !this.archiveSources) void this.request('sources', [], 'catalog');
  }

  get host() { return this._host; }

  disconnectedCallback() {
    if (typeof this._unsubTheme === "function") { try { this._unsubTheme(); } catch {} this._unsubTheme = null; }
  }

  connectedCallback() {
    if (typeof this.hasAttribute === "function" && !this.hasAttribute("data-theme")) {
      const dark = typeof globalThis.matchMedia === "function" && globalThis.matchMedia("(prefers-color-scheme: dark)").matches;
      this._applyTheme(this._host?.surface?.theme?.() || (dark ? "dark" : "light"));
    }
    if (this.shadowRoot) return;
    this.attachShadow({ mode: 'open' }).innerHTML = `
      <style>
        :host{overscroll-behavior:contain;display:block;background:var(--ph-stage-bg,var(--color-background,#f5eee8));color:var(--ph-obj-ink,var(--color-text,#382431));font:var(--typography-body-font-size,15px)/1.55 var(--ph-font-sans,var(--typography-body-font-family,system-ui,sans-serif))}
        main{padding:clamp(16px,5vw,42px)}p,h2,h3{margin:.3em 0}h2{font:700 clamp(2.3rem,8vw,4.5rem)/1.02 var(--typography-title-font-family,Georgia,serif)}
        .label{font:650 .76rem var(--typography-label-font-family,ui-monospace,monospace);letter-spacing:.06em;text-transform:uppercase;color:var(--color-accent,#a04c32)}
        .query{display:grid;grid-template-columns:minmax(0,3fr) minmax(9rem,1fr);gap:var(--spacing-md,16px);margin-top:var(--spacing-lg,24px)}
        label{display:grid;gap:.2em;font-weight:650}input,select,button,summary{font:inherit;min-height:var(--spacing-touch,44px)}
        input,select,button{box-sizing:border-box;padding:.3em .65em;background:var(--ph-obj-bg,var(--color-surface,#fffbf7));color:inherit;border:1px solid var(--ph-obj-border,var(--color-border,#cbb8bd));border-radius:var(--ph-radius,var(--radius-sm,4px))}
        button,summary{cursor:pointer}.actions{display:flex;flex-wrap:wrap;gap:var(--spacing-sm,8px);margin:.8em 0}
        .primary{background:var(--color-primary,#773b54);color:var(--color-on-primary,#fff)}button:disabled{opacity:.6;cursor:wait}
        button:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible,a:focus-visible{outline:2px solid var(--color-primary,#773b54);outline-offset:3px}
        ol{padding-inline-start:1.5em}.source{border-block-start:1px solid var(--color-border,#cbb8bd);padding:.55em 0;overflow-wrap:anywhere}
        .source strong{font-size:1.1rem}.source p,.muted{color:var(--ph-obj-muted,var(--color-muted,#65515d))}.address{color:var(--color-accent,#a04c32);display:block;font: .82rem var(--typography-label-font-family,ui-monospace,monospace)}
        details{background:var(--ph-obj-bg,var(--color-surface,#fffbf7));padding:.3em var(--spacing-md,16px);border:1px solid var(--ph-obj-border,var(--color-border,#cbb8bd));border-radius:var(--ph-radius,var(--radius-md,8px))}
        summary{line-height:var(--spacing-touch,44px);font-weight:700}footer{margin-top:var(--spacing-md,16px)}
        @media(max-width:570px){.query{grid-template-columns:minmax(0,1fr)}}
      </style>
      <main>
        <header><p class="label">Creative Search</p><h2>Source Desk</h2><p class="muted">Find sources, refine the search scope and read where the results came from.</p></header>
        <div class="query">
          <label>Query<input id="query" maxlength="500" required></label>
          <label>Category<select id="category"><option value="">Instance defaults</option></select></label>
          <label>Archive or footage source<select id="archive-source"><option value="">Search configured instance</option></select></label>
          <p id="catalog-status" role="status" class="muted">Archives and footage load from the current source catalog.</p>
        </div>
        <div class="actions">
          <button type="button" class="primary" id="search">Search</button>
          <button type="button" id="deep">Run deeper research</button>
          <button type="button" id="load-categories">Load categories</button>
          <button type="button" id="load-archives">Refresh sources</button>
        </div>
        <section aria-labelledby="sources-title">
          <h3 id="sources-title">Sources</h3>
          <p id="search-status" role="status">Enter a query to start.</p>
          <ol id="sources" aria-label="Ranked sources"></ol>
        </section>
        <details>
          <summary>Instance evidence</summary>
          <div class="actions">
            <button type="button" data-check="health">Check connection</button>
            <button type="button" data-check="engines">Observed engines</button>
            <button type="button" data-check="stats">Engine statistics</button>
            <button type="button" data-check="config">Read settings</button>
          </div>
          <p id="diagnostic-status" role="status">Choose a check.</p>
          <ul id="diagnostics" aria-label="Evidence details"></ul>
        </details>
        <footer class="muted">Save selected findings through <code>total-recall csearch remember</code> in the terminal.</footer>
      </main>`;
    const root = this.shadowRoot;
    root.getElementById('search').addEventListener('click', () => this.search());
    root.getElementById('deep').addEventListener('click', () => this.search(true));
    root.getElementById('load-categories').addEventListener('click', () => this.request('categories', ['list'], 'categories'));
    root.getElementById('load-archives').addEventListener('click', () => this.request('sources', [], 'catalog'));
    if (this.host?.run) void this.request('sources', [], 'catalog');
    root.getElementById('query').addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); void this.search(); }
    });
    for (const button of root.querySelectorAll('[data-check]')) {
      const command = button.dataset.check;
      button.addEventListener('click', () => this.request(command, command === 'config' ? ['show'] : [], 'diagnostic'));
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
    if (archive) {
      if (deep) {
        root.getElementById('search-status').textContent = 'Use Search for archive or footage metadata. Deep research is available with the configured instance.';
        return;
      }
      if (archive === 'all-footage') {
        const ids = (this.footageSources || []).filter(s=>s.categories.includes('footage')).map(s=>s.id).join(',');
        if (!ids) return;
        return this.request('search', ['--sources', ids, '--timeout', '22000', '--limit', '5', '--', query], 'sources');
      }
      if (archive === 'all-archives') {
        const ids = (this.archiveSources || []).filter(s=>s.qualification==='live-verified metadata search').map(s=>s.id).join(',');
        if (!ids) return;
        return this.request('search', ['--sources', ids, '--timeout', '22000', '--limit', '5', '--', query], 'sources');
      }
      return this.request('source', ['--limit','10','--', archive, query], 'sources');
    }
    if (deep) return this.request('deep', ['--', query], 'sources');
    return this.request(category ? 'categories' : 'query', category ? ['--', category, query] : ['--', query], 'sources');
  }

  async request(command, args, area) {
    if (this.pending) return;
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
      const output = response?.output ?? response;
      const data = typeof output === 'string' ? JSON.parse(output) : output;
      if (area === 'sources' && data?.results && data.ok === false) { status.textContent = this.showSources(data); return; }
      if (!data || response?.success === false || data.ok === false) throw new Error('Unavailable evidence');
      if (area === 'catalog') status.textContent = this.showArchiveCatalog(data.sources);
      else if (area === 'categories') status.textContent = this.showCategories(data.categories);
      else if (area === 'sources') status.textContent = this.showSources(data);
      else status.textContent = this.showDiagnostics(command, data);
    } catch {
      status.textContent = views[command] + ' unavailable. Check the selected source or connection.';
    } finally {
      this.pending = false;
      for (const button of buttons) button.disabled = false;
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
      address.className = 'address';
      address.textContent = sourceAddress(row.url);
      if (address.textContent) { address.href = row.url; address.target = '_blank'; address.rel = 'noopener noreferrer'; address.title = 'Open source record'; }
      const excerpt = document.createElement('p');
      excerpt.textContent = typeof (row.snippet ?? row.content) === 'string' ? (row.snippet ?? row.content).slice(0, 320) : '';
      li.append(title);
      const provenance = document.createElement('p');
      provenance.className = 'muted';
      provenance.textContent = [(row.sources || [row.source || row.engine]).filter(Boolean).join(', '),row.meta?.date,row.meta?.creator,row.meta?.license ? 'Reported license: '+row.meta.license : null,row.meta?.rights ? 'Reported rights: '+row.meta.rights : null,row.meta?.availability,row.meta?.licenseBucket,row.meta?.rightsStatus,row.meta?.reuseConditions,row.meta?.rightsScope,row.meta?.thirdPartyAudioNotice ? 'Third-party soundtrack notice: review, do not reuse audio' : null,row.meta?.observedAt].filter(Boolean).join(' · ');
      if (provenance.textContent) li.append(provenance);
      const rightsLink = row.meta?.licenseUrl || row.meta?.policyUrl;
      if (rightsLink && sourceAddress(rightsLink)) {
        const license = document.createElement('a'); license.className='address'; license.textContent='Read reported license or policy'; license.href=rightsLink; license.target='_blank'; license.rel='noopener noreferrer'; li.append(license);
      }
      if (address.textContent) li.append(address);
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
    if (command === 'config') {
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
