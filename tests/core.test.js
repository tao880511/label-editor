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

test("QR SVG preserves 1:1 aspect ratio, 4-module ISO quiet zone, and supports UTF-8", () => {
  const svg = core.qrSVG("https://example.com/?name=测试", "H");
  assert.ok(svg.includes('viewBox="-4 -4 '));
  assert.ok(svg.includes('preserveAspectRatio="xMidYMid meet"'));
  assert.ok(svg.includes("<rect"));

  assert.equal(core.qrRenderInfo("", "M").svg, null);
  assert.equal(core.qrRenderInfo("A".repeat(4000), "H").svg, null);
});

test("bindText and findUnboundPlaceholders support case-insensitive fallback", () => {
  const row = { FNSKU: "X001TEST", "产品名": "测试花架", EmptyCol: "" };
  assert.equal(core.bindText("{fnsku}-{产品名}-{EmptyCol}", row), "X001TEST-测试花架-");
  assert.equal(core.bindText("{Missing}", row), "{Missing}");
  assert.equal(core.bindText("{FNSKU}", null), "X000EXAMPLE");

  const missing = core.findUnboundPlaceholders(
    [{ type: "text", text: "{fnsku}" }, { type: "barcode", text: "{BadCol}" }, { type: "image", text: "{Ignored}" }, { type: "shape", text: "{Ignored2}" }],
    ["FNSKU", "产品名"]
  );
  assert.deepEqual(missing, ["BadCol"]);
});

test("qtyOf and inspectQty handle 0, aliases, invalid values, and caps", () => {
  assert.equal(core.qtyOf({ "数量": "0" }), 0);
  assert.equal(core.qtyOf({ "数量": 0 }), 0);
  assert.equal(core.qtyOf({ "数量": "" }), 1);
  assert.equal(core.qtyOf({}), 1);
  assert.equal(core.qtyOf({ Qty: "12" }), 12);
  assert.equal(core.qtyOf({ "份数": "1500" }), 999);

  assert.equal(core.inspectQty({ "数量": "abc" }).invalid, true);
  assert.equal(core.inspectQty({ "数量": "-3" }).invalid, true);
  assert.equal(core.inspectQty({ "数量": "2000" }).capped, true);
});

test("validatePrintElements detects invalid barcodes, oversized/empty QR, and unmatched placeholders", () => {
  const els = [
    { type: "barcode", barcodeType: "code128", text: "{FNSKU}" },
    { type: "qrcode", qrEcc: "H", text: "{URL}" }
  ];
  const okRes = core.validatePrintElements(els, [
    { rowNum: 1, row: { FNSKU: "X000ABC", URL: "https://a.com" } },
    { rowNum: 2, row: { FNSKU: "X001DEF", URL: "https://b.com" } }
  ], ["FNSKU", "URL"]);
  assert.equal(okRes.ok, true);

  const badRes = core.validatePrintElements(els, [
    { rowNum: 1, row: { FNSKU: "X000ABC", URL: "https://a.com" } },
    { rowNum: 2, row: { FNSKU: "中文错误", URL: "A".repeat(4000) } },
    { rowNum: 3, row: { FNSKU: "", URL: "" } }
  ], ["FNSKU", "URL"]);
  assert.equal(badRes.ok, false);
  assert.equal(badRes.errors.length, 4);
  assert.equal(badRes.errors[0].kind, "barcode");
  assert.equal(badRes.errors[1].kind, "qrcode");
  assert.equal(badRes.errors[2].kind, "barcode");
  assert.equal(badRes.errors[3].kind, "qrcode");

  // Unmatched placeholder inside Code128 barcode must also fail when dataCols is provided
  const phRes = core.validatePrintElements(
    [{ type: "barcode", barcodeType: "code128", text: "{SKU}" }],
    [{ rowNum: 1, row: { FNSKU: "X000ABC" } }],
    ["FNSKU"]
  );
  assert.equal(phRes.ok, false);
  assert.equal(phRes.errors[0].kind, "placeholder");
  assert.equal(phRes.errors[0].text, "{SKU}");
});

test("validateAndNormalizeTemplate rejects broken templates and sanitizes valid ones", () => {
  assert.ok(core.validateAndNormalizeTemplate(null).error);
  assert.ok(core.validateAndNormalizeTemplate([]).error);
  assert.ok(core.validateAndNormalizeTemplate({ label: { w: 50, h: 30, cols: 0 }, elements: [] }).error);
  assert.ok(core.validateAndNormalizeTemplate({ label: { w: "abc", h: 30 }, elements: [] }).error);
  assert.ok(core.validateAndNormalizeTemplate({ label: { w: 50, h: 30 }, elements: [{ type: "bad" }] }).error);
  assert.ok(core.validateAndNormalizeTemplate({
    label: { w: 50, h: 30 },
    elements: [{ type: "image", w: 10, h: 10, src: "javascript:alert(1)" }]
  }).error);

  const good = core.validateAndNormalizeTemplate({
    label: { w: 50, h: 30, cols: 2 },
    elements: [{ id: "el1", type: "text", x: 1, y: 1, w: 40, h: 6, text: "Hi" }]
  });
  assert.equal(good.error, null);
  assert.equal(good.doc.label.cols, 2);
  assert.equal(good.doc.elements[0].fontFamily, "sans");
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

  const gbkTest = new Uint8Array([0xB2, 0xE2, 0xCA, 0xD4, 0x2C, 0x31]);
  assert.equal(core.decodeTextBuffer(gbkTest), "测试,1");
});

test("fitText preserves short text and compresses/truncates long text", () => {
  const shortFit = core.fitText({ w: 46, fontSize: 14 }, "Short");
  assert.equal(shortFit.scaleX, 1);
  assert.equal(shortFit.size, 14);
  assert.equal(shortFit.text, "Short");

  const mediumFit = core.fitText({ w: 48, fontSize: 13.5 }, 'New - Corner Stand 27" Tall, Black');
  assert.equal(mediumFit.size, 13.5);
  assert.ok(mediumFit.scaleX >= 0.42 && mediumFit.scaleX < 1);
  assert.equal(mediumFit.text, 'New - Corner Stand 27" Tall, Black');

  const longFit = core.fitText({ w: 20, fontSize: 14 }, "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ");
  assert.ok(longFit.size >= 7 && longFit.size <= 14);
  assert.ok(longFit.scaleX >= 0.42 && longFit.scaleX <= 1);
  assert.ok(longFit.text.includes("..."));
});
