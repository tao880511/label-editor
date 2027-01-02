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

test("barcode and QR SVGs use transparent backgrounds without white fill rects", () => {
  const bc = core.barcodeSVG("X005CPJR5N", "code128");
  const qr = core.qrSVG("FBA19X5WRZX0", "M");
  assert.ok(!bc.includes('fill="#fff"') && !bc.includes('fill="#ffffff"'));
  assert.ok(!qr.includes('fill="#fff"') && !qr.includes('fill="#ffffff"'));
});

test("stripWhiteFromRGBA clears edge-connected white while preserving enclosed white text", () => {
  // 5x5 RGBA: white border + enclosed 3x3 black box with center (2,2) white pixel
  const w = 5, h = 5;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      const isBlackRing = (x >= 1 && x <= 3 && y >= 1 && y <= 3) && !(x === 2 && y === 2);
      data[o] = data[o + 1] = data[o + 2] = isBlackRing ? 0 : 255;
      data[o + 3] = 255;
    }
  }
  core.stripWhiteFromRGBA(data, w, h, { threshold: 240, mode: "edge" });
  assert.equal(data[3], 0); // outer corner (0,0) cleared
  assert.equal(data[(2 * w + 2) * 4 + 3], 255); // enclosed center white pixel preserved!
});

test("computeContentBounds and cropPhysicalMm trim empty margins accurately", () => {
  const w = 20, h = 20;
  const data = new Uint8ClampedArray(w * h * 4).fill(255);
  // Put a black 4x4 block at x=4..7, y=2..5
  for (let y = 2; y < 6; y++) {
    for (let x = 4; x < 8; x++) {
      const o = (y * w + x) * 4;
      data[o] = data[o + 1] = data[o + 2] = 0;
    }
  }
  const b = core.computeContentBounds(data, w, h, 245, 1);
  assert.deepEqual(b, { x: 3, y: 1, w: 6, h: 6, empty: false });
  const mm = core.cropPhysicalMm(100, 150, { x: 0, y: 0, w: 0.9, h: 0.5 });
  assert.deepEqual(mm, { w: 90, h: 75 });
});

test("buildPdfElementsAndBatch merges fragments, filters crop, detects dynamic cols, and matchElementsByText searches across pages", () => {
  const pages = [
    {
      wMm: 100, hMm: 150, bgDataUrl: "data:image/png;base64,AAA",
      items: [
        { str: "发货地：", xMm: 50, yMm: 10, wMm: 10, hMm: 3, fontPt: 8 },
        { str: "汉昌街道", xMm: 50, yMm: 14, wMm: 12, hMm: 3, fontPt: 8 },
        { str: "D1栋", xMm: 62.2, yMm: 14, wMm: 6, hMm: 3, fontPt: 8 },
        { str: "FCB-2in1-brown", xMm: 54, yMm: 70, wMm: 16, hMm: 3, fontPt: 7 },
        { str: "ShouldBeCropped", xMm: 50, yMm: 140, wMm: 20, hMm: 3, fontPt: 8 }
      ]
    },
    {
      wMm: 100, hMm: 150, bgDataUrl: "data:image/png;base64,BBB",
      items: [
        { str: "发货地：", xMm: 50, yMm: 10, wMm: 10, hMm: 3, fontPt: 8 },
        { str: "汉昌街道D1栋", xMm: 50, yMm: 14, wMm: 18.2, hMm: 3, fontPt: 8 },
        { str: "MC-200ML-YE", xMm: 58, yMm: 70, wMm: 12, hMm: 3, fontPt: 7 },
        { str: "ShouldBeCropped", xMm: 50, yMm: 140, wMm: 20, hMm: 3, fontPt: 8 }
      ]
    }
  ];
  const out = core.buildPdfElementsAndBatch(pages, { x: 0, y: 0, w: 1, h: 0.6 });
  assert.equal(out.labelW, 100);
  assert.equal(out.labelH, 90);
  assert.equal(out.textSpecs.length, 3);
  assert.equal(out.textSpecs[1].text, "汉昌街道D1栋");
  assert.equal(out.textSpecs[2].text, "{字段1}");
  assert.equal(out.textSpecs[2].align, "right");
  assert.equal(out.batchRows[0]["字段1"], "FCB-2in1-brown");
  assert.equal(out.batchRows[1]["字段1"], "MC-200ML-YE");
  assert.equal(out.batchRows[1]._pdfImg, "data:image/png;base64,BBB");

  const els = out.textSpecs.map((s, idx) => Object.assign({ id: "el" + (idx + 1), type: "text" }, s));
  assert.deepEqual(core.matchElementsByText(els, "汉昌", out.batchRows[0], out.batchRows), ["el2"]);
  assert.deepEqual(core.matchElementsByText(els, "MC-200ML", out.batchRows[0], out.batchRows), ["el3"]);
});

