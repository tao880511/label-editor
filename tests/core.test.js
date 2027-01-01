"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("../app/core.js");

test("Code 128 encoding switches B/C and includes valid checksum", () => {
  const numEven = core.encodeCode128("123456");
  assert.equal(numEven[0], 105);
  assert.equal(numEven[numEven.length - 1], 106);

  const mixed = core.encodeCode128("X000EXAMPLE");
  assert.equal(mixed[0], 104);
  assert.equal(mixed[mixed.length - 1], 106);

  const switchToC = core.encodeCode128("AB1234");
  assert.ok(switchToC.includes(99));

  assert.equal(core.encodeCode128(""), null);
  assert.equal(core.encodeCode128("中文"), null);
});

test("Barcode SVG includes 10-module ISO quiet zone", () => {
  const svg = core.barcodeSVG("X000EXAMPLE", "code128");
  assert.ok(svg.includes('viewBox="-10 0 '));
  assert.ok(svg.includes('shape-rendering="crispEdges"'));
});

test("Code 39 encoding supports uppercase/symbols and rejects invalid chars", () => {
  const info = core.barcodeRenderInfo("abc-123", "code39");
  assert.equal(info.error, null);
  assert.equal(info.displayText, "ABC-123");
  assert.ok(info.svg.includes("<rect"));

  const bad = core.barcodeRenderInfo("ABC*123", "code39");
  assert.equal(bad.svg, null);
  assert.ok(bad.error);
});

test("EAN-13 computes check digit and renders 95-module barcode", () => {
  assert.equal(core.ean13CheckDigit("400638133393"), 1);
  const ean = core.encodeEAN13Bits("400638133393");
  assert.equal(ean.code, "4006381333931");
  assert.equal(ean.bits.length, 95);

  assert.equal(core.encodeEAN13Bits("4006381333932"), null);
  assert.equal(core.encodeEAN13Bits("12345"), null);
});

test("QR SVG preserves 1:1 aspect ratio and supports UTF-8", () => {
  const svg = core.qrSVG("https://example.com/?name=测试", "H");
  assert.ok(svg.includes('preserveAspectRatio="xMidYMid meet"'));
  assert.ok(svg.includes("<rect"));
});

test("bindText and findUnboundPlaceholders support case-insensitive fallback", () => {
  const row = { FNSKU: "X001TEST", "产品名": "测试花架", EmptyCol: "" };
  assert.equal(core.bindText("{fnsku}-{产品名}-{EmptyCol}", row), "X001TEST-测试花架-");
  assert.equal(core.bindText("{Missing}", row), "{Missing}");
  assert.equal(core.bindText("{FNSKU}", null), "X000EXAMPLE");

  const missing = core.findUnboundPlaceholders(
    [{ text: "{fnsku}" }, { text: "{BadCol}" }, { text: "{产品名}" }],
    ["FNSKU", "产品名"]
  );
  assert.deepEqual(missing, ["BadCol"]);
});

test("qtyOf respects 0 to skip rows and supports common column aliases", () => {
  assert.equal(core.qtyOf({ "数量": "0" }), 0);
  assert.equal(core.qtyOf({ "数量": 0 }), 0);
  assert.equal(core.qtyOf({ "数量": "" }), 1);
  assert.equal(core.qtyOf({}), 1);
  assert.equal(core.qtyOf({ Qty: "12" }), 12);
  assert.equal(core.qtyOf({ "份数": "1500" }), 999);
});

test("parsePastedData handles quoted CSV with commas, escaped quotes, newlines, and BOM", () => {
  const csv = '\uFEFFFNSKU,产品名,数量\n"X001","Corner Stand 27"" Tall, Black",3\n"X002","Line1\nLine2",0\n';
  const res = core.parsePastedData(csv);
  assert.equal(res.error, null);
  assert.deepEqual(res.cols, ["FNSKU", "产品名", "数量"]);
  assert.equal(res.rows.length, 2);
  assert.equal(res.rows[0]["产品名"], 'Corner Stand 27" Tall, Black');
  assert.equal(res.rows[0]["数量"], "3");
  assert.equal(res.rows[1]["产品名"], "Line1\nLine2");
  assert.equal(res.rows[1]["数量"], "0");

  const tsvWithInch = 'FNSKU\t产品名\t数量\nX000EXAMPLE\tNew - Stand 27" Tall, Black\t10\nX005ABC123\tFlag Bracket\t5';
  const tsvRes = core.parsePastedData(tsvWithInch);
  assert.equal(tsvRes.rows.length, 2);
  assert.equal(tsvRes.rows[0]["产品名"], 'New - Stand 27" Tall, Black');
  assert.equal(tsvRes.rows[0]["数量"], "10");
  assert.equal(tsvRes.rows[1]["数量"], "5");
});

test("decodeTextBuffer decodes UTF-8 BOM, UTF-8, and GB18030/GBK Chinese bytes", () => {
  const utf8Bom = Buffer.concat([Buffer.from([0xEF, 0xBB, 0xBF]), Buffer.from("产品名,数量\n花架,2", "utf8")]);
  assert.equal(core.decodeTextBuffer(new Uint8Array(utf8Bom)), "产品名,数量\n花架,2");

  // GBK bytes for "产品名,数量\n花架,2":
  // 产=B2FA 品=C6B7 名=C3FB 数=CAFD 量=C1BF 花=BBA8 架=BCDÜ? Wait: 架=BCDÜ-> actually let's check iconv or known bytes:
  // "测试" in GBK = B2E2 CAD4
  const gbkTest = new Uint8Array([0xB2, 0xE2, 0xCA, 0xD4, 0x2C, 0x31]);
  assert.equal(core.decodeTextBuffer(gbkTest), "测试,1");
});

test("fitText preserves short text and compresses/truncates long text", () => {
  const shortFit = core.fitText({ w: 46, fontSize: 14 }, "Short");
  assert.equal(shortFit.scaleX, 1);
  assert.equal(shortFit.size, 14);
  assert.equal(shortFit.text, "Short");

  const longFit = core.fitText({ w: 20, fontSize: 14 }, "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ");
  assert.ok(longFit.size >= 7 && longFit.size <= 14);
  assert.ok(longFit.scaleX >= 0.5 && longFit.scaleX <= 1);
  assert.ok(longFit.text.includes("..."));
});
