"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {test} = require("node:test");
const vm = require("node:vm");

const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const languages = JSON.parse(read("page.js").match(/const languageNames = (\{[^}]+\});/)[1]);
const tags = Object.keys(languages);
const catalogs = {};
for (const tag of tags) {
    vm.runInNewContext(read("locales/" + tag + ".js"), {window: {puremdLocales: catalogs}});
}

test("the language menu and localized pages use the same catalogs", () => {
    assert.deepEqual(Object.keys(catalogs).sort(), tags.slice().sort());
    for (const page of ["index", "download", "pricing", "manifesto", "privacy"]) {
        const html = read(page + ".html");
        for (const [, key] of html.matchAll(/data-(?:i18n|label|description)="([^"]+)"/g)) {
            assert.ok(Object.hasOwn(catalogs["zh-CN"], key), page + ": " + key);
        }
    }
});

const placeholders = s => (s.match(/\{[^}]+\}/g) || []).sort();
const structure = text => text.split("\n").map(line => line.match(/^(?:##? |> |- \[ \] |$)/)?.[0] ?? "paragraph");
const source = catalogs["zh-CN"];
for (const [tag, copy] of Object.entries(catalogs)) {
    test(tag + " has complete messages, formatting and file examples", () => {
        assert.equal(copy.languageName, languages[tag]);
        assert.doesNotMatch(copy.headlineSimple, /\p{P}\s*$/u, "headlineSimple");
        assert.doesNotMatch(copy.headlineLocal, /\p{P}\s*$/u, "headlineLocal");
        assert.deepEqual(Object.keys(copy).sort(), Object.keys(source).sort());
        for (const [key, text] of Object.entries(copy)) {
            if (key === "documents") continue;
            assert.equal(typeof text, "string", key);
            assert.ok(text.trim() || key === "subtitleSeparator", key);
            assert.deepEqual(placeholders(text), placeholders(source[key]), key);
        }
        assert.equal(copy.documents.length, source.documents.length);
        const names = new Set();
        copy.documents.forEach((text, i) => {
            const name = text.split("\n", 1)[0].slice(2);
            assert.ok(name && !names.has(name));
            names.add(name);
            assert.deepEqual(structure(text), structure(source.documents[i]), name);
            assert.equal(text.split("**").length, source.documents[i].split("**").length, name);
            assert.doesNotMatch(text, /\*\*\s*\*\*/);
        });
        for (const token of ["PNG", "JPEG", "GIF", "WebP", "TXT", "CSV", "UTF-8", "assets", "images", "attachments"]) {
            assert.ok(copy.attachmentsAnswer.includes(token), token);
        }
        assert.match(copy.syncLimitsAnswer, /65[,.\s]?536/);
        for (const limit of [/(?<!\d)4\s*GiB/, /64\s*GiB/, /8\s*MiB/, /2\s*MiB/]) {
            assert.match(copy.syncLimitsAnswer, limit);
        }
        assert.match(copy.earlyLimitAnswer, /512/);
        assert.match(copy.checkoutHint, /15/);
        assert.match(copy.onlineCheckAnswer, /30/);
        assert.match(copy.refundAnswer, /7/);
    });
}