test("parseDLabelXML converts DLabel XML fields, entities, z-order, fallback, and rejects non-XML", () => {
  const sampleXml = `<?xml version="1.0" encoding="utf-8"?>
<DLabel version="3.2.8" source="pc">
  <paper w="50" h="30" colcount="2" colspacing="2" rowspacing="1.5" horoffset="1" veroffset="0.5" />
  <drawobj itemtype="5" l="25.6" t="23.7" w="22.2" h="4.5" fontsize="9" alignment="4" zvalue="3" blackground="true" lock="true">
    <textlist><text value="Made in China" datasource="0" sourcetext="1" /></textlist>
  </drawobj>
  <drawobj itemtype="7" barcodetype="CODE_128" l="2.8" t="1.4" w="45.9" h="16.5" fontsize="9" textposition="0" zvalue="1">
    <textlist><text value="X005CPJR5N" datasource="0" sourcetext="1" /></textlist>
  </drawobj>
  <drawobj itemtype="5" l="2.3" t="18.4" w="46.4" h="5.0" fontsize="10" alignment="3" zvalue="2" rotate="90">
    <textlist><text value="New - Aobrodzo 27&quot; Tall &amp; Clean" datasource="0" sourcetext="0" /></textlist>
  </drawobj>
  <drawobj itemtype="5" l="2" t="25" w="20" h="4" fontsize="8" zvalue="4">
    <textlist><text value="placeholder" datasource="1" dbfieldname="SKU" /></textlist>
  </drawobj>
  <drawobj itemtype="8" l="30" t="2" w="15" h="15" errorcorrection="H" zvalue="5">
    <textlist><text value="https://example.com" datasource="0" /></textlist>
  </drawobj>
  <drawobj itemtype="0" l="1" t="1" w="48" h="28" linewidth="0.4" blackground="false" zvalue="6" />
</DLabel>`;

  const res = core.parseDLabelXML(sampleXml);
  assert.equal(res.error, null);
  assert.equal(res.version, "3.2.8");
  assert.equal(res.doc.label.w, 50);
  assert.equal(res.doc.label.h, 30);
  assert.equal(res.doc.label.cols, 2);
  assert.equal(res.doc.label.colGap, 2);
  assert.equal(res.doc.label.rowGap, 1.5);
  assert.equal(res.doc.label.offsetX, 1);
  assert.equal(res.doc.label.offsetY, 0.5);
  assert.equal(res.doc.elements.length, 6);

  // Sorted by zvalue: 1 barcode, 2 text, 3 text, 4 bound text, 5 qrcode, 6 rect
  const [bc, title, origin, bound, qr, box] = res.doc.elements;
  assert.equal(bc.type, "barcode");
  assert.equal(bc.text, "X005CPJR5N");
  assert.equal(bc.barcodeType, "code128");
  assert.equal(bc.showText, true);

  assert.equal(title.type, "text");
  assert.equal(title.text, 'New - Aobrodzo 27" Tall & Clean');
  assert.equal(title.autoFit, true);
  assert.equal(title.align, "center");
  assert.equal(title.rotate, 90);

  assert.equal(origin.type, "text");
  assert.equal(origin.text, "Made in China");
  assert.equal(origin.align, "right");
  assert.equal(origin.invert, true);
  assert.equal(origin.locked, true);

  assert.equal(bound.text, "{SKU}");
  assert.equal(qr.type, "qrcode");
  assert.equal(qr.qrEcc, "H");
  assert.equal(box.type, "shape");
  assert.equal(box.shape, "rect");

  const fallbackRes = core.parseDLabelXML('<DLabel version="3.2" previewimage="iVBORw0KGgo="><paper w="50" h="30" /></DLabel>');
  assert.equal(fallbackRes.error, null);
  assert.equal(fallbackRes.usedPreviewFallback, true);
  assert.equal(fallbackRes.doc.elements.length, 1);
  assert.equal(fallbackRes.doc.elements[0].type, "image");
  assert.ok(fallbackRes.doc.elements[0].src.startsWith("data:image/png;base64,"));

  const binaryErr = core.parseDLabelXML("PK\x03\x04encrypted-zip-payload");
  assert.equal(binaryErr.doc, null);
  assert.ok(binaryErr.error);

  const noPaperErr = core.parseDLabelXML("<DLabel version=\"3.2\"></DLabel>");
  assert.equal(noPaperErr.doc, null);
  assert.ok(noPaperErr.error);
});

