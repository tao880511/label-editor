(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./vendor/qrcode.js"), require("./vendor/bwip-js-min.js"));
  } else {
    root.LabelCore = factory(root.qrcode, root.bwipjs);
  }
})(typeof self !== "undefined" ? self : this, function (qrcodeLib, bwipjsLib) {
  "use strict";

  /* ================= Code 128 ================= */
  var C128 = ("212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 " +
    "221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 " +
    "221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 " +
    "212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 " +
    "231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 " +
    "231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 " +
    "314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 " +
    "112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 " +
    "111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 " +
    "214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 " +
    "114131 311141 411131 211412 211214 211232 2331112").split(" ");

  function isDigit(ch) { return ch >= "0" && ch <= "9"; }
  function digitRun(text, i) {
    var n = 0;
    while (i + n < text.length && isDigit(text[i + n])) n++;
    return n;
  }

  function encodeCode128(text) {
    if (!text) return null;
    for (var k = 0; k < text.length; k++) {
      var c = text.charCodeAt(k);
      if (c < 32 || c > 126) return null;
    }
    var values = [], i = 0, subset, run0 = digitRun(text, 0);
    if (run0 >= 4 || (run0 === text.length && run0 >= 2 && run0 % 2 === 0)) {
      values.push(105); subset = "C";
    } else {
      values.push(104); subset = "B";
    }
    while (i < text.length) {
      if (subset === "B") {
        var run = digitRun(text, i);
        if (run >= 4) {
          if (run % 2 === 1) { values.push(text.charCodeAt(i) - 32); i++; }
          values.push(99); subset = "C";
        } else {
          values.push(text.charCodeAt(i) - 32); i++;
        }
      } else {
        if (i + 1 < text.length && isDigit(text[i]) && isDigit(text[i + 1])) {
          values.push(parseInt(text.substr(i, 2), 10)); i += 2;
        } else {
          values.push(100); subset = "B";
        }
      }
    }
    var sum = values[0];
    for (var j = 1; j < values.length; j++) sum += j * values[j];
    values.push(sum % 103);
    values.push(106);
    return values;
  }

  function code128Bits(text) {
    var values = encodeCode128(text);
    if (!values) return null;
    var bits = "";
    for (var i = 0; i < values.length; i++) {
      var pat = C128[values[i]];
      for (var s = 0; s < pat.length; s++) {
        bits += (s % 2 === 0 ? "1" : "0").repeat(pat.charCodeAt(s) - 48);
      }
    }
    return bits;
  }

  /* ================= Code 39 ================= */
  var C39 = {
    "0": "000110100", "1": "100100001", "2": "001100001", "3": "101100000", "4": "000110001",
    "5": "100110000", "6": "001110000", "7": "000100101", "8": "100100100", "9": "001100100",
    "A": "100001001", "B": "001001001", "C": "101001000", "D": "000011001", "E": "100011000",
    "F": "001011000", "G": "000001101", "H": "100001100", "I": "001001100", "J": "000011100",
    "K": "100000011", "L": "001000011", "M": "101000010", "N": "000010011", "O": "100010010",
    "P": "001010010", "Q": "000000111", "R": "100000110", "S": "001000110", "T": "000010110",
    "U": "110000001", "V": "011000001", "W": "111000000", "X": "010010001", "Y": "110010000",
    "Z": "011010000", "-": "010000101", ".": "110000100", " ": "011000100", "*": "010010100",
    "$": "010101000", "/": "010100010", "+": "010001010", "%": "000101010"
  };

  function encodeCode39Bits(text) {
    if (!text) return null;
    var up = String(text).toUpperCase();
    for (var i = 0; i < up.length; i++) {
      if (!C39[up[i]] || up[i] === "*") return null;
    }
    var full = "*" + up + "*";
    var bits = "";
    for (var c = 0; c < full.length; c++) {
      if (c > 0) bits += "0";
      var pat = C39[full[c]];
      for (var k = 0; k < pat.length; k++) {
        var w = pat[k] === "1" ? 3 : 1;
        bits += (k % 2 === 0 ? "1" : "0").repeat(w);
      }
    }
    return bits;
  }

  /* ================= EAN-13 / UPC-A / EAN-8 ================= */
  var EAN_L = [
    "0001101", "0011001", "0010011", "0111101", "0100011",
    "0110001", "0101111", "0111011", "0110111", "0001011"
  ];
  var EAN_R = EAN_L.map(function (p) {
    return p.replace(/[01]/g, function (b) { return b === "1" ? "0" : "1"; });
  });
  var EAN_G = EAN_R.map(function (p) {
    return p.split("").reverse().join("");
  });
  var EAN_PARITY = [
    "LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG",
    "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"
  ];

  function ean13CheckDigit(digits12) {
    var sum = 0;
    for (var i = 0; i < 12; i++) {
      sum += (i % 2 === 0 ? 1 : 3) * parseInt(digits12[i], 10);
    }
    return (10 - (sum % 10)) % 10;
  }

  function upcaCheckDigit(digits11) {
    var sum = 0;
    for (var i = 0; i < 11; i++) {
      sum += (i % 2 === 0 ? 3 : 1) * parseInt(digits11[i], 10);
    }
    return (10 - (sum % 10)) % 10;
  }

  function ean8CheckDigit(digits7) {
    var sum = 0;
    for (var i = 0; i < 7; i++) {
      sum += (i % 2 === 0 ? 3 : 1) * parseInt(digits7[i], 10);
    }
    return (10 - (sum % 10)) % 10;
  }

  function encodeEAN13Bits(text) {
    if (!text) return null;
    var s = String(text).trim();
    if (!/^\d{12,13}$/.test(s)) return null;
    var check = ean13CheckDigit(s.slice(0, 12));
    if (s.length === 13) {
      if (parseInt(s[12], 10) !== check) return null;
    } else {
      s = s + String(check);
    }
    var parity = EAN_PARITY[parseInt(s[0], 10)];
    var bits = "101";
    for (var i = 1; i <= 6; i++) {
      var d = parseInt(s[i], 10);
      bits += parity[i - 1] === "L" ? EAN_L[d] : EAN_G[d];
    }
    bits += "01010";
    for (var j = 7; j <= 12; j++) {
      bits += EAN_R[parseInt(s[j], 10)];
    }
    bits += "101";
    return { bits: bits, code: s };
  }

  function bitsToBarcodeSVG(bits, quietModules) {
    var q = quietModules != null ? quietModules : 10;
    var rects = "", x = 0;
    while (x < bits.length) {
      if (bits[x] === "1") {
        var x2 = x;
        while (x2 < bits.length && bits[x2] === "1") x2++;
        rects += '<rect x="' + x + '" y="0" width="' + (x2 - x) + '" height="10"/>';
        x = x2;
      } else {
        x++;
      }
    }
    return '<svg viewBox="' + (-q) + ' 0 ' + (bits.length + q * 2) + ' 10" preserveAspectRatio="none" shape-rendering="crispEdges">' +
      '<g fill="#000">' + rects + "</g></svg>";
  }

  function renderBwipSVG(bcid, text, opts) {
    if (!bwipjsLib || typeof bwipjsLib.toSVG !== "function") {
      return { svg: null, modulesX: 0, modulesY: 0, error: "工业条码引擎 (bwip-js) 未加载" };
    }
    try {
      var svg = bwipjsLib.toSVG(Object.assign({
        bcid: bcid,
        text: text,
        scale: 1,
        includetext: false
      }, opts || {}));
      var m = svg.match(/viewBox="[^"]*?\b(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)"/);
      var modX = m ? parseFloat(m[1]) : 0;
      var modY = m ? parseFloat(m[2]) : 0;
      var aspect = (opts && opts.preserveAspectRatio) || "none";
      svg = svg.replace("<svg ", '<svg preserveAspectRatio="' + aspect + '" shape-rendering="crispEdges" ');
      return { svg: svg, modulesX: modX, modulesY: modY, error: null };
    } catch (err) {
      return { svg: null, modulesX: 0, modulesY: 0, error: (err && err.message) ? String(err.message) : "条码编码失败" };
    }
  }

  function barcodeRenderInfo(text, barcodeType) {
    var type = barcodeType || "code128";
    var raw = String(text == null ? "" : text).trim();
    if (!raw) return { svg: null, displayText: "", modulesX: 0, modulesY: 0, is2D: false, error: "条码内容为空" };
    if (type === "code39") {
      var b39 = encodeCode39Bits(raw);
      if (!b39) return { svg: null, displayText: raw, modulesX: 0, modulesY: 0, is2D: false, error: "Code39 仅支持 0-9 A-Z - . 空格 $ / + %" };
      return { svg: bitsToBarcodeSVG(b39, 10), displayText: raw.toUpperCase(), modulesX: b39.length + 20, modulesY: 1, is2D: false, error: null };
    }
    if (type === "ean13") {
      var ean = encodeEAN13Bits(raw);
      if (!ean) return { svg: null, displayText: raw, modulesX: 0, modulesY: 0, is2D: false, error: "EAN-13 需 12 位数字或校验正确的 13 位数字" };
      return { svg: bitsToBarcodeSVG(ean.bits, 10), displayText: ean.code, modulesX: ean.bits.length + 20, modulesY: 1, is2D: false, error: null };
    }
    if (type === "upca") {
      if (!/^\d{11,12}$/.test(raw)) return { svg: null, displayText: raw, modulesX: 0, modulesY: 0, is2D: false, error: "UPC-A 需 11 位数字或校验正确的 12 位数字" };
      var uCheck = upcaCheckDigit(raw.slice(0, 11));
      if (raw.length === 12 && parseInt(raw[11], 10) !== uCheck) {
        return { svg: null, displayText: raw, modulesX: 0, modulesY: 0, is2D: false, error: "UPC-A 第 12 位校验数字不正确（应为 " + uCheck + "）" };
      }
      var fullUpc = raw.slice(0, 11) + String(uCheck);
      var upRes = renderBwipSVG("upca", fullUpc, { paddingwidth: 10, paddingheight: 0, preserveAspectRatio: "none" });
      return { svg: upRes.svg, displayText: fullUpc, modulesX: upRes.modulesX || 115, modulesY: 1, is2D: false, error: upRes.error };
    }
    if (type === "ean8") {
      if (!/^\d{7,8}$/.test(raw)) return { svg: null, displayText: raw, modulesX: 0, modulesY: 0, is2D: false, error: "EAN-8 需 7 位数字或校验正确的 8 位数字" };
      var e8Check = ean8CheckDigit(raw.slice(0, 7));
      if (raw.length === 8 && parseInt(raw[7], 10) !== e8Check) {
        return { svg: null, displayText: raw, modulesX: 0, modulesY: 0, is2D: false, error: "EAN-8 第 8 位校验数字不正确（应为 " + e8Check + "）" };
      }
      var fullEan8 = raw.slice(0, 7) + String(e8Check);
      var e8Res = renderBwipSVG("ean8", fullEan8, { paddingwidth: 10, paddingheight: 0, preserveAspectRatio: "none" });
      return { svg: e8Res.svg, displayText: fullEan8, modulesX: e8Res.modulesX || 87, modulesY: 1, is2D: false, error: e8Res.error };
    }
    if (type === "itf") {
      if (!/^\d+$/.test(raw) || raw.length < 2 || raw.length % 2 !== 0) {
        return { svg: null, displayText: raw, modulesX: 0, modulesY: 0, is2D: false, error: "ITF / ITF-14 需偶数位纯数字（至少 2 位，不自动补零）" };
      }
      var itfRes = renderBwipSVG("interleaved2of5", raw, { paddingwidth: 10, paddingheight: 0, preserveAspectRatio: "none" });
      return { svg: itfRes.svg, displayText: raw, modulesX: itfRes.modulesX, modulesY: 1, is2D: false, error: itfRes.error };
    }
    if (type === "pdf417") {
      var pRes = renderBwipSVG("pdf417", raw, { paddingwidth: 2, paddingheight: 2, preserveAspectRatio: "none" });
      if (!pRes.svg) return { svg: null, displayText: raw, modulesX: 0, modulesY: 0, is2D: true, square: false, error: "PDF417 编码失败：" + pRes.error };
      return { svg: pRes.svg, displayText: raw, modulesX: pRes.modulesX, modulesY: pRes.modulesY, is2D: true, square: false, error: null };
    }
    if (type === "datamatrix") {
      var dRes = renderBwipSVG("datamatrix", raw, { paddingwidth: 2, paddingheight: 2, preserveAspectRatio: "xMidYMid meet" });
      if (!dRes.svg) return { svg: null, displayText: raw, modulesX: 0, modulesY: 0, is2D: true, square: true, error: "Data Matrix 编码失败：" + dRes.error };
      return { svg: dRes.svg, displayText: raw, modulesX: dRes.modulesX, modulesY: dRes.modulesY, is2D: true, square: true, error: null };
    }
    var b128 = code128Bits(raw);
    if (!b128) return { svg: null, displayText: raw, modulesX: 0, modulesY: 0, is2D: false, error: "条码仅支持英文/数字/ASCII 符号" };
    return { svg: bitsToBarcodeSVG(b128, 10), displayText: raw, modulesX: b128.length + 20, modulesY: 1, is2D: false, error: null };
  }

  function barcodeSVG(text, barcodeType) {
    return barcodeRenderInfo(text, barcodeType).svg;
  }

  function qrRenderInfo(text, ecc) {
    var raw = String(text == null ? "" : text);
    if (!raw.trim()) return { svg: null, modulesX: 0, modulesY: 0, is2D: true, square: true, error: "二维码内容为空" };
    try {
      var level = (ecc === "L" || ecc === "M" || ecc === "Q" || ecc === "H") ? ecc : "M";
      var qr = qrcodeLib(0, level);
      qr.addData(raw, "Byte");
      qr.make();
      var n = qr.getModuleCount(), rects = "";
      for (var r = 0; r < n; r++) {
        for (var c = 0; c < n; c++) {
          if (qr.isDark(r, c)) rects += '<rect x="' + c + '" y="' + r + '" width="1" height="1"/>';
        }
      }
      return {
        svg: '<svg viewBox="-4 -4 ' + (n + 8) + " " + (n + 8) + '" preserveAspectRatio="xMidYMid meet" shape-rendering="crispEdges">' +
          '<g fill="#000">' + rects + "</g></svg>",
        modulesX: n + 8,
        modulesY: n + 8,
        is2D: true,
        square: true,
        error: null
      };
    } catch (e) {
      return { svg: null, modulesX: 0, modulesY: 0, is2D: true, square: true, error: "二维码内容太长（超出当前容错级别容量）" };
    }
  }

  function qrSVG(text, ecc) {
    var info = qrRenderInfo(text, ecc);
    if (info.svg) return info.svg;
    return '<div style="color:#c00;font-size:11px;padding:2px">' + esc(info.error) + "</div>";
  }

  /* ================= 基础工具 ================= */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function r2(v) { return Math.round(v * 100) / 100; }

  var FONT_FAMILIES = {
    narrow: "'Arial Narrow','Liberation Sans Narrow','Noto Sans Condensed','Bahnschrift Condensed','Arial','Microsoft YaHei',sans-serif",
    sans: "'Microsoft YaHei','PingFang SC','Segoe UI',sans-serif",
    serif: "'SimSun','Songti SC','Noto Serif CJK SC',serif",
    mono: "Consolas,'Courier New',monospace"
  };

  function fontFamilyOf(el) { return FONT_FAMILIES[el.fontFamily] || FONT_FAMILIES.sans; }

  function bindText(text, row) {
    if (row) {
      var lowerMap = null;
      return String(text || "").replace(/\{([^{}]+)\}/g, function (m, k) {
        var key = k.trim();
        if (Object.prototype.hasOwnProperty.call(row, key) && row[key] != null) {
          return String(row[key]);
        }
        if (!lowerMap) {
          lowerMap = {};
          Object.keys(row).forEach(function (rk) {
            lowerMap[rk.trim().toLowerCase()] = row[rk];
          });
        }
        var lk = key.toLowerCase();
        if (Object.prototype.hasOwnProperty.call(lowerMap, lk) && lowerMap[lk] != null) {
          return String(lowerMap[lk]);
        }
        return m;
      });
    }
    return String(text || "")
      .replace(/\{FNSKU\}/gi, "X000EXAMPLE")
      .replace(/\{产品名\}/g, 'New - Example Corner Plant Stand 27" Tall, Black Metal')
      .replace(/\{([^{}]+)\}/g, "$1");
  }

  function extractPlaceholders(elements) {
    var seen = {}, list = [];
    (elements || []).forEach(function (el) {
      if (!el || el.visible === false || el.type === "image" || el.type === "shape") return;
      var str = String(el.text || "");
      var re = /\{([^{}]+)\}/g, m;
      while ((m = re.exec(str)) !== null) {
        var name = m[1].trim();
        if (name && !seen[name]) { seen[name] = true; list.push(name); }
      }
    });
    return list;
  }

  function findUnboundPlaceholders(elements, cols) {
    var colSet = {};
    (cols || []).forEach(function (c) { colSet[String(c).trim().toLowerCase()] = true; });
    return extractPlaceholders(elements).filter(function (p) {
      return !colSet[p.toLowerCase()];
    });
  }

  var MAX_ROW_QTY = 999;
  var MAX_BATCH_LABELS = 5000;
  var CONFIRM_BATCH_LABELS = 300;

  function inspectQty(row) {
    if (!row) return { qty: 1, raw: undefined, invalid: false, capped: false };
    var keys = ["数量", "打印数量", "份数", "qty", "Qty", "QTY"];
    var raw;
    for (var i = 0; i < keys.length; i++) {
      if (Object.prototype.hasOwnProperty.call(row, keys[i])) {
        raw = row[keys[i]];
        break;
      }
    }
    if (raw === undefined || raw === null || String(raw).trim() === "") {
      return { qty: 1, raw: raw, invalid: false, capped: false };
    }
    var trimmed = String(raw).trim();
    if (!/^-?\d+(\.\d+)?$/.test(trimmed)) {
      return { qty: 1, raw: trimmed, invalid: true, capped: false };
    }
    var q = Math.floor(Number(trimmed));
    if (!isFinite(q) || q < 0) {
      return { qty: 0, raw: trimmed, invalid: true, capped: false };
    }
    if (q > MAX_ROW_QTY) {
      return { qty: MAX_ROW_QTY, raw: trimmed, invalid: false, capped: true };
    }
    return { qty: q, raw: trimmed, invalid: false, capped: false };
  }

  function qtyOf(row) {
    return inspectQty(row).qty;
  }

  function inspectBarcodeDotWidth(el, info, printerDpi) {
    if (!el || !info || !info.svg || !(el.w > 0 && el.h > 0)) return { ok: true };
    var dpi = printerDpi === 300 ? 300 : 203;
    var dotMm = 25.4 / dpi;
    var rot = ((el.rotate || 0) % 360 + 360) % 360;
    var effW = (rot === 90 || rot === 270) ? el.h : el.w;
    var effH = (rot === 90 || rot === 270) ? el.w : el.h;
    if (el.type === "qrcode" || (info.is2D && info.square)) {
      var modCount = info.modulesX || 29;
      var modMm = Math.min(effW, effH) / modCount;
      var dots2D = modMm / dotMm;
      if (modMm < dotMm * 0.95) {
        return {
          ok: false, moduleMm: modMm, dots: dots2D, minMm: dotMm,
          error: "二维码单元仅 " + modMm.toFixed(3) + "mm（不足 " + dpi + " DPI 最小 1 点 " + dotMm.toFixed(3) + "mm），打印会粘连无法识别"
        };
      }
      return { ok: true, moduleMm: modMm, dots: dots2D, minMm: dotMm };
    }
    if (info.is2D) {
      var modX = effW / Math.max(1, info.modulesX || 1);
      var modY = effH / Math.max(1, info.modulesY || 1);
      var minDim = Math.min(modX, modY);
      var dotsR = minDim / dotMm;
      if (minDim < dotMm * 0.95) {
        return {
          ok: false, moduleMm: minDim, dots: dotsR, minMm: dotMm,
          error: "二维条码单元仅 " + minDim.toFixed(3) + "mm（不足 " + dpi + " DPI 最小 1 点），请拉大尺寸或缩短内容"
        };
      }
      return { ok: true, moduleMm: minDim, dots: dotsR, minMm: dotMm };
    }
    var mods = info.modulesX || 0;
    if (!mods) return { ok: true };
    var barMm = effW / mods;
    var barDots = barMm / dotMm;
    if (barMm < dotMm * 0.95) {
      return {
        ok: false, moduleMm: barMm, dots: barDots, minMm: dotMm,
        error: "条码单条仅 " + barMm.toFixed(3) + "mm（不足 " + dpi + " DPI 最小 1 点 " + dotMm.toFixed(3) + "mm），热敏打印会粘连无法扫码"
      };
    }
    return { ok: true, moduleMm: barMm, dots: barDots, minMm: dotMm };
  }

  function validatePrintElements(elements, rowEntries, dataCols, opts) {
    var printerDpi = (opts && opts.printerDpi === 300) ? 300 : 203;
    var errors = [];
    if (Array.isArray(dataCols) && dataCols.length > 0) {
      var unbound = findUnboundPlaceholders(elements, dataCols);
      unbound.forEach(function (name) {
        errors.push({
          kind: "placeholder",
          rowNum: null,
          text: "{" + name + "}",
          error: "未匹配到数据列，请核对列名或修改对应元素内容"
        });
      });
    }

    var checkEls = (elements || []).filter(function (el) {
      return el && el.visible !== false && (el.type === "barcode" || el.type === "qrcode");
    });
    if (!checkEls.length) return { ok: errors.length === 0, errors: errors };

    (rowEntries || [{ rowNum: null, row: null }]).forEach(function (entry) {
      checkEls.forEach(function (el) {
        var val = bindText(el.text, entry.row);
        if (el.type === "barcode") {
          var info = barcodeRenderInfo(val, el.barcodeType);
          if (!info.svg) {
            errors.push({
              kind: "barcode",
              rowNum: entry.rowNum,
              text: val,
              barcodeType: el.barcodeType || "code128",
              error: info.error
            });
          } else {
            var dw = inspectBarcodeDotWidth(el, info, printerDpi);
            if (!dw.ok) {
              errors.push({
                kind: "barcode",
                rowNum: entry.rowNum,
                text: val,
                barcodeType: el.barcodeType || "code128",
                error: dw.error
              });
            }
          }
        } else if (el.type === "qrcode") {
          var qInfo = qrRenderInfo(val, el.qrEcc);
          if (!qInfo.svg) {
            errors.push({
              kind: "qrcode",
              rowNum: entry.rowNum,
              text: val,
              error: qInfo.error
            });
          } else {
            var qdw = inspectBarcodeDotWidth(el, qInfo, printerDpi);
            if (!qdw.ok) {
              errors.push({
                kind: "qrcode",
                rowNum: entry.rowNum,
                text: val,
                error: qdw.error
              });
            }
          }
        }
      });
    });
    return { ok: errors.length === 0, errors: errors };
  }

  function validateBarcodesForRows(elements, rowEntries) {
    return validatePrintElements(elements, rowEntries, null);
  }

  var VALID_EL_TYPES = { text: 1, barcode: 1, qrcode: 1, image: 1, shape: 1, table: 1 };
  var VALID_ALIGN = { left: 1, center: 1, right: 1 };
  var VALID_VALIGN = { top: 1, middle: 1, bottom: 1 };
  var VALID_FONTS = { narrow: 1, sans: 1, serif: 1, mono: 1 };
  var VALID_BARCODE = { code128: 1, code39: 1, ean13: 1, upca: 1, ean8: 1, itf: 1, pdf417: 1, datamatrix: 1 };
  var VALID_ECC = { L: 1, M: 1, Q: 1, H: 1 };
  var VALID_SHAPES = { rect: 1, round: 1, ellipse: 1, line: 1, vline: 1 };

  function isPlainObj(v) {
    return !!v && typeof v === "object" && !Array.isArray(v);
  }

  function finiteOr(v, fallback) {
    if (v === undefined || v === null || v === "") return fallback;
    var n = Number(v);
    return typeof v !== "boolean" && isFinite(n) ? n : null;
  }

  function validateAndNormalizeTemplate(raw) {
    if (!isPlainObj(raw)) return { doc: null, error: "模板根结构必须是 JSON 对象" };
    if (!isPlainObj(raw.label)) return { doc: null, error: "模板缺少有效的 label 配置对象" };
    if (!Array.isArray(raw.elements)) return { doc: null, error: "模板缺少 elements 元素数组" };
    if (raw.elements.length > 200) return { doc: null, error: "模板元素过多（最多支持 200 个）" };

    var L = raw.label;
    var lw = finiteOr(L.w, null);
    var lh = finiteOr(L.h, null);
    if (lw === null || lh === null || lw <= 0 || lh <= 0) {
      return { doc: null, error: "标签宽度和高度必须是大于 0 的数字" };
    }
    var cols = finiteOr(L.cols, 1);
    if (cols === null || cols < 1) {
      return { doc: null, error: "标签排版列数（cols）必须 >= 1" };
    }
    var colGap = finiteOr(L.colGap, 2);
    var rowGap = finiteOr(L.rowGap, 2);
    var offsetX = finiteOr(L.offsetX, 0);
    var offsetY = finiteOr(L.offsetY, 0);
    var copies = finiteOr(L.copies, 1);
    if (colGap === null || rowGap === null || offsetX === null || offsetY === null || copies === null) {
      return { doc: null, error: "标签间距、偏移或份数包含无效数字" };
    }

    var normLabel = {
      w: r2(clamp(lw, 10, 200)),
      h: r2(clamp(lh, 10, 200)),
      cols: clamp(Math.round(cols), 1, 3),
      colGap: r2(clamp(colGap, 0, 20)),
      rowGap: r2(clamp(rowGap, 0, 20)),
      offsetX: r2(clamp(offsetX, -15, 15)),
      offsetY: r2(clamp(offsetY, -15, 15)),
      copies: clamp(Math.round(copies), 1, 999),
      color: !!L.color,
      printerDpi: Number(L.printerDpi) === 300 ? 300 : 203
    };

    var normElements = [];
    var usedIds = {};
    var nextId = 1;
    for (var i = 0; i < raw.elements.length; i++) {
      var e = raw.elements[i];
      if (!isPlainObj(e)) return { doc: null, error: "第 " + (i + 1) + " 个元素格式无效" };
      if (!VALID_EL_TYPES[e.type]) return { doc: null, error: "第 " + (i + 1) + " 个元素类型不受支持：" + String(e.type) };

      var x = finiteOr(e.x, 5);
      var y = finiteOr(e.y, 5);
      var w = finiteOr(e.w, 30);
      var h = finiteOr(e.h, 8);
      if (x === null || y === null || w === null || h === null || w <= 0 || h <= 0) {
        return { doc: null, error: "第 " + (i + 1) + " 个元素的坐标或宽高无效" };
      }

      var fontSize = finiteOr(e.fontSize, 12);
      var defStroke = e.type === "table" ? 0.3 : 0.4;
      var strokeWidth = finiteOr(e.strokeWidth, defStroke);
      if (fontSize === null || strokeWidth === null) {
        return { doc: null, error: "第 " + (i + 1) + " 个元素的字号或线宽无效" };
      }

      var src = e.src != null ? String(e.src) : "";
      if (e.type === "image" && src && !/^data:image\/[a-z0-9.+-]+;base64,/i.test(src) && !/^data:image\/svg\+xml/i.test(src)) {
        return { doc: null, error: "第 " + (i + 1) + " 个图片元素来源格式不受支持（仅支持 base64/svg data URL）" };
      }

      var rot = Number(e.rotate || 0);
      if ([0, 90, 180, 270].indexOf(rot) < 0) rot = 0;

      var id = typeof e.id === "string" && /^el\d+$/.test(e.id) && !usedIds[e.id] ? e.id : null;
      if (!id) {
        while (usedIds["el" + nextId]) nextId++;
        id = "el" + nextId++;
      }
      usedIds[id] = true;

      normElements.push({
        id: id,
        type: e.type,
        x: r2(clamp(x, -200, 400)),
        y: r2(clamp(y, -200, 400)),
        w: r2(clamp(w, 1, 400)),
        h: r2(clamp(h, 0.5, 400)),
        text: e.text != null ? String(e.text) : "",
        fontSize: r2(clamp(fontSize, 4, 72)),
        fontFamily: VALID_FONTS[e.fontFamily] ? e.fontFamily : "sans",
        autoFit: !!e.autoFit,
        bold: !!e.bold,
        invert: !!e.invert,
        color: (typeof e.color === "string" && /^#[0-9a-fA-F]{3,8}$/.test(e.color.trim())) ? e.color.trim() : "",
        align: VALID_ALIGN[e.align] ? e.align : "center",
        valign: VALID_VALIGN[e.valign] ? e.valign : "middle",
        showText: e.showText === undefined ? true : !!e.showText,
        barcodeType: VALID_BARCODE[e.barcodeType] ? e.barcodeType : "code128",
        qrEcc: VALID_ECC[e.qrEcc] ? e.qrEcc : "M",
        src: src,
        srcKey: (e.type === "image" && typeof e.srcKey === "string" && e.srcKey.trim()) ? e.srcKey.trim() : "",
        crisp: e.type === "image" ? !!e.crisp : false,
        imageFit: (e.type === "image" && (e.imageFit === "cover" || e.imageFit === "stretch")) ? e.imageFit : "contain",
        threshold: (e.threshold != null && isFinite(Number(e.threshold))) ? clamp(Math.round(Number(e.threshold)), 40, 235) : 150,
        shape: VALID_SHAPES[e.shape] ? e.shape : "rect",
        strokeWidth: r2(clamp(strokeWidth, 0.1, 5)),
        fill: e.fill === "solid" ? "solid" : "none",
        rotate: rot,
        locked: !!e.locked,
        visible: e.visible === false ? false : true
      });
    }

    return { doc: { label: normLabel, elements: normElements }, error: null };
  }

  function totalWidth(label) {
    return r2(label.w * label.cols + label.colGap * (label.cols - 1));
  }

  function fitText(el, text, measureWidthMm) {
    var base = el.fontSize || 12;
    var boxW = Math.max(1, (el.w || 10) - 0.8);
    var lines = String(text).split("\n");
    var measure = measureWidthMm || function (line, pt) {
      var factor = 0.55;
      var w = 0;
      for (var i = 0; i < line.length; i++) {
        w += line.charCodeAt(i) > 255 ? 1.0 : factor;
      }
      return w * pt * 25.4 / 72;
    };
    var minScaleX = 0.42;
    var widest = Math.max.apply(null, lines.map(function (l) { return measure(l, base, el); }).concat([0.1]));
    if (widest <= boxW) return { size: base, scaleX: 1, text: text };

    /* 优先保持字号高度，仅横向压缩（scaleX）适应宽度 */
    var size = base;
    var scaleX = boxW / widest;
    if (scaleX < minScaleX) {
      var minSize = Math.max(7, Math.round(base * 0.65 * 10) / 10);
      if (minSize > base) minSize = base;
      size = Math.max(minSize, Math.round(base * (scaleX / minScaleX) * 10) / 10);
      var actualWidest = Math.max.apply(null, lines.map(function (l) { return measure(l, size, el); }).concat([0.1]));
      scaleX = Math.min(1, boxW / actualWidest);
    }

    var out = text;
    if (scaleX < minScaleX && lines.length === 1) {
      var keep = Math.max(8, Math.floor(text.length * (minScaleX / scaleX) * 0.98));
      while (keep > 8) {
        var head = Math.ceil(keep * 0.55), tail = keep - head;
        out = text.slice(0, head) + "..." + text.slice(text.length - tail);
        scaleX = boxW / Math.max(0.1, measure(out, size, el));
        if (scaleX >= minScaleX) break;
        keep -= 2;
      }
      scaleX = Math.min(1, scaleX);
    }
    return { size: size, scaleX: Math.min(1, Math.floor(scaleX * 1000) / 1000), text: out };
  }

  /* ================= CSV / TSV 解析（支持引号、换行、BOM、GBK） ================= */
  function parseDelimitedRows(text, delimiter) {
    var src = String(text || "").replace(/^\uFEFF/, "");
    var rows = [], row = [], field = "", inQuotes = false;
    for (var i = 0; i < src.length; i++) {
      var ch = src[i];
      if (inQuotes) {
        if (ch === '"') {
          if (src[i + 1] === '"') { field += '"'; i++; }
          else inQuotes = false;
        } else {
          field += ch;
        }
      } else {
        if (ch === '"' && field === "") {
          inQuotes = true;
        } else if (ch === delimiter) {
          row.push(field.trim());
          field = "";
        } else if (ch === "\r" || ch === "\n") {
          if (ch === "\r" && src[i + 1] === "\n") i++;
          row.push(field.trim());
          field = "";
          if (row.some(function (c) { return c !== ""; })) rows.push(row);
          row = [];
        } else {
          field += ch;
        }
      }
    }
    if (field !== "" || row.length > 0) {
      row.push(field.trim());
      if (row.some(function (c) { return c !== ""; })) rows.push(row);
    }
    return rows;
  }

  function detectDelimiter(text) {
    var firstLine = String(text || "").replace(/^\uFEFF/, "").split(/\r?\n/)[0] || "";
    if (firstLine.indexOf("\t") >= 0) return "\t";
    if (firstLine.indexOf(",") >= 0) return ",";
    if (firstLine.indexOf(";") >= 0) return ";";
    return "\t";
  }

  function parsePastedData(text) {
    var trimmed = String(text || "").replace(/^\uFEFF/, "").trim();
    if (!trimmed) return { error: "先粘贴数据（第一行列名），或打开 Excel/CSV 文件" };
    var delim = detectDelimiter(trimmed);
    var matrix = parseDelimitedRows(trimmed, delim);
    if (matrix.length < 2) return { error: "没有数据行，第一行要是列名，第二行起是数据" };
    var rawCols = matrix[0];
    var cols = [], used = {};
    rawCols.forEach(function (c, idx) {
      var name = String(c || "").trim() || ("列" + (idx + 1));
      if (used[name]) {
        var n = 2;
        while (used[name + "_" + n]) n++;
        name = name + "_" + n;
      }
      used[name] = true;
      cols.push(name);
    });
    var rows = matrix.slice(1).map(function (parts) {
      var obj = {};
      cols.forEach(function (c, i) {
        obj[c] = parts[i] != null ? String(parts[i]).trim() : "";
      });
      return obj;
    });
    return { cols: cols, rows: rows, error: null };
  }

  function decodeTextBuffer(uint8) {
    if (!uint8 || !uint8.length) return "";
    /* UTF-8 BOM */
    if (uint8.length >= 3 && uint8[0] === 0xEF && uint8[1] === 0xBB && uint8[2] === 0xBF) {
      return new TextDecoder("utf-8").decode(uint8.subarray(3));
    }
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(uint8);
    } catch (_e) {
      try {
        return new TextDecoder("gb18030").decode(uint8);
      } catch (_e2) {
        return new TextDecoder("utf-8").decode(uint8);
      }
    }
  }

  /* ================= 裁剪与去白底辅助 ================= */
  function stripWhiteFromRGBA(data, width, height, opts) {
    if (!data || !width || !height) return data;
    var threshold = (opts && opts.threshold != null) ? opts.threshold : 240;
    var mode = (opts && opts.mode) || "edge";
    var total = width * height;
    if (mode === "all") {
      for (var i = 0; i < total; i++) {
        var o = i * 4;
        if (data[o + 3] > 0 && data[o] >= threshold && data[o + 1] >= threshold && data[o + 2] >= threshold) {
          data[o + 3] = 0;
        }
      }
      return data;
    }

    var visited = new Uint8Array(total);
    var queue = new Int32Array(total);
    var head = 0, tail = 0;
    function isWhiteOrTrans(idx) {
      var o = idx * 4;
      if (data[o + 3] <= 12) return true;
      return data[o] >= threshold && data[o + 1] >= threshold && data[o + 2] >= threshold;
    }
    function tryPush(idx) {
      if (visited[idx]) return;
      if (!isWhiteOrTrans(idx)) return;
      visited[idx] = 1;
      queue[tail++] = idx;
    }
    for (var x = 0; x < width; x++) {
      tryPush(x);
      tryPush((height - 1) * width + x);
    }
    for (var y = 1; y < height - 1; y++) {
      tryPush(y * width);
      tryPush(y * width + width - 1);
    }
    while (head < tail) {
      var cur = queue[head++];
      var o2 = cur * 4;
      if (data[o2 + 3] > 0 && data[o2] >= threshold && data[o2 + 1] >= threshold && data[o2 + 2] >= threshold) {
        data[o2 + 3] = 0;
      }
      var cx = cur % width;
      var cy = (cur - cx) / width;
      if (cx > 0) tryPush(cur - 1);
      if (cx + 1 < width) tryPush(cur + 1);
      if (cy > 0) tryPush(cur - width);
      if (cy + 1 < height) tryPush(cur + width);
    }
    return data;
  }

  function binarizeMonoRGBA(data, width, height, opts) {
    if (!data || !width || !height) return data;
    var threshold = (opts && opts.threshold != null) ? opts.threshold : 150;
    var transparentBg = !!(opts && opts.transparentBg);
    var total = width * height;
    for (var i = 0; i < total; i++) {
      var o = i * 4;
      var a = data[o + 3];
      if (a === 0) {
        data[o] = 0; data[o + 1] = 0; data[o + 2] = 0;
        continue;
      }
      var lum = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
      var effLum = 255 - (a / 255) * (255 - lum);
      if (effLum <= threshold) {
        data[o] = 0; data[o + 1] = 0; data[o + 2] = 0; data[o + 3] = 255;
      } else if (transparentBg) {
        if (a >= 245 && data[o] >= 240 && data[o + 1] >= 240 && data[o + 2] >= 240) {
          data[o] = 255; data[o + 1] = 255; data[o + 2] = 255; data[o + 3] = 255;
        } else {
          data[o] = 0; data[o + 1] = 0; data[o + 2] = 0; data[o + 3] = 0;
        }
      } else {
        data[o] = 255; data[o + 1] = 255; data[o + 2] = 255; data[o + 3] = 255;
      }
    }
    return data;
  }

  function targetBitmapPx(wMm, hMm, targetDpi, maxSidePx) {
    var dpi = clamp(Number(targetDpi) || 203, 72, 600);
    var maxSide = clamp(Number(maxSidePx) || 4800, 100, 8192);
    var rawW = Math.max(1, (Number(wMm) || 50) / 25.4 * dpi);
    var rawH = Math.max(1, (Number(hMm) || 30) / 25.4 * dpi);
    var fit = Math.min(1, maxSide / Math.max(rawW, rawH));
    return {
      w: Math.max(1, Math.round(rawW * fit)),
      h: Math.max(1, Math.round(rawH * fit)),
      dpi: Math.round(dpi * fit)
    };
  }

  function computeContentBounds(data, width, height, whiteThreshold, padPx) {
    if (!data || !width || !height) return { x: 0, y: 0, w: width || 0, h: height || 0, empty: true };
    var wt = whiteThreshold != null ? whiteThreshold : 245;
    var minX = width, minY = height, maxX = -1, maxY = -1;
    for (var y = 0; y < height; y++) {
      var rowOff = y * width;
      for (var x = 0; x < width; x++) {
        var o = (rowOff + x) * 4;
        if (data[o + 3] > 12 && (data[o] < wt || data[o + 1] < wt || data[o + 2] < wt)) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) {
      return { x: 0, y: 0, w: width, h: height, empty: true };
    }
    var pad = padPx != null ? Math.max(0, Math.round(padPx)) : Math.max(4, Math.round(Math.min(width, height) * 0.015));
    var x1 = Math.max(0, minX - pad);
    var y1 = Math.max(0, minY - pad);
    var x2 = Math.min(width, maxX + 1 + pad);
    var y2 = Math.min(height, maxY + 1 + pad);
    return { x: x1, y: y1, w: Math.max(1, x2 - x1), h: Math.max(1, y2 - y1), empty: false };
  }

  function normalizeCropNorm(norm, minSize) {
    var m = minSize != null ? clamp(minSize, 0.005, 0.5) : 0.02;
    var w = clamp(Number(norm && norm.w) || 1, m, 1);
    var h = clamp(Number(norm && norm.h) || 1, m, 1);
    var x = clamp(Number(norm && norm.x) || 0, 0, 1 - w);
    var y = clamp(Number(norm && norm.y) || 0, 0, 1 - h);
    return { x: x, y: y, w: w, h: h };
  }

  function cropPhysicalMm(pageWmm, pageHmm, norm) {
    var c = normalizeCropNorm(norm, 0.01);
    return {
      w: r2(clamp((Number(pageWmm) || 50) * c.w, 10, 200)),
      h: r2(clamp((Number(pageHmm) || 30) * c.h, 10, 200))
    };
  }

  function mergePdfTextItems(rawItems) {
    var list = (rawItems || []).filter(function (it) {
      return it && String(it.str || "").trim();
    }).map(function (it) {
      return {
        str: String(it.str).replace(/\s+$/, ""),
        xMm: Number(it.xMm) || 0,
        yMm: Number(it.yMm) || 0,
        wMm: Math.max(0.5, Number(it.wMm) || 2),
        hMm: Math.max(1.5, Number(it.hMm) || 2.8),
        fontPt: clamp(Number(it.fontPt) || 8, 4, 72),
        bold: !!it.bold,
        fontFamily: VALID_FONTS[it.fontFamily] ? it.fontFamily : "sans",
        color: it.color || ""
      };
    });
    list.sort(function (a, b) {
      if (Math.abs(a.yMm - b.yMm) > Math.max(0.7, Math.min(a.hMm, b.hMm) * 0.45)) return a.yMm - b.yMm;
      return a.xMm - b.xMm;
    });
    var merged = [];
    for (var i = 0; i < list.length; i++) {
      var cur = list[i];
      var prev = merged.length ? merged[merged.length - 1] : null;
      if (prev &&
        Math.abs(prev.yMm - cur.yMm) <= Math.max(0.8, Math.min(prev.hMm, cur.hMm) * 0.45) &&
        prev.color === cur.color &&
        Math.abs(prev.fontPt - cur.fontPt) <= 1.5 &&
        cur.xMm - (prev.xMm + prev.wMm) >= -0.8 &&
        cur.xMm - (prev.xMm + prev.wMm) <= Math.max(1.4, prev.fontPt * 0.45)) {
        var gap = cur.xMm - (prev.xMm + prev.wMm);
        var sep = (gap > prev.fontPt * 0.1 && !/\s$/.test(prev.str) && !/^\s/.test(cur.str)) ? " " : "";
        prev.str = prev.str + sep + cur.str.replace(/^\s+/, "");
        prev.wMm = Math.max(prev.wMm, (cur.xMm + cur.wMm) - prev.xMm);
        prev.hMm = Math.max(prev.hMm, cur.hMm);
        prev.bold = prev.bold || cur.bold;
      } else {
        merged.push(Object.assign({}, cur));
      }
    }
    return merged;
  }

  function buildPdfElementsAndBatch(pages, cropNorm) {
    if (!pages || !pages.length) return { labelW: 50, labelH: 30, textSpecs: [], batchCols: [], batchRows: [], bgSrcKey: "" };
    var p0 = pages[0];
    var c = normalizeCropNorm(cropNorm, 0.01);
    var cropX = c.x * (p0.wMm || 50);
    var cropY = c.y * (p0.hMm || 30);
    var mm = cropPhysicalMm(p0.wMm, p0.hMm, c);

    var pageTexts = pages.map(function (pg) {
      var cw = pg.wMm || p0.wMm || 50;
      var ch = pg.hMm || p0.hMm || 30;
      var cx0 = c.x * cw, cy0 = c.y * ch, cx1 = cx0 + c.w * cw, cy1 = cy0 + c.h * ch;
      var filtered = mergePdfTextItems(pg.items).filter(function (it) {
        var mx = it.xMm + it.wMm / 2;
        var my = it.yMm + it.hMm / 2;
        return mx >= cx0 - 0.5 && mx <= cx1 + 0.5 && my >= cy0 - 0.5 && my <= cy1 + 0.5;
      }).map(function (it) {
        return Object.assign({}, it, {
          xMm: r2(it.xMm - cx0),
          yMm: r2(it.yMm - cy0)
        });
      });
      return filtered;
    });

    var textSpecs = [];
    var fieldCols = [];
    var pageFieldMaps = pages.map(function () { return {}; });

    if (pages.length === 1) {
      pageTexts[0].forEach(function (it) {
        var x = r2(clamp(it.xMm - 0.25, 0, Math.max(0, mm.w - 2)));
        var h = r2(Math.max(2.3, it.hMm * 1.05, it.fontPt * 25.4 / 72 * 1.18));
        var y = r2(clamp(it.yMm - (h - it.hMm) * 0.35, 0, Math.max(0, mm.h - h)));
        var w = r2(clamp(it.wMm + 1.2, 3, Math.max(3, mm.w - x)));
        textSpecs.push({
          x: x, y: y, w: w, h: h,
          text: it.str.trim(),
          fontSize: r2(clamp(it.fontPt, 4, 72)),
          fontFamily: it.fontFamily,
          bold: !!it.bold,
          color: it.color || "",
          align: "left",
          valign: "middle",
          autoFit: true
        });
      });
      return { labelW: mm.w, labelH: mm.h, textSpecs: textSpecs, batchCols: [], batchRows: [], bgSrcKey: "" };
    }

    var usedPerPage = pageTexts.map(function () { return {}; });
    pageTexts[0].forEach(function (base) {
      var group = [base];
      for (var p = 1; p < pageTexts.length; p++) {
        var bestIdx = -1, bestDist = 9999;
        var baseRight = base.xMm + base.wMm;
        for (var j = 0; j < pageTexts[p].length; j++) {
          if (usedPerPage[p][j]) continue;
          var cand = pageTexts[p][j];
          if (Math.abs(cand.yMm - base.yMm) > Math.max(1.6, base.hMm * 0.7)) continue;
          var dLeft = Math.abs(cand.xMm - base.xMm);
          var dRight = Math.abs((cand.xMm + cand.wMm) - baseRight);
          var dist = Math.min(dLeft, dRight);
          if (dist <= 6 && dist < bestDist) {
            bestDist = dist;
            bestIdx = j;
          }
        }
        if (bestIdx >= 0) {
          usedPerPage[p][bestIdx] = true;
          group.push(pageTexts[p][bestIdx]);
        } else {
          group.push(null);
        }
      }

      var vals = group.map(function (g) { return g ? g.str.trim() : ""; });
      var allSame = vals.every(function (v) { return v === vals[0]; });
      var minX = Math.min.apply(null, group.filter(Boolean).map(function (g) { return g.xMm; }));
      var maxRight = Math.max.apply(null, group.filter(Boolean).map(function (g) { return g.xMm + g.wMm; }));
      var maxW = Math.max(3, maxRight - minX);
      var rightAligned = group.filter(Boolean).length > 1 && group.filter(Boolean).every(function (g) {
        return Math.abs((g.xMm + g.wMm) - (base.xMm + base.wMm)) <= 0.8;
      }) && group.filter(Boolean).some(function (g) {
        return Math.abs(g.xMm - base.xMm) > 0.6;
      });

      var colText = vals[0];
      if (!allSame) {
        var colName = "字段" + (fieldCols.length + 1);
        fieldCols.push(colName);
        colText = "{" + colName + "}";
        for (var k = 0; k < pages.length; k++) {
          pageFieldMaps[k][colName] = vals[k];
        }
      }
      var x = r2(clamp(minX - 0.3, 0, Math.max(0, mm.w - 2)));
      var h = r2(Math.max(2.3, base.hMm * 1.05, base.fontPt * 25.4 / 72 * 1.18));
      var y = r2(clamp(base.yMm - (h - base.hMm) * 0.35, 0, Math.max(0, mm.h - h)));
      var w = r2(clamp(maxW + 1.4, 3, Math.max(3, mm.w - x)));
      textSpecs.push({
        x: x, y: y, w: w, h: h,
        text: colText,
        fontSize: r2(clamp(base.fontPt, 4, 72)),
        fontFamily: base.fontFamily,
        bold: !!base.bold,
        color: base.color || "",
        align: rightAligned ? "right" : "left",
        valign: "middle",
        autoFit: true
      });
    });

    var batchCols = ["页码"].concat(fieldCols).concat(["数量"]);
    var batchRows = pages.map(function (pg, idx) {
      var row = { "页码": "第 " + (idx + 1) + " 页", "数量": "1", _pdfImg: pg.bgDataUrl || "" };
      fieldCols.forEach(function (col) {
        row[col] = pageFieldMaps[idx][col] != null ? pageFieldMaps[idx][col] : "";
      });
      return row;
    });
    return {
      labelW: mm.w,
      labelH: mm.h,
      textSpecs: textSpecs,
      batchCols: batchCols,
      batchRows: batchRows,
      bgSrcKey: "_pdfImg"
    };
  }

  function matchElementsByText(elements, query, row, allRows) {
    var q = String(query == null ? "" : query).trim().toLowerCase();
    if (!q) return [];
    var matchedIds = [];
    (elements || []).forEach(function (el) {
      if (!el || el.type === "image" || el.type === "shape") return;
      var raw = String(el.text || "").toLowerCase();
      if (raw.indexOf(q) >= 0) {
        matchedIds.push(el.id);
        return;
      }
      var bound = row ? bindText(el.text, row).toLowerCase() : "";
      if (bound && bound.indexOf(q) >= 0) {
        matchedIds.push(el.id);
        return;
      }
      if (allRows && allRows.length && /\{[^}]+\}/.test(el.text || "")) {
        for (var i = 0; i < allRows.length; i++) {
          if (bindText(el.text, allRows[i]).toLowerCase().indexOf(q) >= 0) {
            matchedIds.push(el.id);
            return;
          }
        }
      }
    });
    return matchedIds;
  }

  /* ================= DLabel (.ddl / .dlabel) XML 解析 ================= */
  function decodeXmlEntities(s) {
    return String(s == null ? "" : s)
      .replace(/&#x([0-9a-fA-F]+);/g, function (_m, hex) { return String.fromCodePoint(parseInt(hex, 16)); })
      .replace(/&#(\d+);/g, function (_m, num) { return String.fromCodePoint(parseInt(num, 10)); })
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&amp;/g, "&");
  }

  function parseXmlAttrMap(attrText) {
    var map = {};
    var i = 0, len = attrText.length;
    while (i < len) {
      while (i < len && /[\s\/]/.test(attrText[i])) i++;
      if (i >= len) break;
      var kStart = i;
      while (i < len && !/[\s=\/>]/.test(attrText[i])) i++;
      var key = attrText.slice(kStart, i);
      while (i < len && /\s/.test(attrText[i])) i++;
      if (attrText[i] !== "=") { continue; }
      i++;
      while (i < len && /\s/.test(attrText[i])) i++;
      var quote = attrText[i];
      if (quote === '"' || quote === "'") {
        i++;
        var vStart = i;
        while (i < len && attrText[i] !== quote) i++;
        map[key] = decodeXmlEntities(attrText.slice(vStart, i));
        if (i < len) i++;
      } else {
        var vStart2 = i;
        while (i < len && !/[\s>]/.test(attrText[i])) i++;
        map[key] = decodeXmlEntities(attrText.slice(vStart2, i));
      }
    }
    return map;
  }

  function scanXmlTagEnd(xml, openLtIdx) {
    var inQuote = "";
    for (var i = openLtIdx; i < xml.length; i++) {
      var ch = xml[i];
      if (inQuote) {
        if (ch === inQuote) inQuote = "";
      } else if (ch === '"' || ch === "'") {
        inQuote = ch;
      } else if (ch === ">") {
        return i;
      }
    }
    return -1;
  }

  function findXmlTags(xml, tagName) {
    var out = [];
    var needle = "<" + tagName;
    var pos = 0;
    while (pos < xml.length) {
      var idx = xml.indexOf(needle, pos);
      if (idx < 0) break;
      var after = xml[idx + needle.length] || "";
      if (after && !/[\s\/>]/.test(after)) { pos = idx + needle.length; continue; }
      var endTag = scanXmlTagEnd(xml, idx);
      if (endTag < 0) break;
      var selfClosing = xml[endTag - 1] === "/";
      var attrRaw = xml.slice(idx + needle.length, selfClosing ? endTag - 1 : endTag);
      var body = "";
      var nextPos = endTag + 1;
      if (!selfClosing) {
        var closeToken = "</" + tagName + ">";
        var closeIdx = xml.indexOf(closeToken, nextPos);
        if (closeIdx >= 0) {
          body = xml.slice(nextPos, closeIdx);
          nextPos = closeIdx + closeToken.length;
        }
      }
      out.push({ attrs: parseXmlAttrMap(attrRaw), body: body });
      pos = nextPos;
    }
    return out;
  }

  function parseDLabelXML(xmlText) {
    var raw = String(xmlText == null ? "" : xmlText).replace(/^\uFEFF/, "").trim();
    if (!raw || raw.indexOf("<DLabel") < 0) {
      return { doc: null, skipped: 0, usedPreviewFallback: false, error: "文件不是有效的明文 DLabel XML 模板（仅支持未加密的 .ddl / .dlabel）" };
    }
    var dlabels = findXmlTags(raw, "DLabel");
    var papers = findXmlTags(raw, "paper");
    if (!dlabels.length || !papers.length) {
      return { doc: null, skipped: 0, usedPreviewFallback: false, error: "DLabel 模板缺少 <paper> 纸张配置" };
    }
    var rootAttrs = dlabels[0].attrs;
    var p = papers[0].attrs;

    var labelCfg = {
      w: parseFloat(p.w) || 50,
      h: parseFloat(p.h) || 30,
      cols: clamp(parseInt(p.colcount, 10) || 1, 1, 3),
      colGap: p.colspacing != null && p.colspacing !== "" ? (parseFloat(p.colspacing) || 0) : 2,
      rowGap: p.rowspacing != null && p.rowspacing !== "" ? (parseFloat(p.rowspacing) || 0) : 2,
      offsetX: parseFloat(p.horoffset) || 0,
      offsetY: parseFloat(p.veroffset) || 0,
      copies: 1,
      color: false
    };

    var objs = findXmlTags(raw, "drawobj");
    var items = [];
    var skipped = 0;

    function mapFontFamily(ff) {
      var s = String(ff || "");
      if (/narrow|窄/i.test(s)) return "narrow";
      if (/simsun|song|宋|serif/i.test(s)) return "serif";
      if (/consolas|courier|mono/i.test(s)) return "mono";
      return "sans";
    }
    function mapAlign(a) {
      var k = String(a != null ? a : "1");
      if (k === "0") return "left";
      if (k === "2" || k === "4") return "right";
      return "center";
    }
    function normImgSrc(b64OrUrl) {
      var s = String(b64OrUrl || "").trim();
      if (!s) return "";
      if (/^data:image\//i.test(s)) return s;
      var mime = s.indexOf("/9j/") === 0 ? "image/jpeg" : "image/png";
      return "data:" + mime + ";base64," + s;
    }

    objs.forEach(function (obj, idx) {
      var a = obj.attrs;
      var textNodes = findXmlTags(obj.body, "text").map(function (t) { return t.attrs; });
      var textVal = textNodes.map(function (tn) {
        var ds = tn.datasource != null ? String(tn.datasource) : "0";
        var dbCol = String(tn.dbfieldname || "").trim();
        if (dbCol && ds !== "0") return "{" + dbCol + "}";
        if (tn.value != null && tn.value !== "") return tn.value;
        if (tn.customvalue != null && tn.customvalue !== "") return tn.customvalue;
        return tn.sourcetext || "";
      }).join("");

      var x = parseFloat(a.l) || 0;
      var y = parseFloat(a.t) || 0;
      var w = Math.max(1, parseFloat(a.w) || 20);
      var h = Math.max(0.5, parseFloat(a.h) || 5);
      var deg = (((Math.round(parseFloat(a.rotate) || 0) % 360) + 360) % 360);
      var rot = (Math.round(deg / 90) * 90) % 360;
      var fontSize = clamp(parseFloat(a.fontsize) || 10, 4, 72);
      var fontFamily = mapFontFamily(a.fontfamily);
      var align = mapAlign(a.alignment);
      var bold = a.fontbold === "true";
      var invert = a.blackground === "true";
      var locked = a.lock === "true";
      var z = parseFloat(a.zvalue);
      var zOrder = isFinite(z) ? z : idx;

      var bcTypeRaw = String(a.barcodetype || "");
      var itType = String(a.itemtype || "");
      var imgRaw = a.imagedata || a.picdata || a.imgdata || a.image || "";
      if (!imgRaw && obj.body) {
        var imgTags = findXmlTags(obj.body, "imagedata");
        if (imgTags.length && imgTags[0].body) imgRaw = imgTags[0].body;
      }

      var el = null;
      if (itType === "7" || (bcTypeRaw && !/qr/i.test(bcTypeRaw))) {
        var bType = "code128";
        if (/39/.test(bcTypeRaw)) bType = "code39";
        else if (/ean[-_ ]?13/i.test(bcTypeRaw)) bType = "ean13";
        else if (/ean[-_ ]?8/i.test(bcTypeRaw)) bType = "ean8";
        else if (/upc[-_ ]?a?/i.test(bcTypeRaw)) bType = "upca";
        else if (/itf|2of5|2_?5/i.test(bcTypeRaw)) bType = "itf";
        else if (/pdf[-_ ]?417/i.test(bcTypeRaw)) bType = "pdf417";
        else if (/data[-_ ]?matrix|^dm$/i.test(bcTypeRaw)) bType = "datamatrix";
        var showText = a.textposition !== "2" && a.textposition !== "-1" && String(a.textposition || "").toLowerCase() !== "none";
        el = {
          type: "barcode",
          x: x, y: y, w: w, h: h,
          text: textVal || "X000EXAMPLE",
          barcodeType: bType,
          showText: showText,
          fontSize: fontSize,
          fontFamily: fontFamily,
          bold: bold,
          align: align,
          rotate: rot,
          locked: locked
        };
      } else if (itType === "8" || /qr/i.test(bcTypeRaw) || a.qrtype != null || a.errorcorrection != null) {
        var eccRaw = String(a.ecc || a.errorcorrection || a.errorlevel || "M").toUpperCase();
        var eccMap = { "0": "L", "1": "M", "2": "Q", "3": "H" };
        var qrEcc = VALID_ECC[eccRaw] ? eccRaw : (eccMap[eccRaw] || "M");
        el = {
          type: "qrcode",
          x: x, y: y, w: w, h: h,
          text: textVal || "https://example.com",
          qrEcc: qrEcc,
          rotate: rot,
          locked: locked
        };
      } else if (imgRaw) {
        var imgSrc = normImgSrc(imgRaw);
        if (imgSrc) {
          el = { type: "image", x: x, y: y, w: w, h: h, src: imgSrc, rotate: rot, locked: locked };
        }
      } else if (itType === "5" || textNodes.length > 0) {
        el = {
          type: "text",
          x: x, y: y, w: w, h: h,
          text: textVal,
          fontSize: fontSize,
          fontFamily: fontFamily,
          autoFit: true,
          bold: bold,
          invert: invert,
          align: align,
          valign: "middle",
          rotate: rot,
          locked: locked
        };
      } else if (itType === "0" || itType === "1" || itType === "2" || itType === "3" || a.linewidth != null || a.linetype != null) {
        var shape = "rect";
        if (a.linetype != null || itType === "1" || (h <= 1.2 && w > 5)) shape = "line";
        else if (w <= 1.2 && h > 5) shape = "vline";
        else if (a.ellipse === "true") shape = "ellipse";
        else if (parseFloat(a.arcpercent) > 0 && itType === "2") shape = "round";
        el = {
          type: "shape",
          x: x, y: y, w: w, h: h,
          shape: shape,
          strokeWidth: clamp(parseFloat(a.linewidth || a.thickness) || (shape === "line" ? h : 0.4), 0.1, 5),
          fill: (a.blackground === "true" || a.fill === "true") ? "solid" : "none",
          rotate: rot,
          locked: locked
        };
      } else {
        skipped++;
      }

      if (el) {
        items.push({ z: zOrder, idx: idx, el: el });
      }
    });

    items.sort(function (a, b) { return a.z !== b.z ? (a.z - b.z) : (a.idx - b.idx); });
    var rawDoc = {
      label: labelCfg,
      elements: items.map(function (it) { return it.el; })
    };

    var usedPreviewFallback = false;
    if (!rawDoc.elements.length && rootAttrs.previewimage) {
      var prevSrc = normImgSrc(rootAttrs.previewimage);
      if (prevSrc) {
        rawDoc.elements.push({ type: "image", x: 0, y: 0, w: labelCfg.w, h: labelCfg.h, src: prevSrc });
        usedPreviewFallback = true;
      }
    }
    if (!rawDoc.elements.length) {
      return { doc: null, skipped: skipped, usedPreviewFallback: false, error: "DLabel 模板中没有识别到可导入的标签元素" };
    }

    var norm = validateAndNormalizeTemplate(rawDoc);
    if (norm.error) {
      return { doc: null, skipped: skipped, usedPreviewFallback: usedPreviewFallback, error: norm.error };
    }
    return {
      doc: norm.doc,
      version: rootAttrs.version || "",
      skipped: skipped,
      usedPreviewFallback: usedPreviewFallback,
      error: null
    };
  }

  /* ================= ZPL II 纯黑白位图指令导出 (^GFA RLE) ================= */
  function zplRepeatPrefix(count) {
    var s = "";
    while (count >= 20) {
      var k = Math.min(20, Math.floor(count / 20));
      s += String.fromCharCode(102 + k); // 'g'(103)=20 .. 'z'(122)=400
      count -= k * 20;
    }
    if (count > 0) {
      s += String.fromCharCode(70 + count); // 'G'(71)=1 .. 'Y'(89)=19
    }
    return s;
  }

  function encodeZplHexRLE(packedBytes, bytesPerRow, heightPx) {
    var rowNibbles = bytesPerRow * 2;
    var out = "";
    var prevRow = "";
    for (var y = 0; y < heightPx; y++) {
      var row = "";
      var rowOff = y * bytesPerRow;
      for (var b = 0; b < bytesPerRow; b++) {
        var v = packedBytes[rowOff + b] || 0;
        var h = v.toString(16).toUpperCase();
        row += h.length < 2 ? ("0" + h) : h;
      }
      if (y > 0 && row === prevRow) {
        out += ":";
        continue;
      }
      prevRow = row;
      var i = 0;
      var rowOut = "";
      while (i < rowNibbles) {
        var ch = row[i];
        var j = i + 1;
        while (j < rowNibbles && row[j] === ch) j++;
        var run = j - i;
        if (j === rowNibbles && ch === "0") {
          rowOut += ",";
          break;
        }
        if (j === rowNibbles && ch === "F") {
          rowOut += "!";
          break;
        }
        if (run === 1) rowOut += ch;
        else rowOut += zplRepeatPrefix(run) + ch;
        i = j;
      }
      out += rowOut;
    }
    return out;
  }

  function decodeZplHexRLE(rle, bytesPerRow, heightPx) {
    var rowNibbles = bytesPerRow * 2;
    var hex = "";
    var rowHex = "";
    var prevRow = "0".repeat(rowNibbles);
    var rep = 0;
    for (var i = 0; i < rle.length; i++) {
      var ch = rle[i];
      var code = ch.charCodeAt(0);
      if (ch === "\r" || ch === "\n" || ch === " ") continue;
      if (ch === ":") {
        rowHex = prevRow;
        hex += rowHex;
        rowHex = "";
        rep = 0;
        continue;
      }
      if (ch === "," || ch === "!") {
        var fill = ch === "," ? "0" : "F";
        var rem = rowNibbles - rowHex.length;
        if (rem > 0) rowHex += fill.repeat(rem);
        prevRow = rowHex;
        hex += rowHex;
        rowHex = "";
        rep = 0;
        continue;
      }
      if (code >= 71 && code <= 89) {
        rep += (code - 70);
        continue;
      }
      if (code >= 103 && code <= 122) {
        rep += (code - 102) * 20;
        continue;
      }
      var n = rep > 0 ? rep : 1;
      rep = 0;
      rowHex += ch.repeat(n);
      while (rowHex.length >= rowNibbles) {
        var slice = rowHex.slice(0, rowNibbles);
        prevRow = slice;
        hex += slice;
        rowHex = rowHex.slice(rowNibbles);
      }
    }
    var out = new Uint8Array(bytesPerRow * heightPx);
    for (var p = 0; p < out.length; p++) {
      out[p] = parseInt(hex.substr(p * 2, 2) || "00", 16);
    }
    return out;
  }

  function buildZplFromRGBA(rgbaData, widthPx, heightPx, opts) {
    var w = Math.max(2, Math.round(Number(widthPx) || 2));
    var h = Math.max(1, Math.round(Number(heightPx) || 1));
    var threshold = (opts && opts.threshold != null) ? opts.threshold : 150;
    var copies = clamp(Math.round(Number(opts && opts.copies) || 1), 1, 999);
    var bytesPerRow = Math.ceil(w / 8);
    var totalBytes = bytesPerRow * h;
    var packed = new Uint8Array(totalBytes);
    for (var y = 0; y < h; y++) {
      var rowOff = y * bytesPerRow;
      var pxRow = y * w;
      for (var x = 0; x < w; x++) {
        var o = (pxRow + x) * 4;
        var a = rgbaData[o + 3];
        if (a === 0) continue;
        var lum = 0.299 * rgbaData[o] + 0.587 * rgbaData[o + 1] + 0.114 * rgbaData[o + 2];
        var eff = 255 - (a / 255) * (255 - lum);
        if (eff <= threshold) {
          packed[rowOff + (x >> 3)] |= (0x80 >> (x & 7));
        }
      }
    }
    var rle = encodeZplHexRLE(packed, bytesPerRow, h);
    return "^XA\n^MMT\n^PW" + w + "\n^LL" + h + "\n^LH0,0\n^FO0,0^GFA," +
      totalBytes + "," + totalBytes + "," + bytesPerRow + "," + rle + "^FS\n^PQ" + copies + ",0,1,Y\n^XZ\n";
  }

  return {
    MAX_ROW_QTY: MAX_ROW_QTY,
    MAX_BATCH_LABELS: MAX_BATCH_LABELS,
    CONFIRM_BATCH_LABELS: CONFIRM_BATCH_LABELS,
    encodeCode128: encodeCode128,
    code128Bits: code128Bits,
    encodeCode39Bits: encodeCode39Bits,
    ean13CheckDigit: ean13CheckDigit,
    upcaCheckDigit: upcaCheckDigit,
    ean8CheckDigit: ean8CheckDigit,
    encodeEAN13Bits: encodeEAN13Bits,
    barcodeRenderInfo: barcodeRenderInfo,
    barcodeSVG: barcodeSVG,
    qrRenderInfo: qrRenderInfo,
    qrSVG: qrSVG,
    inspectBarcodeDotWidth: inspectBarcodeDotWidth,
    esc: esc,
    clamp: clamp,
    r2: r2,
    FONT_FAMILIES: FONT_FAMILIES,
    fontFamilyOf: fontFamilyOf,
    bindText: bindText,
    extractPlaceholders: extractPlaceholders,
    findUnboundPlaceholders: findUnboundPlaceholders,
    inspectQty: inspectQty,
    qtyOf: qtyOf,
    validatePrintElements: validatePrintElements,
    validateBarcodesForRows: validateBarcodesForRows,
    validateAndNormalizeTemplate: validateAndNormalizeTemplate,
    totalWidth: totalWidth,
    fitText: fitText,
    parseDelimitedRows: parseDelimitedRows,
    detectDelimiter: detectDelimiter,
    parsePastedData: parsePastedData,
    decodeTextBuffer: decodeTextBuffer,
    stripWhiteFromRGBA: stripWhiteFromRGBA,
    binarizeMonoRGBA: binarizeMonoRGBA,
    targetBitmapPx: targetBitmapPx,
    computeContentBounds: computeContentBounds,
    normalizeCropNorm: normalizeCropNorm,
    cropPhysicalMm: cropPhysicalMm,
    mergePdfTextItems: mergePdfTextItems,
    buildPdfElementsAndBatch: buildPdfElementsAndBatch,
    matchElementsByText: matchElementsByText,
    parseDLabelXML: parseDLabelXML,
    encodeZplHexRLE: encodeZplHexRLE,
    decodeZplHexRLE: decodeZplHexRLE,
    buildZplFromRGBA: buildZplFromRGBA
  };
});
