import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import test, { after } from "node:test";
import vm from "node:vm";
import { BuildError } from "../lib/engine.js";
import { cleanup, makeProject, readOutput } from "./helpers.js";

after(cleanup);

const PAGE = `<html><head><!-- EXTERNAL_RESOURCES --><title>Home</title>
<link rel="stylesheet" href="./styles.css" /><script src="/scripts.js"></script>
</head><body><drop capsule="box"></drop></body></html>`;

const BASE = {
  "src/config.json": JSON.stringify({ meta: { title: "Site" } }),
  "src/pages/index.html": PAGE,
  "src/capsules/box/box.html": "<div class='box'></div>",
  "src/capsules/box/box.css": ".box{color:red}",
  "src/capsules/box/box.js": "const boxed = 1;",
  "src/styles/variables.css": ":root{--font-base: serif;}",
  "src/styles/base.css": "body{margin:0}",
};

test("a project with only pages builds", async () => {
  const { root, engine } = await makeProject({
    "src/pages/index.html":
      "<html><head><title>Bare</title></head><body></body></html>",
  });
  await engine.build();
  assert.match(await readOutput(root, "index.html"), /Bare/);
});

test("a project with no pages fails with a clear message", async () => {
  const { engine } = await makeProject({ "src/config.json": "{}" });
  await assert.rejects(() => engine.build(), /needs one page to build/);
});

test("nested pages keep their directory", async () => {
  const { root, engine } = await makeProject({
    ...BASE,
    "src/pages/notes/index.html":
      "<html><head><title>Notes</title></head><body></body></html>",
  });
  await engine.build();
  assert.match(await readOutput(root, "notes/index.html"), /Notes/);
});

test("bundles hold the global styles in order, then the capsules in use", async () => {
  const { root, engine } = await makeProject({
    ...BASE,
    "src/capsules/unused/unused.html": "<p></p>",
    "src/capsules/unused/unused.css": ".unused{}",
  });
  await engine.build();

  const css = await readOutput(root, "styles.css");
  assert.ok(css.indexOf("variables.css") < css.indexOf("base.css"));
  assert.match(css, /Capsule: box/);
  assert.doesNotMatch(css, /Capsule: unused/);
});

test("the stylesheet order is configurable", async () => {
  const { root, engine } = await makeProject({
    ...BASE,
    "src/config.json": JSON.stringify({
      meta: { title: "Site" },
      styles: { order: ["base.css", "variables.css"] },
    }),
  });
  await engine.build();

  const css = await readOutput(root, "styles.css");
  assert.ok(css.indexOf("base.css") < css.indexOf("variables.css"));
});

