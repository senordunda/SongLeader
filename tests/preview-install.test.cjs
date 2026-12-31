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

const worker = file("sw.js");
const build = worker.match(/const CACHE_NAME = 'songleader-core-v(\d+)'/)[1];
const transfer = "/preview-shell-v" + build + ".json";
const packed = file(transfer.slice(1));

function candidate({html = page, origin = preview, pack = packed, status = 200, packStatus = 200,
  packType = "application/json", packUrl, badIndex = false} = {}) {
  const calls = [];
  const context = {
    URL, TextEncoder, Response, Headers, crypto: webcrypto,
    self: { location: { origin }, registration: { scope: origin + "/" }, addEventListener() {} },
    fetch: async (url, opts) => {
      const name = url.pathname;
      calls.push({name, opts});
      let data = "/* test */", type = "text/javascript", code = 200;
      if (name === transfer) {
        data = pack; type = packType; code = packStatus;
      } else if (name === "/" || name === "/index.html") {
        data = badIndex && name === "/index.html" ? "<html>Sign in</html>" : html;
        type = "text/html"; code = status;
      } else if (name.endsWith("manifest-review.json") || name.endsWith("manifest.json")) {
        data = file(name.slice(1)); type = "application/json";
      } else if (name.endsWith(".png")) {
        type = "image/png";
      } else if (name.endsWith(".css")) {
        type = "text/css";
      } else if (name.endsWith(".js")) {
        data = file(name.slice(1));
      }
      const response = new Response(data, { status: code, headers: {
        "Content-Type": type, "Content-Length": "999999", "ETag": '"host"',
        "Content-Security-Policy": "object-src 'none'",
      }});
      Object.defineProperty(response, "url", {value: name === transfer && packUrl ? packUrl : url.href});
      return response;
    },
  };
  const api = vm.runInNewContext(worker +
    "\n({downloadShell, downloadShellAsset, downloadPreviewShell, BUILD, CORE_ASSETS})", context);
  return { ...api, calls };
}

test("the generated staging artifact contains exactly the LF-normalized app, with no literal tags", () => {
  assert.equal(JSON.parse(packed), page);
  assert(!packed.includes("<"));
  assert.equal(packed.replace(/\r\n/g, "\n"), JSON.stringify(page).replace(/</g, "\\u003c") + "\n");
});

test("one checked transfer supplies both launch pages, even after internal host edits", async () => {
  for (const html of [page, page.replace("<title>", toolbar + "<title>"),
    page.replace("<!-- sl-body-end -->", toolbar + "<!-- sl-body-end -->"),
    page.replace("<!-- sl-head-start -->", "<!-- sl-head-start -->   "),
    page.replace("</body>", toolbar + "</body>"), page + toolbar, page.replace(/\n/g, "\r\n")]) {
    const sw = candidate({html});
    const entries = new Map(await sw.downloadShell());
    const transfers = sw.calls.filter(x => x.name === transfer);
    assert.equal(transfers.length, 1);
    // Do not let unconsumed asset responses exhaust the browser's connections.
    assert.deepEqual(sw.calls.slice(0, 3).map(x => x.name), ["/", "/index.html", transfer]);
    assert.equal(transfers[0].opts.credentials, "same-origin");
    assert.equal(transfers[0].opts.redirect, "error");
    assert.equal(transfers[0].opts.cache, "reload");
    assert(!entries.has(preview + transfer));
    for (const name of ["/", "/index.html"]) {
      const result = entries.get(preview + name);
      assert.equal(await result.text(), page);
      assert.equal(result.headers.get("Content-Security-Policy"), "object-src 'none'");
      assert(!result.headers.has("ETag") && !result.headers.has("Content-Length"));
    }
  }
});

test("a stale, ambiguous or unauthorized launch page prevents the transfer", async () => {
  for (const html of [page.replace(/app\.js\?v=\d+/, "app.js?v=67"),
    page.replace("<!-- sl-head-start -->", ""), page + "<!-- sl-body-end -->",
    page.replace("sl-build-" + build, "sl-build-67"), "<html>Sign in</html>"]) {
    assert.notEqual(html, page);
    const sw = candidate({html});
    await assert.rejects(sw.downloadShell(), /entry-version|entry-markers/);
    assert(!sw.calls.some(x => x.name === transfer));
  }
  await assert.rejects(candidate({status:401}).downloadShell(), /http-401/);
  await assert.rejects(candidate({badIndex:true}).downloadShell(), /entry-markers/);
});

test("no offline fallback to an altered, denied, redirected or malformed transfer", async () => {
  const changed = page.replace("window.addEventListener", "document.addEventListener");
  assert.notEqual(changed, page);
  for (const [options, expected] of [
    [{pack: JSON.stringify(changed)}, /shell-changed/],
    [{pack: JSON.stringify(page + toolbar)}, /shell-changed/],
    [{pack: JSON.stringify("stale")}, /shell-changed/],
    [{pack: "{}"}, /invalid-json/],
    [{pack: "{"}, /invalid-json/],
    [{pack: "<html>Sign in</html>", packType: "text/html"}, /wrong-type/],
    [{packStatus: 403}, /http-403/],
    [{packUrl: preview + "/login"}, /redirect/],
  ]) await assert.rejects(candidate(options).downloadShell(), expected);
});

test("the preview transfer is never requested by an unrelated origin", async () => {
  const origin = "https://example.invalid";
  const other = candidate({origin});
  await other.downloadShell();
  assert(!other.calls.some(x => x.name === transfer));
  const html = page.replace("</body>", toolbar + "</body>");
  await assert.rejects(candidate({html, origin}).downloadShellAsset("./"), /invalid/);
});

test("the checker covers every offline file and never starts an account session", async () => {
  const source = file("update-check.html");
  const script = source.split("<script>")[1].split("</script>")[0];
  const sw = candidate();
  const capture = script.match(/const urls = (\[[\s\S]*?\]);/);
  const urls = vm.runInNewContext(capture[1], {build: sw.BUILD});
  assert.deepEqual([...urls].sort(), Array.from(sw.CORE_ASSETS, p => new URL(p, preview).href.slice(preview.length)).sort());
  assert(script.includes("const build = '" + sw.BUILD + "'"));
  assert(!/\b(?:localStorage|indexedDB|sessionStorage|unregister|register|fetch|import|delete)\b/.test(script));
  assert(!/<script\s+src=/.test(source));
  new vm.Script(script);
});
