---
name: creative-search
description: "SearXNG-powered creative metasearch with categories, deep research, and memory integration."
version: 2.4.2
repo_scoped: false
---

# Creative Search

SearXNG-powered creative metasearch with categories, deep research, and memory integration.

## When to Use

Use the `creative-search` Present plugin (`total-recall csearch`) instead of ad-hoc scripts or raw commands whenever working on creative search tasks.

## Commands

```bash
total-recall csearch --help
total-recall csearch config  # Validated instance settings in SSSS
total-recall csearch query  # Search for terms
total-recall csearch health  # Check SearXNG health
total-recall csearch engines  # List active engines
total-recall csearch categories  # Search with category filter
total-recall csearch deep  # Multi-step deep research
total-recall csearch remember  # Search and save to TR memory
total-recall csearch stats  # Engine health stats
total-recall csearch answers <query>  # Instant answers, corrections and suggestions
total-recall csearch suggest <prefix>  # Instance autocomplete suggestions
total-recall csearch fetch <url>  # Read a result page and extract its text
total-recall csearch news <terms>  # Search the news category
total-recall csearch images <terms>  # Search the images category
total-recall csearch videos <terms>  # Search the videos category
total-recall csearch sources  # List available free API, SearXNG-bang, and optional paid-API sources
total-recall csearch source <id> <query>  # Query one named source adapter directly
total-recall csearch search <query> --sources <list>  # Fan out across multiple sources with merged ranked evidence
```

## Documentary footage

`present csearch sources footage --json` lists two keyless compatible-item-license metadata sources: `prelingerfootage` and `commonsfootage`. Fan out explicitly with `present csearch search --sources prelingerfootage,commonsfootage --limit 5 --timeout 22000 "topic" --json`. Review item links and exact licenses; CC BY-SA requires adaptation-license review, and independent audio, releases, and third-party rights must be checked. `nasafootage` is separate manual-review metadata only (not compatible-license fan-out). `present csearch sources footage-keyed --json` lists unavailable Pexels/Pixabay/Coverr descriptors. No media downloading or paid requests.

## Public historical archives

`present csearch sources archives --json` lists six no-key archive sources. Query one with `present csearch source internetarchive "historic atlas" --json`, `dnb` (German bibliography), `loc` (digital collections), `chroniclingamerica` (historic US newspaper collection), `commons` (image file metadata), or `openverse` (open-license image discovery). Explicit fan-out: `present csearch search --sources internetarchive,dnb,openverse --limit 5 --timeout 22000 "historical map" --json`. These are metadata searches, not proof of full-text access, personal genealogy, or reuse rights. Inspect originals and rights statements; don't bypass access restrictions or upstream rate limits.

## Native Source Desk

In Present Home, the scoped Creative Search desk accepts a bounded Unicode search phrase, selects general/news/image/video or documentary metadata, and displays source-linked results with reported rights and date where available. The native host can invoke only explicitly declared read operations; it cannot change configuration, fetch arbitrary URLs, save memory, or access credentials. The owner CLI remains available for those separate workflows. An unavailable or changed scope clears previous results.

Native owner brand: the manifest declares the static discovery-prism asset at `ui/logo.svg`; Source Desk plum/clay palette matches the native Home.

## Typed native search
Present Home uses the exact signed local-global owner callback `home-search-owner` for public metadata catalog/query only. The Home exposes web, image, footage, audio metadata and document types with allowed key-free engines. Cancelled or changed scopes discard results. No paid/credentialed engines, generic CLI invocation, media bytes, playback, or download are authorized by this Home. Report item rights and provenance as provider assertions. Broader operator-authorized CLI settings remain separate.

### Scoped Source Desk CLI Operations

`present csearch home-search --json` validates and executes a bounded typed Source Desk query, and `present csearch home-settings --json` returns a redacted Source Desk settings summary without exposing credentials.
