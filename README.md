# Creative Search

[Quick start and local verification](docs/QUICKSTART.md)

Source Desk runs focused searches, category lookups and deeper research through the existing CLI. It exposes observed engine evidence and read-only settings. Its [design](DESIGN.md) and [SSSS blocks](ui/chunks) are owner-editable.

SearXNG metasearch plugin. Its manifest registers query, categories, deep, remember, health, engines and stats under `csearch`, a context generator, a half-hour health task and two UI sources. Registration is distinct from functional installed-host verification.

## Configuration and commands

Set `total-recall csearch config set searxngUrl <instance-url>` or override with
`SEARXNG_URL`. With no explicit URL, the plugin reads the shared Auth
`SEARXNG_URL` record. The settings read reports the source and keeps the Auth
value private. Settings validate and persist in the owning SSSS plugin record.
Compilation does not probe external engines. `TR_CLI` may override the host CLI.

```bash
npx total-recall plugin install creative-search
npx total-recall csearch query "search terms"
npx total-recall csearch categories general "climate science"
npx total-recall csearch deep "research topic"
npx total-recall csearch remember "topic"
npx total-recall csearch health
npx total-recall csearch engines
npx total-recall csearch stats
# universal free-source search
npx total-recall csearch sources                    # list free sources
npx total-recall csearch source arxiv "transformers"
npx total-recall csearch search "topic" --sources arxiv,hackernews,github,wikipedia
# instance extras and page reading
npx total-recall csearch answers "what is a transformer"
npx total-recall csearch suggest "transform"
npx total-recall csearch fetch https://example.com/article
npx total-recall csearch news "topic"; npx total-recall csearch images "topic"; npx total-recall csearch videos "topic"
```

## Universal free sources

`csearch sources` lists every source the plugin can reach (32 runnable sources: 22 no-key API adapters, 7 SearXNG-bang adapters, and 3 optional Auth-keyed paid API overlays, plus three disabled footage descriptors). Free no-key API adapters: arXiv, OpenAlex, Semantic Scholar (`SEMANTIC_SCHOLAR_API_KEY` optional; 429 reported honestly), Hacker News, GitHub, Wikipedia, PubMed, Open Library, Crossref, Stack Exchange, Europe PMC, npm, PyPI; plus Internet Archive, German National Library, Library of Congress, Chronicling America, Wikimedia Commons and Openverse images. Sources without a free JSON API run through the configured SearXNG instance's engine bangs (Google Scholar `!gos`, PyPI `!pypi`, npm `!npm`, crates.io `!crates`, Docker Hub `!dh`, Goodreads `!good`, Reddit `!reddit`). `csearch search` fans out across chosen sources, keeps each source's outcome, merges duplicate URLs with their source list, and reports honest degraded/error states. No paid API is required; optional paid overlays (`brave`, `exa`, `tavily`) read their keys strictly from Auth.

`csearch config show|set <key> <value>|apply <JSON>|reset` manages native settings. The settings scene loads and saves through the host CLI and reports failed commands. `config engines` reads the configured instance's real engine list; selected engines are validated before query execution. There are no browser-storage writes or legacy settings imports. Installed-host UI mount and live-instance proof remain required.

## Documentary footage discovery

Use a bounded metadata search, then inspect the original item before reuse. No video or soundtrack is downloaded.

```sh
present csearch sources footage --json
present csearch search --sources prelingerfootage,commonsfootage --limit 5 --timeout 22000 "railroad" --json
present csearch source commonsfootage "cell division" --json
present csearch source nasafootage "cell biology" --json
present csearch sources footage-keyed --json
```

