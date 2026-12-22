# Footer Capsule

Minimal slot-based site footer for GachaKit. Content is provided via the `<drop>` slot.

## Usage

```html
<drop capsule="footer">
  <p>&copy; 2024-2025 Your Project. All rights reserved.</p>
</drop>
```

## Dependencies

- Uses CSS variables from `variables.css`
- CSS selector: `footer[data-capsule="footer"]`

## Features

- Centered, muted footer pinned to bottom of page
- Slot-based, any HTML content can be injected
- Minimal styling: flex column, text center, muted colors
- Named `site-footer` for view transitions, so a page swap that moves the footer slides it to its new place. Style the slide with `::view-transition-group(site-footer)`. The name must be unique on a page, so use one footer per page