test("binarizeMonoRGBA and targetBitmapPx eliminate gray aliasing and align to thermal printer DPI", () => {
  // Pixels: [transparent, faint fringe a=50 black, strong edge a=180 black, opaque white, gray=180, gray=80]
  const rgba = new Uint8ClampedArray([
    0, 0, 0, 0,
    0, 0, 0, 50,
    0, 0, 0, 180,
    255, 255, 255, 255,
    180, 180, 180, 255,
    80, 80, 80, 255
  ]);
  const copyTrans = new Uint8ClampedArray(rgba);
  core.binarizeMonoRGBA(copyTrans, 6, 1, { threshold: 150, transparentBg: true });
  assert.deepEqual(Array.from(copyTrans), [
    0, 0, 0, 0,       // alpha=0 preserved
    0, 0, 0, 0,       // effLum=205 > 150 -> transparent
    0, 0, 0, 255,     // effLum=75 <= 150 -> solid black
    255, 255, 255, 255, // enclosed pure opaque white preserved
    0, 0, 0, 0,       // light gray fringe -> transparent
    0, 0, 0, 255      // dark gray -> solid black
  ]);

  const copyOpaque = new Uint8ClampedArray(rgba);
  core.binarizeMonoRGBA(copyOpaque, 6, 1, { threshold: 150, transparentBg: false });
  assert.deepEqual(Array.from(copyOpaque), [
    0, 0, 0, 0,
    255, 255, 255, 255,
    0, 0, 0, 255,
    255, 255, 255, 255,
    255, 255, 255, 255,
    0, 0, 0, 255
  ]);

  const box203 = core.targetBitmapPx(100, 100, 203, 4800);
  assert.equal(box203.w, 799);
  assert.equal(box203.h, 799);
  assert.equal(box203.dpi, 203);

  const capped = core.targetBitmapPx(500, 500, 300, 2400);
  assert.equal(capped.w, 2400);

  const norm = core.validateAndNormalizeTemplate({
    label: { w: 100, h: 80, cols: 1, colGap: 2, rowGap: 2, offsetX: 0, offsetY: 0, copies: 1, color: false, printerDpi: 300 },
    elements: [{ id: "el1", type: "image", x: 0, y: 0, w: 100, h: 80, src: "data:image/png;base64,AAA", crisp: true, imageFit: "cover", threshold: 185, visible: false }]
  });
  assert.equal(norm.error, null);
  assert.equal(norm.doc.label.printerDpi, 300);
  assert.equal(norm.doc.elements[0].crisp, true);
  assert.equal(norm.doc.elements[0].imageFit, "cover");
  assert.equal(norm.doc.elements[0].threshold, 185);
  assert.equal(norm.doc.elements[0].visible, false);
});

