# Changelog

Notable changes to GachaKit. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [0.2.0] - 2026-12-22

### Added

- `renderPages` and `writePages` on the engine, so a custom build can render every page before it empties `public/` and keep the last good build when a page fails. The README recipe now runs in that order
- Warnings for unknown `config.json` keys, with a suggestion when one looks like a typo (`meta.siteURL` suggests `meta.siteUrl`), and for a relative `meta.image` with no `meta.siteUrl`, which would make `og:image` relative
- Dependabot for npm and GitHub Actions, and a weekly CI run
- A README section on the starter's Content Security Policy
- Tests for `buildPages`, the starter's CSP, the gradient script and the header's current link

### Changed

- `build()` works in `public/.gachakit-build` and swaps the result into `public/` at the end. A capsule build hook that reads or writes `public/` itself, rather than through `pages` and `writeOutput`, sees the last build there and loses what it writes
- `header`: the mobile menu is a native `popover` and the sliding pill is CSS. `header.js` goes from 578 lines to 214. In browsers without anchor positioning, `:has()` or `:popover-open`, the menu stays with its button and the current link keeps its highlight. Changing `data-nav-page` after load moves the highlight with it
- On a page with a header, the column now takes the nav's width from a rule on `body` in the starter's `base.css` instead of from `header.js`. A site that copies the new header should copy that rule too
- `footer` carries `view-transition-name: site-footer`, so a view transition slides it to its new place
- The engine no longer prints a page's build error before throwing it, so a caller that prints it shows it once. When several pages fail, one `BuildError` lists them all; any other error names its page and keeps its stack. The README shows how to catch `BuildError` and print its message without a stack trace
- A page without a `<title>` is no longer titled "GachaKit" when there is no `config.json`. With no `meta.title` to fill it, it is titled after its own file (the home page after the project folder), with a warning
- The starter sets `meta.siteUrl`, so its `og:image` is absolute and it gets a sitemap and canonical links
- GitHub Actions are pinned to commit SHAs
- Dev dependencies updated: eslint, globals, prettier, serve

### Fixed

- A build that fails in a hook or a copy step, or is killed, no longer leaves `public/` half empty. Only a page error kept the last good build before. Builds that overlap take turns
- `photo-card`: Safari no longer paints the cards over the section above them
- A failed data, image or `variables.css` read is no longer printed twice
- `header`: a nav name containing a quote no longer throws while marking the current link
- `header`: the current link in the dark mobile menu clears 4.5:1 contrast
- `buttons`: the light theme no longer washes out 88x31 badges
- The README's install path crashed after `npm init -y`, which writes `"type": "commonjs"`; it now sets `"type": "module"`

### Security

- The starter's Content Security Policy drops `style-src 'unsafe-inline'`. `gradient-background` sets its keyframe waypoints as custom properties instead of writing a `<style>` element, so copy its CSS and JS together
- `npm audit` is clean again (was 7 findings in dev dependencies, from cross-spawn, compression, fast-uri and minimatch)

## [0.1.0] - 2026-09-25

First release, a beta.

### Added

- The build engine, `lib/engine.js`: `<drop>` expansion with slots and `data-*` placeholders, nested pages, cache-busted bundles, head injection for fonts, meta, social and IndieWeb tags, a sitemap, and capsule build hooks
- `config.json` blocks: `fonts`, `externalResources`, `meta` with `siteUrl` and `cleanUrls`, `styles.order`, `scripts.standalone`, `indieweb`
- Eight capsules: `button-array`, `buttons`, `card-list`, `footer`, `gradient-background`, `header`, `page-header`, `photo-card`
- A starter site, design tokens using `light-dark()`, and NASA public-domain sample photos
- `createEngine({ root })`, so another site can install the package and compose the build steps itself
- A test suite on `node --test`, and CI that lints, tests, builds, and installs the packed tarball into a consumer project
- `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md` and `SECURITY.md`

[Unreleased]: https://github.com/AnalogCyan/GachaKit/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/AnalogCyan/GachaKit/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/AnalogCyan/GachaKit/releases/tag/v0.1.0
