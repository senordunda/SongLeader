"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { webcrypto } = require("node:crypto");

const file = name => fs.readFileSync(path.join(__dirname, "..", name), "utf8");
const page = file("index.html").replace(/\r\n/g, "\n");
const preview = "https://deploy-preview-46--songleader-z8gz.netlify.app";
const toolbar = '<script src="https://example.invalid/toolbar.js"></script>';

function candidate(html, origin = preview, status = 200) {
  const context = {
    URL, TextEncoder, Response, Headers, crypto: webcrypto,
    self: { location: { origin }, registration: { scope: origin + "/" }, addEventListener() {} },
    fetch: async url => {
      const response = new Response(html, { status, headers: {
        "Content-Type": "text/html", "Content-Length": "999999", "ETag": '"host"',
        "Content-Security-Policy": "object-src 'none'",
      }});
      Object.defineProperty(response, "url", {value: url.href});
      return response;
    },
  };
  return vm.runInNewContext(file("sw.js") +
    "\n({downloadShellAsset, BUILD, CORE_ASSETS})", context);
}

test("both preview entries match the exact reviewed source despite host overlays", async () => {
  for (const altered of [page, page.replace("<head>", "<head>" + toolbar),
    page.replace("</head>", toolbar + "</head>"), page.replace("<body>", "<body>" + toolbar),
    page.replace("</body>", toolbar + "</body>"), page + toolbar, page.replace(/\n/g, "\r\n")]) {
    const sw = candidate(altered);
    for (const name of ["./", "./index.html"]) {
      const [key, result] = await sw.downloadShellAsset(name);
      assert.equal(key, new URL(name, preview).href);
      assert.equal(await result.text(), page);
      assert.equal(result.headers.get("Content-Security-Policy"), "object-src 'none'");
      assert(!result.headers.has("ETag") && !result.headers.has("Content-Length"));
    }
  }
});

test("reject an old script, changed inline code, ambiguous markers, authentication wall or error", async () => {
  for (const html of [page.replace(/app\.js\?v=\d+/, "app.js?v=67"),
    page.replace("window.addEventListener", "document.addEventListener"),
    page.replace("<!-- sl-head-start -->", ""), page + "<!-- sl-body-end -->",
    page.replace("<title>", toolbar + "<title>"), "<html>Sign in</html>"]) {
    assert.notEqual(html, page);
    await assert.rejects(candidate(html).downloadShellAsset("./"), /entry-changed|entry-markers/);
  }
  await assert.rejects(candidate(page, preview, 401).downloadShellAsset("./"), /http-401/);
});

test("the preview exception never applies to another host", async () => {
  const html = page.replace("</body>", toolbar + "</body>");
  await assert.rejects(candidate(html, "https://example.invalid").downloadShellAsset("./"), /invalid/);
});

test("the checker covers every offline file and never starts an account session", async () => {
  const source = file("update-check.html");
  const script = source.split("<script>")[1].split("</script>")[0];
  const sw = candidate(page);
  const capture = script.match(/const urls = (\[[\s\S]*?\]);/);
  const urls = vm.runInNewContext(capture[1], {build: sw.BUILD});
  assert.deepEqual([...urls].sort(), Array.from(sw.CORE_ASSETS, p => new URL(p, preview).href.slice(preview.length)).sort());
  assert(script.includes("const build = '" + sw.BUILD + "'"));
  assert(!/\b(?:localStorage|indexedDB|sessionStorage|unregister|register|fetch|import|delete)\b/.test(script));
  assert(!/<script\s+src=/.test(source));
  new vm.Script(script);
});