* **Prelinger footage:** [Internet Archive Advanced Search](https://archive.org/advancedsearch.php). Requires both movies and Prelinger collection and a compatible explicit item-license link; collection membership is not a license. Live check returned both parts of This Is My Railroad with a legacy Creative Commons public-domain URL.
* **Commons footage:** [MediaWiki Imageinfo](https://www.mediawiki.org/wiki/API:Imageinfo), [reuse conditions](https://commons.wikimedia.org/wiki/Commons:Reuse). Requires VIDEO mediatype, accepts genuine video Ogg/MIME, excludes audio/stills, unknown/NC/ND/conflicting or restricted metadata. License buckets public-domain, attribution (CC BY), share-alike (CC BY-SA) are conditional; verify adaptation scope, author credit, original license, changes and independent soundtrack/third-party rights. A provider rate limit/error is reported, not bypassed.
* **NASA footage:** [Image & Video Library API](https://images.nasa.gov/docs/images.nasa.gov_api_docs.pdf), [NASA media policy](https://www.nasa.gov/nasa-brand-center/images-and-media/). Manual-review discovery only, not included in compatible-license fan-out. The actual BioSentinel item names third-party production music; metadata is not an item license. Do not reuse soundtrack without clearance.
* **Keyed providers:** [Pexels](https://www.pexels.com/api/documentation/), [Pixabay](https://pixabay.com/api/docs/), [Coverr](https://coverr.co/api/docs/start) listed as disabled until scoped Auth credential, terms and live qualification. No network call, account creation, secret transfer or paid inference.

Footage results include source ID, observed timestamp, canonical item page, media type, creator/credit, reported license link where available, reuse conditions and scope. Results are not clearance or a license grant. Source Desk shows the footage selector, conditional license buckets, manual-review status, and disabled stock providers.

## Current verified limitations

On November 8 the authenticated installed query returned 15 structured results through the shared endpoint. The health and query reads both reported degraded responses from some upstream engines. Memory receipt and selected-node task acceptance are tracked in the [owner project](docs/projects/in-progress/CREATIVE_SEARCH_CARD/CREATIVE_SEARCH_CARD_PROJECT_TRACKER.md).

## Installation boundary

Install as a Present plugin and run `total-recall csearch`. Settings and memory use the Present host. This repository does not declare a standalone brick.

## Using this from an agent

Send web searches here when you want your own metasearch instance rather than a vendor's search tool. It needs a configured instance URL and has no default host.

```bash
total-recall csearch health
total-recall csearch query "<terms>"
total-recall csearch deep "<topic>"
total-recall csearch remember "<topic>"
```

This plugin owns no raw commands.

## Historical source discovery

Source Desk includes an Archive source selector populated from the live registry. Use one named source or an explicit archive fan-out, with per-source results/failures and reported metadata. These no-key integrations do not download media, access private trees or bypass paywalls.

| Source ID | Interface and limits |
|---|---|
| `internetarchive` | [Advanced Search](https://archive.org/advancedsearch.php), [automated access policy](https://archive.org/developers/bots.html): item metadata and original item links; not universal OCR person search or proof of access. |
| `dnb` | [DNB SRU](https://blog.dnb.de/neu-im-dnblab-tool-zur-sru-schnittstellenabfrage-und-mehr/): catalogue records and canonical IDN links, not parish registers; digital access and holdings vary. |
| `loc` | [LoC JSON API](https://www.loc.gov/apis/json-and-yaml/requests/endpoints/): digital collection discovery, not the complete catalogue. |
| `chroniclingamerica` | [Current newspaper collection API](https://www.loc.gov/apis/additional-apis/chronicling-america-api/): the legacy endpoint was retired in 2025. Newspaper OCR/coverage is incomplete. |
| `commons` | [MediaWiki search](https://www.mediawiki.org/wiki/API:Search) and [image metadata](https://www.mediawiki.org/wiki/API:Imageinfo): file landing pages and reported license, which must be verified before use. |
| `openverse` | [Openverse API](https://api.openverse.org/v1/): anonymous image metadata search, indexed licences/attribution; verify rights on the originating item. No media is downloaded. |

Release qualification: Internet Archive, DNB, Commons and Openverse returned live metadata. Library of Congress and Chronicling America implement the documented current API, but timed out during the release probe; they remain individually selectable with clear live-check-pending labels, not included in the verified archive quick search. Runtime failures are always reported.

One bounded page per source; honor rate limits, no background harvesting or retries around restrictions. An empty search is not proof of absence. New no-key API adapters require neither paid credits nor third-party account creation.