test("Industrial barcodes: UPC-A, EAN-8, ITF-14, PDF417, and Data Matrix encode cleanly and validate inputs", () => {
  const upca = core.barcodeRenderInfo("01234567890", "upca");
  assert.ok(upca.svg && upca.svg.includes('shape-rendering="crispEdges"'));
  assert.equal(upca.displayText, "012345678905");
  assert.equal(core.barcodeRenderInfo("012345678909", "upca").svg, null);

  const ean8 = core.barcodeRenderInfo("1234567", "ean8");
  assert.ok(ean8.svg);
  assert.equal(ean8.displayText, "12345670");
  assert.equal(core.barcodeRenderInfo("12345679", "ean8").svg, null);

  const itf = core.barcodeRenderInfo("10012345678902", "itf");
  assert.ok(itf.svg && itf.modulesX > 100);
  const itfOdd = core.barcodeRenderInfo("123", "itf");
  assert.equal(itfOdd.svg, null);
  assert.ok(itfOdd.error.includes("偶数位"));

  const p417 = core.barcodeRenderInfo("FBA19X5WRZX0-中文", "pdf417");
  assert.ok(p417.svg && p417.is2D === true && p417.modulesX > 50 && p417.modulesY > 10);

  const dm = core.barcodeRenderInfo("中文SKU-001", "datamatrix");
  assert.ok(dm.svg && dm.is2D === true && dm.square === true && dm.modulesX === dm.modulesY);
});

test("inspectBarcodeDotWidth blocks physically unprintable narrow barcodes and skips hidden elements", () => {
  const narrowEl = { type: "barcode", barcodeType: "code128", text: "X005CPJR5N123456", w: 12, h: 10, rotate: 0, visible: true };
  const check203 = core.validatePrintElements([narrowEl], [{ rowNum: 1, row: null }], null, { printerDpi: 203 });
  assert.equal(check203.ok, false);
  assert.ok(check203.errors[0].error.includes("203 DPI"));

  const wideEl = Object.assign({}, narrowEl, { w: 48 });
  assert.equal(core.validatePrintElements([wideEl], [{ rowNum: 1, row: null }], null, { printerDpi: 203 }).ok, true);

  // Hidden element with invalid content or too-narrow width must not block printing
  const hiddenBad = { type: "barcode", barcodeType: "code128", text: "中文非法", w: 10, h: 10, visible: false };
  assert.equal(core.validatePrintElements([hiddenBad], [{ rowNum: 1, row: null }], null, { printerDpi: 203 }).ok, true);
});

test("ZPL II GFA RLE encoder/decoder round-trips multi-row bitmaps byte-for-byte", () => {
  const w = 64, h = 6;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      const dark = (y === 0) || (y === 2 && x < 24) || (y === 3 && x < 24) || (y === 5 && x % 2 === 0);
      rgba[o] = rgba[o + 1] = rgba[o + 2] = dark ? 0 : 255;
      rgba[o + 3] = 255;
    }
  }
  const zpl = core.buildZplFromRGBA(rgba, w, h, { copies: 3 });
  assert.ok(zpl.includes("^XA") && zpl.includes("^PW64") && zpl.includes("^LL6") && zpl.includes("^PQ3,0,1,Y") && zpl.includes("^XZ"));
  const m = zpl.match(/\^GFA,(\d+),(\d+),(\d+),([^\^]+)\^FS/);
  assert.ok(m, zpl);
  const decoded = core.decodeZplHexRLE(m[4], parseInt(m[3], 10), h);
  assert.equal(decoded.length, (w / 8) * h);
  // Row 0 all 0xFF
  for (let b = 0; b < 8; b++) assert.equal(decoded[b], 0xFF);
  // Row 1 all 0x00
  for (let b = 0; b < 8; b++) assert.equal(decoded[8 + b], 0x00);
  // Row 2 & Row 3 first 3 bytes 0xFF, rest 0x00
  for (const r of [2, 3]) {
    for (let b = 0; b < 3; b++) assert.equal(decoded[r * 8 + b], 0xFF);
    for (let b = 3; b < 8; b++) assert.equal(decoded[r * 8 + b], 0x00);
  }
  // Row 5 checkerboard 0xAA
  for (let b = 0; b < 8; b++) assert.equal(decoded[5 * 8 + b], 0xAA);
});



