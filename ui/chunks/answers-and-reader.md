---
type: ui-chunk:chunk
plugin: creative-search
id: answers-and-reader
title: Instant answers, suggestions and page reader
description: Retrieve direct SearXNG answers and autocomplete terms, or extract readable text from an HTTP(S) result page.
timestamp: "2026-12-30T21:42:00Z"
intents: [get instant search answers, suggest query completions, read and extract web result page text]
surfaces: [page, right]
operations: [answers, suggest, fetch]
---
<section data-design-component="source-note" aria-label="Instant answers and page reader">
  <p data-design-component="desk-label">Answers &amp; reader</p>
  <h2>Answers, autocomplete and SSRF-safe reader</h2>
  <p>Use <code>answers</code> for direct answers, corrections and infoboxes, <code>suggest</code> for instance autocomplete candidates, and <code>fetch</code> to read bounded plain text from public HTTP(S) result URLs.</p>
</section>