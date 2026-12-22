// The header script marks the current nav link without building selectors from page names

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";

const SCRIPT = path.resolve(
  import.meta.dirname,
  "../src/capsules/header/header.js"
);

// Only the selectors the script is known to use are answered, so one built
// from a page name fails here as it could in a browser
function element({ dataset = {}, query = {}, queryAll = {}, closest } = {}) {
  const classes = new Set();
  const attrs = {};
  const lookup = (table, selector) => {
    if (!(selector in table))
      throw new Error(`unexpected selector ${selector}`);
    return table[selector];
  };
  return {
    dataset,
    attrs,
    classList: {
      contains: (c) => classes.has(c),
      toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)),
    },
    setAttribute: (k, v) => (attrs[k] = v),
    removeAttribute: (k) => delete attrs[k],
    addEventListener: () => {},
    matches: () => false,
    querySelector: (s) => lookup(query, s),
    querySelectorAll: (s) => lookup(queryAll, s),
    closest: (s) => lookup({ "[data-nav-page]": closest }, s),
  };
}

async function runHeader(navPage, names) {
  const links = names.map((nav) => element({ dataset: { nav } }));
  const list = element({ queryAll: { ".nav-pill__link": links } });
  const toggle = element();
  const nav = element({
    query: { ".nav-pill__list": list, ".nav-pill__toggle": toggle },
  });
  const shell = element({ dataset: { navPage } });
  const root = element({
    query: { ".nav-pill": nav, "[data-theme-status]": null },
    queryAll: { "[data-theme-button='true']": [] },
    closest: shell,
  });
  let observe;
  class MutationObserver {
    constructor(callback) {
      observe = callback;
    }
    observe() {}
  }
  vm.runInNewContext(await readFile(SCRIPT, "utf8"), {
    document: {
      readyState: "complete",
      querySelectorAll: (s) => {
        assert.equal(s, '[data-capsule="header"]');
        return [root];
      },
      addEventListener: () => {},
    },
    window: { matchMedia: () => ({ addEventListener: () => {} }) },
    HTMLElement: { prototype: { popover: null } },
    MutationObserver,
  });
  return { links, shell, observe };
}

const current = (links) =>
  links.filter((l) => l.attrs["aria-current"] === "page").map((l) => l.dataset);

test("a nav name with quotes is matched, not turned into a selector", async () => {
  const names = ["home", `it's "here"`, "about"];
  const { links } = await runHeader(`it's "here"`, names);
  assert.deepEqual(current(links), [{ nav: `it's "here"` }]);
  assert.ok(links[1].classList.contains("is-active"));
  assert.ok(!links[0].classList.contains("is-active"));
});

test("an empty nav page marks no link current", async () => {
  const { links } = await runHeader("", ["home", "about"]);
  assert.deepEqual(current(links), []);
});

test("changing data-nav-page moves the current link", async () => {
  const { links, shell, observe } = await runHeader("home", ["home", "about"]);
  shell.dataset.navPage = "about";
  observe();
  assert.deepEqual(current(links), [{ nav: "about" }]);
  assert.ok(!links[0].classList.contains("is-active"));
});

test("no selector list puts plain fallbacks at the mercy of :has or :popover-open", async () => {
  const css = (await readFile(SCRIPT.replace(/\.js$/, ".css"), "utf8")).replace(
    /\/\*[\s\S]*?\*\//g,
    ""
  );
  // One selector a browser does not know drops every other one in its list
  for (const [, prelude] of css.matchAll(/([^{};]+)\{/g)) {
    if (prelude.trim().startsWith("@")) continue;
    const list = prelude.split(/,(?![^(]*\))/);
    const modern = list.filter((s) => /:has\(|:popover-open/.test(s));
    assert.ok(
      modern.length === 0 || modern.length === list.length,
      `mixed selector list: ${prelude.trim()}`
    );
  }
});
