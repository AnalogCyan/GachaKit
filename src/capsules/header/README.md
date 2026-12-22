# Header Capsule

Responsive navigation pill with embedded theme toggle and mobile hamburger menu.

## Features

- Glassmorphic nav pill with a sliding indicator, done in CSS
- Embedded theme toggle (light/dark/auto)
- Mobile hamburger whose menu is a native `popover`, so Escape and outside clicks close it
- Configurable via `data-theme-key` attribute

## Usage

```html
<drop capsule="header" data-theme-key="your_theme_key">
  <li class="nav-pill__item">
    <a href="/" class="nav-pill__link" data-nav="home">
      <i class="ri-home-5-line" aria-hidden="true"></i>
      <span class="nav-pill__text">Home</span>
    </a>
  </li>
</drop>
```

## Technical Notes

- The active link is the one whose `data-nav` matches `data-nav-page` on an enclosing element, usually `<body>` or `page-header`. It gets `is-active` and `aria-current="page"`
- The sliding pill is CSS only: links share one grid column width and the pill moves by whole columns to the hovered or focused link, resting on the current one. The index rules cover up to eight links; past the eighth the pill hides and the link only changes colour
- The mobile menu is a `popover`; the script closes it when a link is followed, focus leaves it or the window grows past 720px. Browsers without `popover` get a class toggle with the same behaviour
- The column the page sits in takes the nav's width from a rule on `body` in the starter's `base.css`, bounded by `--container-min-width` and `--container-max-width`. Copy that rule along with the capsule
- Changing `data-nav-page` after load moves the current link with it, for sites that swap pages in place
- Theme toggle reads `data-theme-key` for localStorage key (defaults to `gachakit_theme`)

## Custom theme key

`theme-init.js` applies the stored theme before first paint and reads its key from its own `<script>` tag. When you set `data-theme-key` on the header, set the same value on that tag, or the page flashes the theme stored under the default key:

```html
<script src="/scripts/theme-init.js" data-theme-key="your_theme_key"></script>
```

## One per page

The nav list carries a fixed `id="nav-pill-menu"`, which the toggle points at with `popovertarget`. Two headers on one page would duplicate that id and break the association, so drop this capsule once per page. `page-header` wraps it for you.