test("capsule scripts are wrapped so two capsules cannot collide", async () => {
  const { root, engine } = await makeProject(BASE);
  await engine.build();
  assert.match(
    await readOutput(root, "scripts.js"),
    /\(\(\) => \{\nconst boxed/
  );
});

test("a script without a final semicolon does not run into the next", async () => {
  const { root, engine } = await makeProject({
    ...BASE,
    "src/scripts/a.js": "globalThis.ran = []\nglobalThis.ran.push('a')",
    "src/scripts/b.js": "(() => globalThis.ran.push('b'))()",
    "src/capsules/box/box.js": "globalThis.ran.push('box')",
  });
  await engine.build();
  const context = {};
  vm.runInNewContext(await readOutput(root, "scripts.js"), context);
  assert.deepEqual([...context.ran], ["a", "b", "box"]);
});

test("standalone scripts are copied out of the bundle, and are configurable", async () => {
  const { root, engine } = await makeProject({
    ...BASE,
    "src/config.json": JSON.stringify({
      meta: { title: "Site" },
      scripts: { standalone: ["early.js"] },
    }),
    "src/scripts/early.js": "// early",
    "src/scripts/main.js": "// main",
  });
  await engine.build();

  const bundle = await readOutput(root, "scripts.js");
  assert.match(bundle, /main.js/);
  assert.doesNotMatch(bundle, /early.js/);
  assert.match(await readOutput(root, "scripts/early.js"), /early/);
});

test("bundle links are cache-busted however they are written", async () => {
  const { engine } = await makeProject();
  const html = engine.bustAssetPaths(
    `<link href="./styles.css"><link href='/styles.css'><script src="scripts.js">`,
    "abc123"
  );
  assert.match(html, /href="\.\/styles.css\?v=abc123"/);
  assert.match(html, /href='\/styles.css\?v=abc123'/);
  assert.match(html, /src="scripts.js\?v=abc123"/);
});

test("theme-init is cache-busted by default, as in the page build", async () => {
  const { engine } = await makeProject();
  const html = engine.bustAssetPaths(
    '<script src="/scripts/theme-init.js"></script>',
    "abc123"
  );
  assert.match(html, /src="\/scripts\/theme-init.js\?v=abc123"/);
});

test("without a build hash the links are left alone", async () => {
  const { engine } = await makeProject();
  const input = '<link href="./styles.css">';
  assert.equal(engine.bustAssetPaths(input, undefined), input);
});

test("the build hash covers config.json", async () => {
  const files = {
    ...BASE,
    "src/config.json": JSON.stringify({
      fonts: { primary: { name: "Nunito" } },
      meta: { title: "Site" },
    }),
  };
  const first = await makeProject(files);
  const before = await first.engine.generateHash();

  const second = await makeProject({
    ...files,
    "src/config.json": JSON.stringify({
      fonts: { primary: { name: "Comic Sans MS" } },
      meta: { title: "Site" },
    }),
  });
  assert.notEqual(await second.engine.generateHash(), before);
});

test("the sitemap lists pages, skips 404, and honours clean URLs", async () => {
  const { root, engine } = await makeProject({
    ...BASE,
    "src/config.json": JSON.stringify({
      meta: { title: "Site", siteUrl: "https://e.com", cleanUrls: true },
    }),
    "src/pages/about.html":
      "<html><head><title>About</title></head><body></body></html>",
    "src/pages/404.html":
      "<html><head><title>Gone</title></head><body></body></html>",
  });
  await engine.build();

  const xml = await readOutput(root, "sitemap.xml");
  assert.match(xml, /<loc>https:\/\/e.com\/<\/loc>/);
  assert.match(xml, /<loc>https:\/\/e.com\/about<\/loc>/);
  assert.doesNotMatch(xml, /404/);
});

test("static files are copied verbatim", async () => {
  const { root, engine } = await makeProject({
    ...BASE,
    "src/static/robots.txt": "User-agent: *",
    "src/static/.well-known/security.txt": "Contact: mailto:a@b.c",
  });
  await engine.build();

  assert.equal(await readOutput(root, "robots.txt"), "User-agent: *");
  assert.match(await readOutput(root, ".well-known/security.txt"), /Contact/);
});

test("a failing capsule build hook fails the build", async () => {
  const { engine } = await makeProject({
    ...BASE,
    "src/capsules/box/build.js":
      "export function build() { throw new Error('boom'); }",
  });
  await assert.rejects(
    () => engine.build(),
    /Build script for capsule "box" failed: boom/
  );
});

test("a capsule build hook cannot write outside public/", async () => {
  const { engine } = await makeProject({
    ...BASE,
    "src/capsules/box/build.js":
      "export async function build({ writeOutput }) { await writeOutput('../escaped.txt', 'x'); }",
  });
  await assert.rejects(() => engine.build(), /resolves outside public\//);
});

test("a capsule build hook writes into public/", async () => {
  const { root, engine } = await makeProject({
    ...BASE,
    "src/capsules/box/build.js":
      "export async function build({ writeOutput, pages }) { await writeOutput('feed.xml', Object.keys(pages).join(',')); }",
  });
  await engine.build();
  assert.equal(await readOutput(root, "feed.xml"), "index.html");
});

test("config.json is not published to the site", async () => {
  const { root, engine } = await makeProject(BASE);
  await engine.build();
  await assert.rejects(() => fs.stat(path.join(root, "public", "config.json")));
});

test("a missing config falls back to defaults, a malformed one fails", async () => {
  const { engine: withoutConfig } = await makeProject({
    "src/pages/index.html": PAGE,
  });
  assert.deepEqual((await withoutConfig.loadConfig()).meta, {});

  const { engine: withBadConfig } = await makeProject({
    "src/config.json": "{ oops",
  });
  await assert.rejects(
    () => withBadConfig.loadConfig(),
    /src\/config.json is not valid JSON/
  );
});

test("buildPages writes every page and returns what it wrote", async () => {
  const { root, engine } = await makeProject(BASE);
  const config = await engine.loadConfig();
  const capsules = await engine.loadCapsules();
  const used = new Set();
  const { pagesMap } = await engine.buildPages(capsules, config, used);
  assert.deepEqual(Object.keys(pagesMap), ["index.html"]);
  assert.equal(await readOutput(root, "index.html"), pagesMap["index.html"]);
  assert.match(pagesMap["index.html"], /class='box'/);
  assert.deepEqual([...used], ["box"]);
});

test("renderPages writes nothing, so a failed page leaves the last build", async () => {
  const { root, engine } = await makeProject(BASE);
  await engine.build();
  const before = await readOutput(root, "index.html");

  await fs.writeFile(
    path.join(root, "src/pages/about.html"),
    "<html><head><title>About</title></head><body></body></html>"
  );
  const config = await engine.loadConfig();
  const capsules = await engine.loadCapsules();
  const pagesMap = await engine.renderPages(capsules, config, new Set());
  assert.deepEqual(Object.keys(pagesMap), ["about.html", "index.html"]);
  await assert.rejects(() => fs.stat(path.join(root, "public", "about.html")));

  await fs.writeFile(
    path.join(root, "src/pages/index.html"),
    "<html><head></head><body><drop capsule='box'></body></html>"
  );
  await assert.rejects(
    () => engine.renderPages(capsules, config, new Set()),
    /Unclosed <drop>/
  );
  assert.equal(await readOutput(root, "index.html"), before);

  await engine.writePages(pagesMap);
  assert.match(await readOutput(root, "about.html"), /About/);
});

test("a source error is thrown once as a BuildError, not printed as well", async () => {
  const { engine } = await makeProject({
    ...BASE,
    "src/pages/index.html":
      "<html><head></head><body><drop capsule='nope'></drop></body></html>",
  });
  const printed = [];
  const original = console.error;
  console.error = (...args) => printed.push(args.join(" "));
  try {
    await assert.rejects(
      () => engine.build(),
      (err) =>
        err instanceof BuildError &&
        /Capsule "nope" not found on page index\.html/.test(err.message)
    );
  } finally {
    console.error = original;
  }
  assert.deepEqual(printed, []);
});

test("every failing page is reported, in one BuildError", async () => {
  const broken = "<html><head></head><body><drop capsule='box'></body></html>";
  const { engine } = await makeProject({
    ...BASE,
    "src/pages/a.html": broken,
    "src/pages/b.html": broken,
  });
  await assert.rejects(
    () => engine.build(),
    (err) =>
      err instanceof BuildError &&
      /^2 pages failed:\n {2}Unclosed <drop> tag on page a\.html\n {2}Unclosed <drop> tag on page b\.html$/.test(
        err.message
      )
  );
});

test(
  "a failure that is not a BuildError keeps its cause and names the page",
  { skip: process.platform === "win32" || process.getuid?.() === 0 },
  async () => {
    const { root, engine } = await makeProject(BASE);
    const locked = path.join(root, "src/pages/locked.html");
    await fs.writeFile(locked, "<html></html>");
    await fs.chmod(locked, 0);
    await assert.rejects(
      () => engine.build(),
      (err) =>
        !(err instanceof BuildError) &&
        /^Failed building page locked\.html: /.test(err.message) &&
        err.cause?.code === "EACCES"
    );
  }
);

// Every file under public/ with its contents
async function outputOf(root) {
  const dir = path.join(root, "public");
  const files = {};
  for (const entry of await fs.readdir(dir, {
    recursive: true,
    withFileTypes: true,
  })) {
    if (!entry.isFile()) continue;
    const full = path.join(entry.parentPath, entry.name);
    files[path.relative(dir, full)] = await fs.readFile(full, "utf-8");
  }
  return files;
}

test("a failure after the pages render leaves the last build as it was", async () => {
  const { root, engine } = await makeProject({
    ...BASE,
    "src/data/a.json": "{}",
  });
  await engine.build();
  const before = await outputOf(root);

  await fs.writeFile(
    path.join(root, "src/pages/new.html"),
    "<html><head><title>New</title></head><body></body></html>"
  );
  const hook = path.join(root, "src/capsules/box/build.js");
  await fs.writeFile(
    hook,
    `export async function build({ writeOutput }) {
      await writeOutput("index.html", "half done");
      throw new Error("hook bug");
    }`
  );
  await assert.rejects(() => engine.build(), /hook bug/);
  assert.deepEqual(await outputOf(root), before);

  // the engine still works after a failure, and drops what is gone
  await fs.rm(hook);
  await fs.rm(path.join(root, "src/data"), { recursive: true });
  await engine.build();
  const after = Object.keys(await outputOf(root));
  assert.ok(after.includes("new.html"));
  assert.ok(!after.some((file) => file.startsWith("data")));
  assert.ok(!after.some((file) => file.startsWith(".gachakit-build")));
});

test("a killed build leaves the last one, and the next clears up after it", async () => {
  const { root, engine } = await makeProject(BASE);
  await engine.build();
  const before = await outputOf(root);

  const hook = path.join(root, "src/capsules/box/build.js");
  await fs.writeFile(
    hook,
    "export const build = () => process.kill(process.pid, 'SIGKILL');"
  );
  const { signal } = spawnSync(process.execPath, [
    "--input-type=module",
    "-e",
    `import { createEngine } from ${JSON.stringify(import.meta.resolve("../lib/engine.js"))};
     await createEngine({ root: process.argv[1] }).build();`,
    root,
  ]);
  assert.equal(signal, "SIGKILL");
  const after = await outputOf(root);
  for (const [file, content] of Object.entries(before)) {
    assert.equal(after[file], content, file);
  }

  await fs.rm(hook);
  await engine.build();
  assert.deepEqual(await outputOf(root), before);
});

const ENGINE = JSON.stringify(import.meta.resolve("../lib/engine.js"));

function buildInAnotherProcess(root) {
  const child = spawn(process.execPath, [
    "--input-type=module",
    "-e",
    `import { createEngine } from ${ENGINE};
     await createEngine({ root: process.argv[1] }).build();`,
    root,
  ]);
  return new Promise((resolve) => child.on("exit", resolve));
}

test("overlapping builds take turns, in one engine and across processes", async () => {
  const { root, engine } = await makeProject({
    ...BASE,
    "src/static/a/b.txt": "b",
    "src/data/a.json": "{}",
  });
  await engine.build();
  const before = await outputOf(root);

  await Promise.all([engine.build(), engine.build(), engine.build()]);
  assert.deepEqual(await outputOf(root), before);

  const exits = await Promise.all(
    [1, 2, 3, 4].map(() => buildInAnotherProcess(root))
  );
  assert.deepEqual(exits, [0, 0, 0, 0]);
  assert.deepEqual(await outputOf(root), before);
});

test("a lock left by a dead process does not block the next build", async () => {
  const { root, engine } = await makeProject(BASE);
  await engine.build();
  const { pid } = spawnSync(process.execPath, ["-e", ""]);
  for (const owner of [pid, process.pid]) {
    await fs.writeFile(path.join(root, "public/.gachakit-lock"), `${owner}`);
    await engine.build();
  }
  assert.ok(!(".gachakit-lock" in (await outputOf(root))));
});

test("a build killed mid-swap is undone by the next, even if that one fails", async () => {
  const { root, engine } = await makeProject(BASE);
  await engine.build();
  const before = await outputOf(root);

  const { signal } = spawnSync(process.execPath, [
    "--input-type=module",
    "-e",
    `import fs from "node:fs/promises";
     import { createEngine } from ${ENGINE};
     const rename = fs.rename;
     let calls = 0;
     fs.rename = (...args) =>
       ++calls === 3 ? process.kill(process.pid, "SIGKILL") : rename(...args);
     await createEngine({ root: process.argv[1] }).build();`,
    root,
  ]);
  assert.equal(signal, "SIGKILL");
  assert.notDeepEqual(await outputOf(root), before);

  await fs.writeFile(
    path.join(root, "src/capsules/box/build.js"),
    "export function build() { throw new Error('hook bug'); }"
  );
  await assert.rejects(() => engine.build(), /hook bug/);
  assert.deepEqual(await outputOf(root), before);
});

test(
  "a copy that fails is thrown without being printed as well",
  { skip: process.platform === "win32" || process.getuid?.() === 0 },
  async () => {
    for (const file of ["src/data/a.json", "src/images/a.png"]) {
      const { root, engine } = await makeProject({ ...BASE, [file]: "x" });
      await fs.chmod(path.join(root, file), 0);
      const printed = [];
      const original = console.error;
      console.error = (...args) => printed.push(args.join(" "));
      try {
        await assert.rejects(() => engine.build(), { code: "EACCES" });
      } finally {
        console.error = original;
      }
      assert.deepEqual(printed, []);
    }
  }
);

test("writePages refuses a path outside public/ before it writes any", async () => {
  const { root, engine } = await makeProject(BASE);
  for (const file of ["../escape.html", "a/../../escape.html", "/tmp/x.html"]) {
    await assert.rejects(
      () => engine.writePages({ "ok.html": "ok", [file]: "x" }),
      (err) =>
        err instanceof BuildError && /resolves outside public/.test(err.message)
    );
  }
  await assert.rejects(() => fs.stat(path.join(root, "public")));
});
