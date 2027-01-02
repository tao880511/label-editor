"use strict";
(function () {
  var C = window.LabelCore;
  if (!C) throw new Error("LabelCore not loaded");

  var esc = C.esc;
  var clamp = C.clamp;
  var r2 = C.r2;
  var fontFamilyOf = C.fontFamilyOf;
  var bindText = C.bindText;
  var qtyOf = C.qtyOf;

  function $(id) { return document.getElementById(id); }

  /* ================= 文档模型与模板 ================= */
  var uid = 1;
  function newEl(type, props) {
    var base = {
      id: "el" + (uid++),
      type: type,
      x: 5, y: 5, w: 30, h: 8,
      text: "",
      fontSize: 12,
      fontFamily: "sans",
      autoFit: false,
      bold: false,
      invert: false,
      align: "center",
      valign: "middle",
      showText: true,
      barcodeType: "code128",
      qrEcc: "M",
      src: "",
      srcKey: "",
      crisp: false,
      imageFit: "contain",
      threshold: 150,
      shape: "rect",
      strokeWidth: type === "table" ? 0.3 : 0.4,
      fill: "none",
      rotate: 0,
      locked: false,
      visible: true
    };
    return Object.assign(base, props || {});
  }

  function amazonTemplate(cols) {
    uid = 1;
    return {
      label: { w: 50, h: 30, cols: cols || 2, colGap: 2, rowGap: 2, offsetX: 0, offsetY: 0, copies: 1, color: false, printerDpi: 203 },
      elements: [
        newEl("barcode", { x: 0.8, y: 0.8, w: 48.4, h: 11.0, text: "{FNSKU}", fontSize: 13, showText: false }),
        newEl("text", { x: 2, y: 12.1, w: 46, h: 5.3, text: "{FNSKU}", fontSize: 15, fontFamily: "narrow", align: "center", autoFit: true }),
        newEl("text", { x: 1.0, y: 17.7, w: 48.0, h: 5.6, text: "{产品名}", fontSize: 12, fontFamily: "narrow", align: "center", autoFit: true }),
        newEl("text", { x: 17, y: 23.7, w: 31.8, h: 5.4, text: "Made in China", fontSize: 13.5, fontFamily: "narrow", align: "right", autoFit: true })
      ]
    };
  }

  function product60x40Template() {
    uid = 1;
    return {
      label: { w: 60, h: 40, cols: 1, colGap: 2, rowGap: 2, offsetX: 0, offsetY: 0, copies: 1, color: false, printerDpi: 203 },
      elements: [
        newEl("text", { x: 3, y: 2.5, w: 54, h: 6.5, text: "{产品名}", fontSize: 14, fontFamily: "sans", bold: true, align: "center", autoFit: true }),
        newEl("shape", { x: 3, y: 9.5, w: 54, h: 1, shape: "line", strokeWidth: 0.35 }),
        newEl("barcode", { x: 4, y: 11.5, w: 52, h: 15, text: "{FNSKU}", fontSize: 11, showText: true, fontFamily: "narrow" }),
        newEl("text", { x: 3, y: 28, w: 32, h: 5, text: "规格: {规格}", fontSize: 10, align: "left", autoFit: true }),
        newEl("text", { x: 3, y: 33, w: 32, h: 5, text: "SKU: {FNSKU}", fontSize: 10, align: "left", autoFit: true }),
        newEl("text", { x: 36, y: 32, w: 21, h: 5.5, text: "Made in China", fontSize: 11, fontFamily: "narrow", align: "right", autoFit: true })
      ]
    };
  }

  function shipping100x100Template() {
    uid = 1;
    return {
      label: { w: 100, h: 100, cols: 1, colGap: 2, rowGap: 2, offsetX: 0, offsetY: 0, copies: 1, color: false, printerDpi: 203 },
      elements: [
        newEl("shape", { x: 3, y: 3, w: 94, h: 94, shape: "rect", strokeWidth: 0.5 }),
        newEl("text", { x: 6, y: 5.5, w: 88, h: 10, text: "FBA / 外箱标签", fontSize: 18, bold: true, align: "center", invert: true }),
        newEl("text", { x: 6, y: 18, w: 88, h: 8, text: "品名：{产品名}", fontSize: 13, align: "left", autoFit: true }),
        newEl("text", { x: 6, y: 27, w: 60, h: 7, text: "SKU：{FNSKU}", fontSize: 12, align: "left", autoFit: true }),
        newEl("text", { x: 6, y: 35, w: 60, h: 7, text: "装箱数：{数量} PCS", fontSize: 12, bold: true, align: "left" }),
        newEl("qrcode", { x: 70, y: 26, w: 22, h: 22, text: "{FNSKU}" }),
        newEl("shape", { x: 3, y: 51, w: 94, h: 1, shape: "line", strokeWidth: 0.4 }),
        newEl("barcode", { x: 8, y: 56, w: 84, h: 24, text: "{FNSKU}", fontSize: 13, showText: true }),
        newEl("text", { x: 6, y: 85, w: 88, h: 9, text: "MADE IN CHINA", fontSize: 15, bold: true, align: "center" })
      ]
    };
  }

  function blankTemplate() {
    uid = 1;
    return {
      label: { w: 50, h: 30, cols: 1, colGap: 2, rowGap: 2, offsetX: 0, offsetY: 0, copies: 1, color: false, printerDpi: 203 },
      elements: [newEl("text", { x: 5, y: 12, w: 40, h: 6, text: "双击编辑文本", fontSize: 14 })]
    };
  }

  var doc = amazonTemplate(2);
  var selectedId = null;
  var zoom = 9.2;
  var showGrid = false;
  var clipboard = null;
  var dataRows = [], dataCols = [], rowChecked = [], currentRow = 0;

  function normalizeDoc(d) {
    var res = C.validateAndNormalizeTemplate(d);
    if (res.error) throw new Error(res.error);
    var norm = res.doc;
    uid = norm.elements.reduce(function (m, e) {
      var n = parseInt(String(e.id || "").slice(2), 10);
      return Math.max(m, isFinite(n) ? n + 1 : 1);
    }, 1);
    return norm;
  }

  function selected() { return doc.elements.find(function (e) { return e.id === selectedId; }) || null; }
  function status(msg) { $("statusText").textContent = msg; }
  function currentRowObj() { return dataRows.length ? dataRows[currentRow] : null; }
  function totalWidth() { return C.totalWidth(doc.label); }

  /* ================= 本地自动保存（防抖 + 容量提示） ================= */
  var saveTimer = null;
  var quotaWarned = false;
  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try {
        localStorage.setItem("labelEditorDoc", JSON.stringify(doc));
        quotaWarned = false;
      } catch (e) {
        if (!quotaWarned) {
          quotaWarned = true;
          status("提示：图片或模板过大，超出本地缓存限制，请使用上方「保存」导出 JSON 文件");
        }
      }
    }, 300);
  }

  /* ================= 元素渲染 ================= */
  var measureCtx = null;
  function measureTextMm(text, fontSizePt, el) {
    if (!measureCtx) measureCtx = document.createElement("canvas").getContext("2d");
    measureCtx.font = (el.bold ? "700 " : "400 ") + fontSizePt + "pt " + fontFamilyOf(el);
    return measureCtx.measureText(text).width * 25.4 / 96 * 1.03;
  }

  /* scaleMmToPx: null 表示真实打印（单位 mm / pt），数字表示屏幕缩放比例 px/mm */
  function elInnerHTML(el, row, scaleMmToPx) {
    var forPrint = !scaleMmToPx;
    var fs = forPrint ? 1 : scaleMmToPx * 25.4 / 96;
    var text = bindText(el.text, row);
    var rot = ((el.rotate || 0) % 360 + 360) % 360;
    var effW = (rot === 90 || rot === 270) ? el.h : el.w;
    var effH = (rot === 90 || rot === 270) ? el.w : el.h;
    var inner = "";

    if (el.type === "text") {
      var fitEl = Object.assign({}, el, { w: effW, h: effH });
      var fit = el.autoFit ? C.fitText(fitEl, text, measureTextMm) : { size: el.fontSize, scaleX: 1, text: text };
      var justify = el.align === "left" ? "flex-start" : el.align === "right" ? "flex-end" : "center";
      var alignItems = el.valign === "top" ? "flex-start" : el.valign === "bottom" ? "flex-end" : "center";
      var origin = el.align === "left" ? "left center" : el.align === "right" ? "right center" : "center center";
      var colorCss = (!el.invert && el.color) ? (";color:" + esc(el.color)) : "";
      inner = '<div class="el-text-inner' + (el.autoFit ? " autofit" : "") + (el.invert ? " invert" : "") +
        '" style="font-size:' + (fit.size * fs) + "pt;font-family:" + fontFamilyOf(el) +
        ";text-align:" + el.align + ";font-weight:" + (el.bold ? "700" : "400") +
        ";justify-content:" + justify + ";align-items:" + alignItems + colorCss + '">' +
        '<span style="transform:scaleX(' + fit.scaleX + ");transform-origin:" + origin + '">' +
        esc(fit.text) + "</span></div>";
    } else if (el.type === "barcode") {
      var info = C.barcodeRenderInfo(text, el.barcodeType);
      var textFontPt = clamp(el.fontSize || 11, 4, 72);
      var textHtml = el.showText
        ? '<div class="bc-text" style="font-size:' + (textFontPt * fs) + "pt;font-family:" + fontFamilyOf(el) +
          ";font-weight:" + (el.bold ? "700" : "400") + '">' + esc(info.displayText || text) + "</div>"
        : "";
      var svgHtml = info.svg
        ? '<div class="el-barcode-svgwrap">' + info.svg + "</div>"
        : '<div style="color:#c00;font-size:11px;padding:2px">' + esc(info.error) + "</div>";
      inner = '<div class="el-barcode-inner">' + svgHtml + textHtml + "</div>";
    } else if (el.type === "qrcode") {
      inner = '<div class="el-qrcode-inner">' + C.qrSVG(text, el.qrEcc) + "</div>";
    } else if (el.type === "image") {
      var imgSrc = (row && el.srcKey && row[el.srcKey]) ? row[el.srcKey] : el.src;
      var cls = [];
      if (el.crisp) cls.push("crisp");
      if (el.imageFit === "cover") cls.push("fit-cover");
      else if (el.imageFit === "stretch") cls.push("fit-stretch");
      var imgCls = cls.length ? (' class="' + cls.join(" ") + '"') : "";
      inner = '<div class="el-image-inner">' + (imgSrc ? '<img' + imgCls + ' src="' + esc(imgSrc) + '" alt="">' : '<div class="hint">图片</div>') + "</div>";
    } else if (el.type === "shape") {
      var sw = el.strokeWidth != null ? el.strokeWidth : 0.4;
      var borderCss = forPrint ? (sw + "mm") : (Math.max(1, sw * scaleMmToPx) + "px");
      var roundCss = el.shape === "round" ? (forPrint ? "border-radius:1.5mm;" : "border-radius:" + (1.5 * scaleMmToPx) + "px;") : "";
      var bgCss = (el.fill === "solid" && el.shape !== "line" && el.shape !== "vline") ? "background:#000;" : "";
      inner = '<div class="el-shape ' + esc(el.shape) + '" style="border-width:' + borderCss + ";" + roundCss + bgCss + '"></div>';
    } else if (el.type === "table") {
      var tw = el.strokeWidth != null ? el.strokeWidth : 0.3;
      var tBorder = forPrint ? (tw + "mm") : (Math.max(1, tw * scaleMmToPx) + "px");
      var padCss = forPrint ? "0.4mm 0.8mm" : ((0.4 * scaleMmToPx) + "px " + (0.8 * scaleMmToPx) + "px");
      var vAlignCss = el.valign === "top" ? "top" : el.valign === "bottom" ? "bottom" : "middle";
      var rows = text.split(/\n/).map(function (line) {
        return "<tr>" + line.split("|").map(function (c) {
          return '<td style="border-width:' + tBorder + ";padding:" + padCss + ";vertical-align:" + vAlignCss + '">' + esc(c.trim()) + "</td>";
        }).join("") + "</tr>";
      }).join("");
      inner = '<div class="el-table-inner"><table style="font-size:' + (el.fontSize * fs) + "pt;font-family:" + fontFamilyOf(el) +
        ";text-align:" + el.align + ";font-weight:" + (el.bold ? "700" : "400") + '">' + rows + "</table></div>";
    }

    if (rot === 0) return inner;
    if (rot === 180) {
      return '<div class="el-rot-box" style="transform:rotate(180deg)">' + inner + "</div>";
    }
    var wUnit = forPrint ? (effW + "mm") : (effW * scaleMmToPx + "px");
    var hUnit = forPrint ? (effH + "mm") : (effH * scaleMmToPx + "px");
    return '<div class="el-rot-box" style="position:absolute;left:50%;top:50%;width:' + wUnit + ";height:" + hUnit +
      ";transform:translate(-50%,-50%) rotate(" + rot + 'deg)">' + inner + "</div>";
  }

  function renderGrid() {
    var canvas = $("labelCanvas");
    var grid = $("canvasGrid");
    if (!showGrid) {
      if (grid) grid.remove();
      return;
    }
    if (!grid) {
      grid = document.createElement("div");
      grid.id = "canvasGrid";
      canvas.insertBefore(grid, canvas.firstChild);
    }
    var step1 = zoom;
    var step5 = zoom * 5;
    grid.style.backgroundImage =
      "linear-gradient(to right, rgba(26,115,232,0.16) 1px, transparent 1px)," +
      "linear-gradient(to bottom, rgba(26,115,232,0.16) 1px, transparent 1px)," +
      "linear-gradient(to right, rgba(26,115,232,0.07) 1px, transparent 1px)," +
      "linear-gradient(to bottom, rgba(26,115,232,0.07) 1px, transparent 1px)";
    grid.style.backgroundSize = step5 + "px " + step5 + "px, " + step5 + "px " + step5 + "px, " + step1 + "px " + step1 + "px, " + step1 + "px " + step1 + "px";
  }

  function clearGuides() {
    var g = $("guideOverlay");
    if (g) g.innerHTML = "";
  }

  function showGuides(xs, ys) {
    var g = $("guideOverlay");
    if (!g) {
      g = document.createElement("div");
      g.id = "guideOverlay";
      $("labelCanvas").appendChild(g);
    }
    var html = "";
    xs.forEach(function (x) { html += '<div class="guide-line v" style="left:' + (x * zoom) + 'px"></div>'; });
    ys.forEach(function (y) { html += '<div class="guide-line h" style="top:' + (y * zoom) + 'px"></div>'; });
    g.innerHTML = html;
  }

  function currentMatchedIds() {
    var input = $("textSearchInput");
    var q = input ? input.value : "";
    return C.matchElementsByText(doc.elements, q, currentRowObj(), dataRows);
  }

  function render() {
    var L = doc.label, canvas = $("labelCanvas");
    canvas.style.width = L.w * zoom + "px";
    canvas.style.height = L.h * zoom + "px";
    canvas.innerHTML = "";
    renderGrid();

    var row = currentRowObj();
    var matchedIds = currentMatchedIds();
    var matchedMap = {};
    matchedIds.forEach(function (id) { matchedMap[id] = true; });

    doc.elements.forEach(function (el) {
      if (el.visible === false) return;
      var d = document.createElement("div");
      d.className = "el el-" + el.type +
        (el.id === selectedId ? " selected" : "") +
        (el.locked ? " locked" : "") +
        (matchedMap[el.id] ? " search-hit" : "");
      d.dataset.id = el.id;
      d.style.left = el.x * zoom + "px";
      d.style.top = el.y * zoom + "px";
      d.style.width = el.w * zoom + "px";
      d.style.height = el.h * zoom + "px";
      d.innerHTML = elInnerHTML(el, row, zoom);
      if (el.id === selectedId && !el.locked) {
        ["nw", "n", "ne", "e", "se", "s", "sw", "w"].forEach(function (pos) {
          var h = document.createElement("div");
          h.className = "handle " + pos;
          h.dataset.handle = pos;
          d.appendChild(h);
        });
      }
      canvas.appendChild(d);
    });

    var guides = document.createElement("div");
    guides.id = "guideOverlay";
    canvas.appendChild(guides);

    syncLabelPanel();
    syncPropPanel();
    renderLayers(matchedIds, matchedMap);
    drawRulers();
    if (dataRows.length) refreshDataInfo();
    $("zoomLabel").textContent = Math.round(zoom / (96 / 25.4) * 100) + "%";
    scheduleSave();
  }

  var TYPE_NAMES = { text: "文本", barcode: "条码", qrcode: "二维码", image: "图片", shape: "图形", table: "表格" };
  function renderLayers(matchedIds, matchedMap) {
    if (!matchedIds) {
      matchedIds = currentMatchedIds();
      matchedMap = {};
      matchedIds.forEach(function (id) { matchedMap[id] = true; });
    }
    var searchVal = $("textSearchInput") ? $("textSearchInput").value.trim() : "";
    var actions = $("textSearchActions");
    if (actions) {
      actions.hidden = !searchVal;
      if (searchVal) {
        $("textSearchStatus").textContent = matchedIds.length ? ("匹配 " + matchedIds.length + " 处") : "无匹配文字";
        $("btnNextMatch").disabled = !matchedIds.length;
        $("btnDeleteMatched").disabled = !matchedIds.length;
      }
    }

    var ul = $("layerList"); ul.innerHTML = "";
    var row = currentRowObj();
    doc.elements.slice().reverse().forEach(function (el) {
      var li = document.createElement("li");
      var labelText = el.type === "shape"
        ? ({ rect: "矩形", round: "圆角矩形", ellipse: "椭圆", line: "横线", vline: "竖线" }[el.shape] || "图形")
        : (el.type === "image" ? "图片" : (bindText(el.text, row).slice(0, 16) || "(空)"));
      var nameSpan = document.createElement("span");
      nameSpan.className = "layer-label";
      nameSpan.textContent = TYPE_NAMES[el.type] + "：" + labelText;
      li.appendChild(nameSpan);
      if (el.visible === false) li.classList.add("is-hidden-layer");
      if (el.locked) {
        var lockSpan = document.createElement("span");
        lockSpan.textContent = "🔒";
        li.appendChild(lockSpan);
      }
      var visBtn = document.createElement("button");
      visBtn.type = "button";
      visBtn.className = "layer-vis";
      visBtn.title = el.visible === false ? "显示此元素（恢复打印）" : "隐藏此元素（不打印）";
      visBtn.textContent = el.visible === false ? "🚫" : "👁";
      visBtn.onclick = function (ev) {
        ev.stopPropagation();
        pushHistory();
        el.visible = (el.visible === false);
        render();
        status(el.visible ? "已显示元素" : "已隐藏元素（预览与打印将跳过）");
      };
      li.appendChild(visBtn);
      var delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "layer-del";
      delBtn.title = "一键删除此元素";
      delBtn.textContent = "✕";
      delBtn.onclick = function (ev) {
        ev.stopPropagation();
        if (el.locked) return status("元素已锁定，先解锁再删除");
        pushHistory();
        doc.elements = doc.elements.filter(function (item) { return item.id !== el.id; });
        if (selectedId === el.id) selectedId = null;
        render();
        status("已删除：" + TYPE_NAMES[el.type] + "（Ctrl+Z 可恢复）");
      };
      li.appendChild(delBtn);

      if (el.id === selectedId) li.classList.add("active");
      if (matchedMap[el.id]) li.classList.add("search-hit");
      li.onclick = function () { selectedId = el.id; render(); };
      ul.appendChild(li);
    });
  }

  /* ================= 标尺（mm，HiDPI + 全视口覆盖） ================= */
  function drawRulers() {
    var scroll = $("canvasScroll"), canvas = $("labelCanvas");
    var cr = canvas.getBoundingClientRect(), sr = scroll.getBoundingClientRect();
    var originX = cr.left - sr.left, originY = cr.top - sr.top;
    var dpr = window.devicePixelRatio || 1;
    [["rulerTop", true], ["rulerLeft", false]].forEach(function (pair) {
      var cv = $(pair[0]), horiz = pair[1];
      var w = cv.clientWidth, h = cv.clientHeight;
      if (!w || !h) return;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      var ctx = cv.getContext("2d");
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      var origin = horiz ? originX : originY;
      var size = horiz ? w : h;
      var spanMm = horiz ? doc.label.w : doc.label.h;

      /* 高亮标签范围 [0 .. spanMm] */
      ctx.fillStyle = "#e8f0fe";
      if (horiz) ctx.fillRect(origin, 0, spanMm * zoom, h);
      else ctx.fillRect(0, origin, w, spanMm * zoom);

      ctx.fillStyle = "#666";
      ctx.strokeStyle = "#b5bac2";
      ctx.lineWidth = 1;
      ctx.font = "9px sans-serif";

      var minMm = Math.floor(-origin / zoom) - 1;
      var maxMm = Math.ceil((size - origin) / zoom) + 1;
      var labelStep = zoom < 4 ? 20 : 10;

      for (var mm = minMm; mm <= maxMm; mm++) {
        var p = Math.round(origin + mm * zoom) + 0.5;
        if (p < -1 || p > size + 1) continue;
        var len = mm % 10 === 0 ? 11 : mm % 5 === 0 ? 7 : 4;
        ctx.beginPath();
        if (horiz) { ctx.moveTo(p, h); ctx.lineTo(p, h - len); }
        else { ctx.moveTo(w, p); ctx.lineTo(w - len, p); }
        ctx.stroke();
        if (mm % labelStep === 0) {
          if (horiz) {
            ctx.fillText(String(mm), p + 2, 10);
          } else {
            ctx.save();
            ctx.translate(10, p - 2);
            ctx.rotate(-Math.PI / 2);
            ctx.fillText(String(mm), 0, 0);
            ctx.restore();
          }
        }
      }
    });
  }

  /* ================= 面板同步 ================= */
  function syncLabelPanel() {
    var L = doc.label;
    $("labelW").value = L.w; $("labelH").value = L.h; $("labelCols").value = L.cols;
    $("colGap").value = L.colGap; $("rowGap").value = L.rowGap;
    $("offsetX").value = L.offsetX; $("offsetY").value = L.offsetY; $("copies").value = L.copies;
    $("printColor").checked = !!L.color;
    if ($("printerDpi")) $("printerDpi").value = String(Number(L.printerDpi) === 300 ? 300 : 203);
  }

  function syncPropPanel() {
    var el = selected();
    $("noSelection").hidden = !!el;
    $("propBody").hidden = !el;
    if (!el) return;
    var isLocked = !!el.locked;
    if ($("lockedPropNotice")) $("lockedPropNotice").hidden = !isLocked;

    $("elW").value = r2(el.w);
    $("elH").value = r2(el.h);
    $("elX").value = r2(el.x);
    $("elY").value = r2(el.y);

    var showTextInput = el.type !== "image" && el.type !== "shape";
    $("textPropWrap").style.display = showTextInput ? "" : "none";
    if (showTextInput && (document.activeElement !== $("elText") || syncPropPanel._id !== el.id)) {
      $("elText").value = el.text;
    }
    syncPropPanel._id = el.id;

    var hasFont = el.type === "text" || el.type === "barcode" || el.type === "table";
    $("fontProps").style.display = hasFont ? "" : "none";
    if (hasFont) {
      $("elFont").value = el.fontSize;
      $("elAlign").value = el.align || "center";
      $("elVAlign").value = el.valign || "middle";
      $("valignWrap").style.display = (el.type === "text" || el.type === "table") ? "" : "none";
      $("elFontFamily").value = el.fontFamily || "sans";
      $("elBold").checked = !!el.bold;
      $("elInvert").checked = !!el.invert;
      $("invertWrap").style.display = el.type === "text" ? "" : "none";
      $("elAutoFit").checked = !!el.autoFit;
      $("autoFitWrap").style.display = el.type === "text" ? "" : "none";
      $("elBarcodeType").value = el.barcodeType || "code128";
      $("barcodeTypeWrap").style.display = el.type === "barcode" ? "" : "none";
      $("elShowText").checked = !!el.showText;
      $("showTextWrap").style.display = el.type === "barcode" ? "" : "none";
    }

    $("qrProps").hidden = el.type !== "qrcode";
    if (el.type === "qrcode") $("elQrEcc").value = el.qrEcc || "M";

    var dotHint = $("barcodeDotHint");
    if (dotHint) {
      if (el.type === "barcode" || el.type === "qrcode") {
        var rowVal = bindText(el.text, currentRowObj());
        var bInfo = el.type === "barcode" ? C.barcodeRenderInfo(rowVal, el.barcodeType) : C.qrRenderInfo(rowVal, el.qrEcc);
        dotHint.hidden = false;
        if (bInfo.svg) {
          var dw = C.inspectBarcodeDotWidth(el, bInfo, doc.label.printerDpi || 203);
          dotHint.className = "hint" + (dw.ok ? "" : " error-text");
          dotHint.textContent = dw.ok
            ? ("✓ " + (doc.label.printerDpi || 203) + " DPI 单元宽 " + dw.moduleMm.toFixed(3) + "mm（≈" + dw.dots.toFixed(1) + "点，可读）")
            : ("⚠ " + dw.error);
        } else {
          dotHint.className = "hint error-text";
          dotHint.textContent = "⚠ " + (bInfo.error || "无效内容");
        }
      } else {
        dotHint.hidden = true;
      }
    }

    var isShapeOrTable = el.type === "shape" || el.type === "table";
    $("shapeProps").hidden = !isShapeOrTable;
    if (isShapeOrTable) {
      $("shapeTypeWrap").style.display = el.type === "shape" ? "" : "none";
      $("shapeFillWrap").style.display = el.type === "shape" ? "" : "none";
      $("elShape").value = el.shape || "rect";
      $("elStrokeW").value = el.strokeWidth != null ? el.strokeWidth : (el.type === "table" ? 0.3 : 0.4);
      $("elFill").value = el.fill || "none";
    }

    $("imageProps").hidden = el.type !== "image";
    if (el.type === "image") {
      if ($("elImageFit")) $("elImageFit").value = el.imageFit || "contain";
      var thrVal = el.threshold != null ? el.threshold : 150;
      if ($("elImageThreshold")) $("elImageThreshold").value = String(thrVal);
      if ($("elImageThresholdVal")) $("elImageThresholdVal").textContent = String(thrVal);
    }

    $("propBody").querySelectorAll("input, select, textarea").forEach(function (inp) {
      inp.disabled = isLocked;
    });
    ["btnAlignCX", "btnAlignCY", "btnFitW", "btnRotate90", "btnBringFront", "btnSendBack", "btnCropImage", "btnStripImageBg", "btnCrispImage"].forEach(function (bid) {
      if ($(bid)) $(bid).disabled = isLocked;
    });
    $("btnDupEl").disabled = false;
    $("btnToggleLock").disabled = false;

    $("btnToggleLock").textContent = isLocked ? "解锁" : "锁定";
    $("btnToggleLock").classList.toggle("active", isLocked);
  }

  /* ================= 历史（撤销 / 重做） ================= */
  var undoStack = [], redoStack = [];
  function snapshot() { return JSON.stringify(doc); }
  function pushHistory() {
    var snap = snapshot();
    if (undoStack.length && undoStack[undoStack.length - 1] === snap) return;
    undoStack.push(snap);
    if (undoStack.length > 80) undoStack.shift();
    redoStack = [];
  }
  function restore(json) {
    doc = normalizeDoc(JSON.parse(json));
    if (!selected()) selectedId = null;
    render();
  }
  function undo() {
    if (!undoStack.length) return status("没有可撤销的");
    redoStack.push(snapshot());
    restore(undoStack.pop());
    status("已撤销");
  }
  function redo() {
    if (!redoStack.length) return status("没有可重做的");
    undoStack.push(snapshot());
    restore(redoStack.pop());
    status("已重做");
  }

  /* ================= 画布交互：拖拽 / 8向缩放 / 智能吸附 ================= */
  var drag = null;
  function computeSnapMove(el, rawX, rawY, disableSnap) {
    if (disableSnap) return { x: r2(rawX), y: r2(rawY), gx: [], gy: [] };
    var L = doc.label;
    var snapGrid = function (v) { return Math.round(v * 2) / 2; };
    var x = snapGrid(rawX), y = snapGrid(rawY);
    var gx = [], gy = [];
    var thresh = 0.45;

    var candX = [0, L.w / 2, L.w];
    var candY = [0, L.h / 2, L.h];
    doc.elements.forEach(function (other) {
      if (other.id === el.id) return;
      candX.push(other.x, other.x + other.w / 2, other.x + other.w);
      candY.push(other.y, other.y + other.h / 2, other.y + other.h);
    });

    var bestDx = thresh + 1, bestX = x, guideX = null;
    [[0, 0], [el.w / 2, 0.5], [el.w, 1]].forEach(function (anchor) {
      var pt = rawX + anchor[0];
      candX.forEach(function (target) {
        var d = Math.abs(pt - target);
        if (d < bestDx) { bestDx = d; bestX = target - anchor[0]; guideX = target; }
      });
    });
    if (bestDx <= thresh) { x = r2(bestX); gx.push(r2(guideX)); }

    var bestDy = thresh + 1, bestY = y, guideY = null;
    [[0, 0], [el.h / 2, 0.5], [el.h, 1]].forEach(function (anchor) {
      var pt = rawY + anchor[0];
      candY.forEach(function (target) {
        var d = Math.abs(pt - target);
        if (d < bestDy) { bestDy = d; bestY = target - anchor[0]; guideY = target; }
      });
    });
    if (bestDy <= thresh) { y = r2(bestY); gy.push(r2(guideY)); }

    return { x: x, y: y, gx: gx, gy: gy };
  }

  $("labelCanvas").addEventListener("pointerdown", function (ev) {
    var elDiv = ev.target.closest(".el");
    if (!elDiv) { selectedId = null; render(); return; }
    var el = doc.elements.find(function (e) { return e.id === elDiv.dataset.id; });
    if (!el) return;
    if (selectedId !== el.id) {
      selectedId = el.id;
      render();
      elDiv = $("labelCanvas").querySelector('[data-id="' + el.id + '"]');
    }
    if (el.locked) {
      status("元素已锁定，点击右侧「解锁」后可移动或调整大小");
      return;
    }
    var handle = ev.target.dataset ? ev.target.dataset.handle : null;
    drag = {
      el: el, elDiv: elDiv, handle: handle,
      startX: ev.clientX, startY: ev.clientY,
      orig: { x: el.x, y: el.y, w: el.w, h: el.h },
      moved: false
    };
    ev.preventDefault();
  });

  window.addEventListener("pointermove", function (ev) {
    var canvas = $("labelCanvas"), cr = canvas.getBoundingClientRect();
    var mx = (ev.clientX - cr.left) / zoom, my = (ev.clientY - cr.top) / zoom;
    if (mx >= -5 && my >= -5 && mx <= doc.label.w + 5 && my <= doc.label.h + 5) {
      $("posText").textContent = "X " + r2(mx) + " mm · Y " + r2(my) + " mm";
    }
    if (!drag) return;
    var dx = (ev.clientX - drag.startX) / zoom, dy = (ev.clientY - drag.startY) / zoom;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 0.15) return;
    if (!drag.moved) { pushHistory(); drag.moved = true; }

    var el = drag.el, o = drag.orig;
    var snap = ev.altKey ? function (v) { return r2(v); } : function (v) { return Math.round(v * 2) / 2; };

    if (!drag.handle) {
      var res = computeSnapMove(el, o.x + dx, o.y + dy, ev.altKey);
      el.x = clamp(res.x, -el.w + 2, doc.label.w - 2);
      el.y = clamp(res.y, -el.h + 2, doc.label.h - 2);
      /* 纯移动只改坐标样式与辅助线，避免高频重建 SVG */
      if (drag.elDiv) {
        drag.elDiv.style.left = el.x * zoom + "px";
        drag.elDiv.style.top = el.y * zoom + "px";
      }
      $("elX").value = r2(el.x);
      $("elY").value = r2(el.y);
      showGuides(res.gx, res.gy);
    } else {
      var minW = 1, minH = el.shape === "line" ? 0.5 : 1;
      var h = drag.handle;
      if (h.indexOf("e") >= 0) el.w = clamp(snap(o.w + dx), minW, doc.label.w * 2);
      if (h.indexOf("s") >= 0) el.h = clamp(snap(o.h + dy), minH, doc.label.h * 2);
      if (h.indexOf("w") >= 0) {
        var right = o.x + o.w;
        var nx = snap(o.x + dx);
        var nw = right - nx;
        if (nw < minW) { nw = minW; nx = right - minW; }
        el.x = r2(nx); el.w = r2(nw);
      }
      if (h.indexOf("n") >= 0) {
        var bottom = o.y + o.h;
        var ny = snap(o.y + dy);
        var nh = bottom - ny;
        if (nh < minH) { nh = minH; ny = bottom - minH; }
        el.y = r2(ny); el.h = r2(nh);
      }
      render();
    }
  });

  window.addEventListener("pointerup", function () {
    if (!drag) return;
    var wasMoved = drag.moved, el = drag.el;
    drag = null;
    clearGuides();
    if (wasMoved) {
      render();
      status("元素 " + TYPE_NAMES[el.type] + "：X " + r2(el.x) + " Y " + r2(el.y) + "，宽 " + r2(el.w) + " 高 " + r2(el.h) + " mm");
    }
  });

  $("labelCanvas").addEventListener("dblclick", function (ev) {
    var elDiv = ev.target.closest(".el");
    if (!elDiv) return;
    selectedId = elDiv.dataset.id;
    render();
    var el = selected();
    if (el && el.type !== "image" && el.type !== "shape") {
      $("elText").focus();
      $("elText").select();
    }
  });

  $("canvasScroll").addEventListener("scroll", drawRulers);
  window.addEventListener("resize", drawRulers);
  $("canvasScroll").addEventListener("wheel", function (ev) {
    if (!ev.ctrlKey && !ev.metaKey) return;
    ev.preventDefault();
    setZoom(zoom * (ev.deltaY < 0 ? 1.12 : 1 / 1.12));
  }, { passive: false });

  /* ================= 键盘快捷键 ================= */
  var lastNudgeTime = 0;
  window.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape") {
      if (!$("cropModal").hidden) { closeCropModal(); return; }
      if (!$("previewModal").hidden) { closePreview(); return; }
      if (!$("excelDrawer").hidden) { $("excelDrawer").hidden = true; drawRulers(); return; }
      if (selectedId) { selectedId = null; render(); return; }
    }
    var tag = document.activeElement && document.activeElement.tagName;
    var typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
    var ctrl = ev.ctrlKey || ev.metaKey;

    if (ctrl && ev.key.toLowerCase() === "s") { ev.preventDefault(); saveTemplate(); return; }
    if (ctrl && ev.key.toLowerCase() === "p") { ev.preventDefault(); printLabels(isPdfPageBatch(), "silent"); return; }
    if (ctrl && ev.key.toLowerCase() === "f") {
      ev.preventDefault();
      var sInp = $("textSearchInput");
      if (sInp) { sInp.focus(); sInp.select(); }
      return;
    }

    /* 在输入框内保留原生 Ctrl+Z / Ctrl+Y / Ctrl+C / Ctrl+V */
    if (typing) return;

    if (ctrl && ev.key.toLowerCase() === "z") {
      ev.preventDefault();
      if (ev.shiftKey) redo(); else undo();
      return;
    }
    if (ctrl && ev.key.toLowerCase() === "y") { ev.preventDefault(); redo(); return; }

    var el = selected();
    if (ctrl && ev.key.toLowerCase() === "c" && el) {
      clipboard = JSON.parse(JSON.stringify(el));
      status("已复制元素");
      return;
    }
    if (ctrl && ev.key.toLowerCase() === "d" && el) {
      ev.preventDefault();
      clipboard = JSON.parse(JSON.stringify(el));
      pasteEl();
      return;
    }
    if (ctrl && ev.key.toLowerCase() === "v") { pasteEl(); return; }

    if (!el) return;
    if (ev.key === "Delete" || ev.key === "Backspace") { ev.preventDefault(); deleteEl(); return; }
    if (el.locked) return;

    var step = ev.shiftKey ? 1 : 0.1, moved = true;
    var now = Date.now();
    var needHist = (now - lastNudgeTime) > 600;
    if (ev.key === "ArrowLeft") { if (needHist) pushHistory(); el.x = r2(el.x - step); }
    else if (ev.key === "ArrowRight") { if (needHist) pushHistory(); el.x = r2(el.x + step); }
    else if (ev.key === "ArrowUp") { if (needHist) pushHistory(); el.y = r2(el.y - step); }
    else if (ev.key === "ArrowDown") { if (needHist) pushHistory(); el.y = r2(el.y + step); }
    else moved = false;

    if (moved) {
      lastNudgeTime = now;
      ev.preventDefault();
      render();
      status("微调位置：X " + r2(el.x) + " Y " + r2(el.y) + " mm");
    }
  });

  function pasteEl() {
    if (!clipboard) return status("剪贴板是空的，先复制一个元素（或直接 Ctrl+V 粘贴系统截图）");
    pushHistory();
    var el = JSON.parse(JSON.stringify(clipboard));
    el.id = "el" + (uid++);
    el.x = r2(el.x + 2);
    el.y = r2(el.y + 2);
    el.locked = false;
    doc.elements.push(el);
    selectedId = el.id;
    render();
    status("已粘贴元素");
  }

  function deleteEl() {
    var el = selected();
    if (!el) return status("先选中一个元素");
    if (el.locked) return status("元素已锁定，先解锁再删除");
    pushHistory();
    doc.elements = doc.elements.filter(function (e) { return e.id !== el.id; });
    selectedId = null;
    render();
    status("已删除元素");
  }

  /* 系统剪贴板粘贴图片 */
  window.addEventListener("paste", function (ev) {
    var tag = document.activeElement && document.activeElement.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    var items = ev.clipboardData && ev.clipboardData.items;
    if (!items) return;
    for (var i = 0; i < items.length; i++) {
      if (items[i].type.indexOf("image/") === 0) {
        var file = items[i].getAsFile();
        if (file) {
          ev.preventDefault();
          var reader = new FileReader();
          reader.onload = function () { addImageDataUrl(reader.result, "剪贴板图片"); };
          reader.readAsDataURL(file);
          return;
        }
      }
    }
  });

  /* ================= 添加元素 ================= */
  document.querySelectorAll("[data-add]").forEach(function (btn) {
    btn.addEventListener("click", function () { addElement(btn.dataset.add); });
  });

  function addElement(type) {
    if (type === "image") return pickImage();
    pushHistory();
    var L = doc.label, el;
    if (type === "text") el = newEl("text", { x: 4, y: Math.max(2, L.h / 2 - 3), w: Math.max(10, L.w - 8), h: 6, text: "文本内容", fontSize: 14, autoFit: true });
    else if (type === "barcode") el = newEl("barcode", { x: 2, y: 2, w: Math.max(12, L.w - 4), h: 14, text: "{FNSKU}", fontSize: 12 });
    else if (type === "qrcode") el = newEl("qrcode", { x: Math.max(1, L.w / 2 - 7), y: Math.max(1, L.h / 2 - 7), w: 14, h: 14, text: "https://example.com" });
    else if (type === "shape") el = newEl("shape", { x: 5, y: 5, w: Math.min(20, L.w - 6), h: Math.min(12, L.h - 6), shape: "rect", strokeWidth: 0.4 });
    else if (type === "table") el = newEl("table", {
      x: 3, y: 3, w: Math.max(12, L.w - 6), h: Math.min(16, L.h - 6), fontSize: 9,
      text: "品名 | 数量\n花架 | 10\n支架 | 20"
    });
    doc.elements.push(el);
    selectedId = el.id;
    render();
    status("已添加" + TYPE_NAMES[type] + "，右侧修改内容和属性");
    if (type === "text" || type === "barcode" || type === "qrcode") {
      $("elText").focus();
      $("elText").select();
    }
  }

  function addImageDataUrl(dataUrl, label) {
    if (!dataUrl) return;
    pushHistory();
    var el = newEl("image", { x: 4, y: 4, w: Math.min(20, doc.label.w - 6), h: Math.min(15, doc.label.h - 6), src: dataUrl });
    doc.elements.push(el);
    selectedId = el.id;
    render();
    status("已添加" + (label || "图片"));
  }

  async function pickImage() {
    var dataUrl = null;
    if (window.labelApp && window.labelApp.isElectron) {
      var r = await window.labelApp.openImage();
      if (r.canceled) return;
      if (r.error) return alert("读取图片失败：" + r.error);
      dataUrl = r.dataUrl;
    } else {
      dataUrl = await pickFileAsDataUrl("image/*");
      if (!dataUrl) return;
    }
    addImageDataUrl(dataUrl, "图片");
  }

  function pickFileAsDataUrl(accept) {
    return new Promise(function (resolve) {
      var input = $("fileFallback");
      input.accept = accept; input.value = "";
      input.onchange = function () {
        var f = input.files[0]; if (!f) return resolve(null);
        var reader = new FileReader();
        reader.onload = function () { resolve(reader.result); };
        reader.readAsDataURL(f);
      };
      input.click();
    });
  }

  /* ================= 工具栏 ================= */
  $("btnNew").onclick = function () {
    if (!confirm("新建空白模板？当前未保存的修改会丢失（可按 Ctrl+Z 恢复）。")) return;
    pushHistory(); doc = blankTemplate(); selectedId = null; render(); status("已新建空白模板（50×30mm）");
  };
  $("btnAmazon").onclick = function () {
    pushHistory(); doc = amazonTemplate(2); selectedId = null; render();
    status("已载入亚马逊 FNSKU 模板（50×30 双排），条码绑 {FNSKU}、产品名绑 {产品名}");
  };
  $("presetSelect").onchange = function () {
    var v = this.value;
    this.value = "";
    if (!v) return;
    pushHistory();
    if (v === "amazon2") doc = amazonTemplate(2);
    else if (v === "amazon1") doc = amazonTemplate(1);
    else if (v === "product60x40") doc = product60x40Template();
    else if (v === "shipping100x100") doc = shipping100x100Template();
    else if (v === "blank") doc = blankTemplate();
    selectedId = null;
    render();
    setTimeout(function () { $("zoomFit").click(); }, 20);
    status("已切换预设模板：" + doc.label.w + "×" + doc.label.h + "mm");
  };

  $("btnUndo").onclick = undo;
  $("btnRedo").onclick = redo;
  $("btnCopy").onclick = function () { var el = selected(); if (el) { clipboard = JSON.parse(JSON.stringify(el)); status("已复制元素"); } else status("先选中一个元素"); };
  $("btnPaste").onclick = pasteEl;
  $("btnDelete").onclick = deleteEl;
  $("btnPrint").onclick = function () { printLabels(isPdfPageBatch(), "silent"); };
  $("btnPrintDialog").onclick = function () { openPrintPreview(isPdfPageBatch()); };
  $("btnLabelSettings").onclick = function () {
    $("moreSettings").open = true;
    $("labelW").focus(); $("labelW").select();
    status("右侧面板改标签宽高、单排/双排和偏移");
  };
  $("btnExcel").onclick = toggleExcel;
  $("btnExcelSide").onclick = toggleExcel;
  $("btnCloseExcel").onclick = function () { $("excelDrawer").hidden = true; drawRulers(); };
  function toggleExcel() {
    $("excelDrawer").hidden = !$("excelDrawer").hidden;
    setTimeout(function () {
      var wrap = $("canvasScroll");
      if (!$("excelDrawer").hidden && wrap && doc.label.h * zoom > wrap.clientHeight - 40) {
        $("zoomFit").click();
      } else {
        drawRulers();
      }
    }, 20);
  }

  /* 网格与缩放 */
  $("btnGrid").onclick = function () {
    showGrid = !showGrid;
    this.classList.toggle("active", showGrid);
    renderGrid();
    status(showGrid ? "已开启对齐网格（1mm / 5mm）" : "已隐藏对齐网格");
  };
  function setZoom(z) { zoom = clamp(z, 2, 24); render(); }
  $("zoomIn").onclick = function () { setZoom(zoom * 1.2); };
  $("zoomOut").onclick = function () { setZoom(zoom / 1.2); };
  $("zoomFit").onclick = function () {
    var wrap = $("canvasScroll");
    if (!wrap.clientWidth || !wrap.clientHeight) return;
    setZoom(Math.min(11, (wrap.clientWidth - 90) / doc.label.w, (wrap.clientHeight - 90) / doc.label.h));
  };

  /* ================= 标签设置 / 元素属性输入 ================= */
  function bindLabelInput(id, key, min, max) {
    $(id).addEventListener("change", function () {
      var v = parseFloat(this.value);
      if (!isFinite(v)) return render();
      pushHistory(); doc.label[key] = clamp(v, min, max); render();
    });
  }
  bindLabelInput("labelW", "w", 10, 200); bindLabelInput("labelH", "h", 10, 200);
  bindLabelInput("colGap", "colGap", 0, 20); bindLabelInput("rowGap", "rowGap", 0, 20);
  bindLabelInput("offsetX", "offsetX", -15, 15); bindLabelInput("offsetY", "offsetY", -15, 15);
  bindLabelInput("copies", "copies", 1, 999);
  $("printColor").addEventListener("change", function () {
    pushHistory(); doc.label.color = this.checked; render();
  });
  if ($("printerDpi")) {
    $("printerDpi").addEventListener("change", function () {
      pushHistory();
      doc.label.printerDpi = parseInt(this.value, 10) === 300 ? 300 : 203;
      render();
      status("已切换打印点阵精度为 " + doc.label.printerDpi + " DPI（" + (doc.label.printerDpi === 300 ? "12" : "8") + " 点/mm）");
    });
  }
  $("labelCols").addEventListener("change", function () {
    pushHistory(); doc.label.cols = parseInt(this.value, 10); render();
    status("已切换为" + (doc.label.cols === 1 ? "单排" : doc.label.cols + "排") + "，打印纸宽 " + totalWidth() + "mm");
  });
  document.querySelectorAll("[data-size]").forEach(function (btn) {
    btn.onclick = function () {
      var parts = btn.dataset.size.split("x");
      pushHistory(); doc.label.w = +parts[0]; doc.label.h = +parts[1]; render();
      setTimeout(function () { $("zoomFit").click(); }, 20);
    };
  });

  var rawImageCache = {};

  function bindElInput(id, key, min, max) {
    $(id).addEventListener("change", function () {
      var el = selected(); if (!el || el.locked) return;
      var v = parseFloat(this.value);
      if (!isFinite(v)) return render();
      if (min != null) v = Math.max(min, v);
      if (max != null) v = Math.min(max, v);
      pushHistory();
      el[key] = r2(v);
      render();
    });
  }
  bindElInput("elW", "w", 1, 400);
  bindElInput("elH", "h", 0.5, 400);
  bindElInput("elX", "x", -200, 400);
  bindElInput("elY", "y", -200, 400);
  bindElInput("elFont", "fontSize", 4, 72);
  bindElInput("elStrokeW", "strokeWidth", 0.1, 5);

  $("elText").addEventListener("input", function () {
    var el = selected(); if (!el || el.locked) return;
    el.text = this.value;
    var d = $("labelCanvas").querySelector('[data-id="' + el.id + '"]');
    if (d) {
      var handles = Array.prototype.slice.call(d.querySelectorAll(".handle"));
      d.innerHTML = elInnerHTML(el, currentRowObj(), zoom);
      handles.forEach(function (h) { d.appendChild(h); });
    }
    syncPropPanel();
    renderLayers();
    scheduleSave();
  });
  $("elText").addEventListener("change", function () { var el = selected(); if (!el || el.locked) return; pushHistory(); render(); });
  $("elAlign").addEventListener("change", function () { var el = selected(); if (el && !el.locked) { pushHistory(); el.align = this.value; render(); } });
  $("elVAlign").addEventListener("change", function () { var el = selected(); if (el && !el.locked) { pushHistory(); el.valign = this.value; render(); } });
  $("elFontFamily").addEventListener("change", function () { var el = selected(); if (el && !el.locked) { pushHistory(); el.fontFamily = this.value; render(); } });
  $("elBold").addEventListener("change", function () { var el = selected(); if (el && !el.locked) { pushHistory(); el.bold = this.checked; render(); } });
  $("elInvert").addEventListener("change", function () { var el = selected(); if (el && !el.locked) { pushHistory(); el.invert = this.checked; render(); } });
  $("elAutoFit").addEventListener("change", function () { var el = selected(); if (el && !el.locked) { pushHistory(); el.autoFit = this.checked; render(); } });
  $("elBarcodeType").addEventListener("change", function () { var el = selected(); if (el && !el.locked) { pushHistory(); el.barcodeType = this.value; render(); } });
  $("elShowText").addEventListener("change", function () { var el = selected(); if (el && !el.locked) { pushHistory(); el.showText = this.checked; render(); } });
  $("elQrEcc").addEventListener("change", function () { var el = selected(); if (el && !el.locked) { pushHistory(); el.qrEcc = this.value; render(); } });
  $("elShape").addEventListener("change", function () {
    var el = selected(); if (!el || el.locked) return;
    pushHistory();
    el.shape = this.value;
    if (el.shape === "line" && el.h > 4) el.h = 1;
    if (el.shape === "vline" && el.w > 4) el.w = 1;
    render();
  });
  $("elFill").addEventListener("change", function () { var el = selected(); if (el && !el.locked) { pushHistory(); el.fill = this.value; render(); } });

  if ($("elImageFit")) {
    $("elImageFit").addEventListener("change", function () {
      var el = selected(); if (!el || el.locked) return;
      pushHistory(); el.imageFit = this.value; render();
    });
  }
  if ($("elImageThreshold")) {
    $("elImageThreshold").addEventListener("input", function () {
      if ($("elImageThresholdVal")) $("elImageThresholdVal").textContent = this.value;
    });
    $("elImageThreshold").addEventListener("change", async function () {
      var el = selected(); if (!el || el.locked || el.type !== "image" || !el.src) return;
      var thr = clamp(parseInt(this.value, 10) || 150, 40, 230);
      try {
        var entry = rawImageCache[el.id];
        var srcOrig = (entry && entry.lastCrisp === el.src) ? entry.raw : el.src;
        var outUrl = await crispDataUrlForBox(srcOrig, el.w, el.h, doc.label.printerDpi || 203, thr);
        pushHistory();
        rawImageCache[el.id] = { raw: srcOrig, lastCrisp: outUrl };
        el.threshold = thr;
        el.src = outUrl;
        el.crisp = true;
        render();
        status("已按阈值 " + thr + " 锐化图片（<128 墨少变细 / >128 墨多变黑）");
      } catch (err) {
        alert("调整阈值锐化失败：" + err.message);
      }
    });
  }

  /* 快速对齐与旋转 */
  $("btnAlignCX").onclick = function () {
    var el = selected(); if (!el || el.locked) return;
    pushHistory(); el.x = r2((doc.label.w - el.w) / 2); render(); status("已水平居中");
  };
  $("btnAlignCY").onclick = function () {
    var el = selected(); if (!el || el.locked) return;
    pushHistory(); el.y = r2((doc.label.h - el.h) / 2); render(); status("已垂直居中");
  };
  $("btnFitW").onclick = function () {
    var el = selected(); if (!el || el.locked) return;
    pushHistory(); el.x = 1; el.w = Math.max(2, r2(doc.label.w - 2)); render(); status("已铺满标签宽度");
  };
  $("btnRotate90").onclick = function () {
    var el = selected(); if (!el || el.locked) return;
    pushHistory();
    var cx = el.x + el.w / 2, cy = el.y + el.h / 2;
    var nw = el.h, nh = el.w;
    el.w = r2(nw); el.h = r2(nh);
    el.x = r2(clamp(cx - nw / 2, -nw + 2, doc.label.w - 2));
    el.y = r2(clamp(cy - nh / 2, -nh + 2, doc.label.h - 2));
    el.rotate = ((el.rotate || 0) + 90) % 360;
    render();
    status("已旋转至 " + el.rotate + "°");
  };

  $("btnBringFront").onclick = function () { moveLayer(1); };
  $("btnSendBack").onclick = function () { moveLayer(-1); };
  function moveLayer(dir) {
    var el = selected(); if (!el || el.locked) return;
    var i = doc.elements.indexOf(el), j = dir > 0 ? doc.elements.length - 1 : 0;
    if (i === j) return;
    pushHistory(); doc.elements.splice(i, 1); doc.elements.splice(j, 0, el); render();
  }
  $("btnDupEl").onclick = function () {
    var el = selected(); if (!el) return;
    clipboard = JSON.parse(JSON.stringify(el)); pasteEl();
  };
  $("btnToggleLock").onclick = function () {
    var el = selected(); if (!el) return;
    pushHistory();
    el.locked = !el.locked;
    render();
    status(el.locked ? "已锁定元素" : "已解锁元素");
  };

  /* ================= 模板保存 / 打开 ================= */
  async function saveTemplate() {
    var content = JSON.stringify(doc, null, 2);
    if (window.labelApp && window.labelApp.isElectron) {
      var r = await window.labelApp.saveTemplate(content, "标签模板.json");
      if (r.error) return alert("保存失败：" + r.error);
      if (!r.canceled) status("模板已保存：" + r.filePath);
    } else {
      var a = document.createElement("a");
      var url = URL.createObjectURL(new Blob([content], { type: "application/json" }));
      a.href = url;
      a.download = "标签模板.json";
      a.click();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      status("模板已下载");
    }
  }
  $("btnSave").onclick = saveTemplate;

  function clearPdfBatchIfActive() {
    if (dataRows.length && dataRows.every(function (r) { return !!(r && r._pdfImg); })) {
      dataRows = []; dataCols = []; rowChecked = []; currentRow = 0;
      $("excelDrawer").hidden = true;
    }
  }

  function loadDLabelBuffer(uint8OrText, name) {
    var xmlText = typeof uint8OrText === "string" ? uint8OrText : C.decodeTextBuffer(uint8OrText);
    var res = C.parseDLabelXML(xmlText);
    if (res.error) throw new Error(res.error);
    clearPdfBatchIfActive();
    pushHistory();
    doc = normalizeDoc(res.doc);
    selectedId = null;
    render();
    setTimeout(function () { $("zoomFit").click(); }, 20);
    var extra = res.usedPreviewFallback ? "（未拆出矢量元素，已载入预览图）"
      : (res.skipped ? "（已跳过 " + res.skipped + " 个暂不支持的私有控件）" : "");
    status("已导入 DLabel 模板「" + (name || "模板.ddl") + "」（" + doc.label.w + "×" + doc.label.h + "mm，" +
      doc.elements.length + " 个元素）" + extra);
  }

  function loadTemplateContent(content) {
    if (/^\s*(?:<\?xml\b[\s\S]*?)?<DLabel\b/.test(String(content || ""))) {
      return loadDLabelBuffer(content, "DLabel 模板");
    }
    var parsed = JSON.parse(content);
    var validated = C.validateAndNormalizeTemplate(parsed);
    if (validated.error) throw new Error(validated.error);
    clearPdfBatchIfActive();
    pushHistory();
    doc = normalizeDoc(parsed);
    selectedId = null;
    render();
    setTimeout(function () { $("zoomFit").click(); }, 20);
    status("模板已打开：" + doc.label.w + "×" + doc.label.h + "mm，" + doc.elements.length + " 个元素");
  }

  $("btnOpen").onclick = async function () {
    var content = null;
    var dlabelName = "";
    var dlabelBytes = null;
    if (window.labelApp && window.labelApp.isElectron) {
      var r = await window.labelApp.openTemplate();
      if (r.canceled) return;
      if (r.error) return alert("打开失败：" + r.error);
      var fName = (r.filePath || "").split(/[\\/]/).pop();
      if (r.ext === "pdf" && r.base64) {
        return openPdfCropModal(b64ToUint8(r.base64), fName || "标签.pdf");
      }
      if ((r.ext === "ddl" || r.ext === "dlabel") && r.base64) {
        dlabelBytes = b64ToUint8(r.base64);
        dlabelName = fName;
      } else {
        content = r.content;
      }
    } else {
      var input = $("fileFallback");
      input.accept = ".json,.ddl,.dlabel,.pdf"; input.value = "";
      var file = await new Promise(function (resolve) {
        input.onchange = function () { resolve(input.files[0] || null); };
        input.click();
      });
      if (!file) return;
      var lowerName = (file.name || "").toLowerCase();
      if (lowerName.endsWith(".pdf")) {
        return openPdfCropModal(new Uint8Array(await file.arrayBuffer()), file.name);
      }
      if (lowerName.endsWith(".ddl") || lowerName.endsWith(".dlabel")) {
        dlabelBytes = new Uint8Array(await file.arrayBuffer());
        dlabelName = file.name;
      } else {
        content = await file.text();
      }
    }
    try {
      if (dlabelBytes) loadDLabelBuffer(dlabelBytes, dlabelName);
      else loadTemplateContent(content);
    } catch (e) {
      var reason = e instanceof SyntaxError ? "JSON 语法格式错误" : (e && e.message ? e.message : "不是有效的标签模板");
      alert("打开模板失败：" + reason);
    }
  };

  $("btnPdfSide").onclick = async function () {
    if (window.labelApp && window.labelApp.openPdf) {
      var r = await window.labelApp.openPdf();
      if (r.canceled) return;
      if (r.error) return alert("导入 PDF 失败：" + r.error);
      var name = (r.filePath || "标签.pdf").split(/[\\/]/).pop();
      return openPdfCropModal(b64ToUint8(r.base64), name);
    }
    var input = $("fileFallback");
    input.accept = ".pdf"; input.value = "";
    var file = await new Promise(function (resolve) {
      input.onchange = function () { resolve(input.files[0] || null); };
      input.click();
    });
    if (!file) return;
    openPdfCropModal(new Uint8Array(await file.arrayBuffer()), file.name);
  };

  /* ================= 批量数据（Excel / CSV / GBK / 粘贴） ================= */
  var currentWorkbook = null;

  function setData(cols, rows, sourceName) {
    dataCols = cols;
    dataRows = rows;
    rowChecked = rows.map(function () { return true; });
    currentRow = 0;
    refreshDataInfo._src = sourceName || "数据";
    renderFieldsBar();
    renderDataTable();
    render();
    refreshDataInfo(sourceName);
    status("批量数据已载入 " + rows.length + " 行（" + refreshDataInfo._src + "）");
  }

  function refreshDataInfo(sourceName) {
    var prefix = refreshDataInfo._src = sourceName || refreshDataInfo._src || "数据";
    if (!dataRows.length) {
      $("dataInfo").innerHTML = "尚未载入数据。载入后画布按当前行预览，打印时逐行批量打印。";
      return;
    }
    var checkedCount = 0, totalLabels = 0, badQtyRows = [], cappedQtyRows = [];
    dataRows.forEach(function (r, i) {
      if (!rowChecked[i]) return;
      checkedCount++;
      var qInfo = C.inspectQty(r);
      totalLabels += qInfo.qty;
      if (qInfo.invalid) badQtyRows.push(i + 1);
      if (qInfo.capped) cappedQtyRows.push(i + 1);
    });
    var unbound = C.findUnboundPlaceholders(doc.elements, dataCols);
    var msg = esc(prefix) + "：共 " + dataRows.length + " 行（已选 " + checkedCount + " 行，共 " + totalLabels + " 张）。";
    if (totalLabels > C.MAX_BATCH_LABELS) {
      msg += ' <span class="error-text">⚠ 超出单次上限 ' + C.MAX_BATCH_LABELS + " 张，请减少勾选行后分批打印</span>";
    }
    if (unbound.length) {
      msg += ' <span class="warn-text">⚠ 模板占位符 {' + unbound.map(esc).join("}、{") + "} 未匹配到列名</span>";
    }
    if (badQtyRows.length) {
      msg += ' <span class="warn-text">⚠ 第 ' + badQtyRows.slice(0, 3).join("/") + " 行数量异常</span>";
    }
    if (cappedQtyRows.length) {
      msg += ' <span class="warn-text">⚠ 第 ' + cappedQtyRows.slice(0, 3).join("/") + " 行数量超过单行上限 " + C.MAX_ROW_QTY + "</span>";
    }
    $("dataInfo").innerHTML = msg;
  }

  function renderFieldsBar() {
    var bar = $("dataFieldsBar");
    if (!dataCols.length) { bar.hidden = true; bar.innerHTML = ""; return; }
    bar.hidden = false;
    bar.innerHTML = '<span class="hint">点击插入字段：</span>';
    dataCols.forEach(function (col) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "field-chip";
      btn.textContent = "{" + col + "}";
      btn.onclick = function () {
        var token = "{" + col + "}";
        var el = selected();
        if (el && el.type !== "image" && el.type !== "shape") {
          pushHistory();
          var ta = $("elText");
          var start = ta.selectionStart || 0, end = ta.selectionEnd || 0;
          var val = el.text || "";
          if (document.activeElement === ta || start !== end) {
            el.text = val.slice(0, start) + token + val.slice(end);
          } else {
            el.text = token;
          }
          render();
          status("已将 " + token + " 绑定到当前元素");
        } else {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(token).catch(function () {});
          }
          status("已复制字段占位符 " + token + "，先选中文本/条码元素即可插入");
        }
      };
      bar.appendChild(btn);
    });
  }

  function renderDataTable() {
    var wrap = $("dataTableWrap");
    if (!dataRows.length) {
      wrap.innerHTML = "";
      $("rowLabel").textContent = "-";
      return;
    }
    var allChecked = rowChecked.every(Boolean);
    var html = '<table><tr><th><input type="checkbox" id="chkAllRows"' + (allChecked ? " checked" : "") + "></th><th>#</th>" +
      dataCols.map(function (c) { return "<th>" + esc(c) + "</th>"; }).join("") + "</tr>";
    dataRows.forEach(function (r, i) {
      var cls = (i === currentRow ? "current" : "") + (!rowChecked[i] ? " unchecked" : "");
      html += '<tr data-row="' + i + '"' + (cls ? ' class="' + cls.trim() + '"' : "") + ">" +
        '<td><input type="checkbox" class="row-chk" data-idx="' + i + '"' + (rowChecked[i] ? " checked" : "") + "></td>" +
        "<td>" + (i + 1) + "</td>" +
        dataCols.map(function (c) { return "<td>" + esc(r[c] != null ? r[c] : "") + "</td>"; }).join("") + "</tr>";
    });
    wrap.innerHTML = html + "</table>";

    var chkAll = $("chkAllRows");
    if (chkAll) {
      chkAll.onchange = function () {
        var val = chkAll.checked;
        rowChecked = dataRows.map(function () { return val; });
        renderDataTable();
        refreshDataInfo();
      };
    }
    wrap.querySelectorAll(".row-chk").forEach(function (chk) {
      chk.onclick = function (ev) { ev.stopPropagation(); };
      chk.onchange = function () {
        rowChecked[+chk.dataset.idx] = chk.checked;
        renderDataTable();
        refreshDataInfo();
      };
    });
    wrap.querySelectorAll("tr[data-row]").forEach(function (tr) {
      tr.onclick = function () {
        currentRow = +tr.dataset.row;
        renderDataTable();
        render();
      };
    });
    $("rowLabel").textContent = "第 " + (currentRow + 1) + " / " + dataRows.length + " 行";
  }

  $("btnPrevRow").onclick = function () { if (currentRow > 0) { currentRow--; renderDataTable(); render(); } };
  $("btnNextRow").onclick = function () { if (currentRow < dataRows.length - 1) { currentRow++; renderDataTable(); render(); } };
  $("btnToggleAllRows").onclick = function () {
    if (!dataRows.length) return;
    var next = !rowChecked.every(Boolean);
    rowChecked = dataRows.map(function () { return next; });
    renderDataTable();
    refreshDataInfo();
  };
  $("btnClearData").onclick = function () {
    dataRows = []; dataCols = []; rowChecked = []; currentRow = 0;
    currentWorkbook = null;
    $("sheetSwitchWrap").hidden = true;
    $("sheetSelect").innerHTML = "";
    refreshDataInfo._src = "";
    renderFieldsBar();
    $("dataInfo").textContent = "尚未载入数据。载入后画布按当前行预览，打印时逐行批量打印。";
    renderDataTable();
    render();
    status("批量数据已清除");
  };
  $("btnSampleData").onclick = function () {
    currentWorkbook = null;
    $("sheetSwitchWrap").hidden = true;
    $("sheetSelect").innerHTML = "";
    $("dataText").value = "FNSKU\t产品名\t数量\n" +
      'X000EXAMPLE\tNew - Example Corner Plant Stand 27" Tall, Black Metal\t10\n' +
      "X005ABC123\tNew - Example Flag Pole Bracket, Black\t5";
    parsePasted();
  };

  function parsePasted() {
    currentWorkbook = null;
    $("sheetSwitchWrap").hidden = true;
    $("sheetSelect").innerHTML = "";
    var res = C.parsePastedData($("dataText").value);
    if (res.error) return alert(res.error);
    setData(res.cols, res.rows, "粘贴数据");
  }
  $("btnParseData").onclick = parsePasted;

  function loadSheetFromWorkbook(sheetName) {
    if (!currentWorkbook) return;
    var wb = currentWorkbook.wb;
    var ws = wb.Sheets[sheetName];
    var aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
    aoa = aoa.filter(function (r) { return r.some(function (c) { return String(c).trim(); }); });
    if (aoa.length < 2) return alert("工作表「" + sheetName + "」没有数据行（第一行列名，下面是数据）");
    var rawCols = aoa[0].map(function (c) { return String(c).trim(); });
    var cols = [], used = {};
    rawCols.forEach(function (c, idx) {
      var nm = c || ("列" + (idx + 1));
      if (used[nm]) { var n = 2; while (used[nm + "_" + n]) n++; nm += "_" + n; }
      used[nm] = true;
      cols.push(nm);
    });
    var rows = aoa.slice(1).map(function (r) {
      var row = {};
      cols.forEach(function (c, i) { row[c] = r[i] != null ? String(r[i]).trim() : ""; });
      return row;
    });
    currentWorkbook.activeSheet = sheetName;
    var label = wb.SheetNames.length > 1
      ? (currentWorkbook.name + " [工作表: " + sheetName + " / 共" + wb.SheetNames.length + "个]")
      : currentWorkbook.name;
    setData(cols, rows, label);
  }

  $("sheetSelect").addEventListener("change", function () {
    if (!currentWorkbook || !this.value) return;
    loadSheetFromWorkbook(this.value);
  });

  function loadDataBuffer(buf, name) {
    var ext = (name.split(".").pop() || "").toLowerCase();
    if (ext === "csv" || ext === "txt") {
      currentWorkbook = null;
      $("sheetSwitchWrap").hidden = true;
      $("sheetSelect").innerHTML = "";
      var decoded = C.decodeTextBuffer(buf);
      var parsed = C.parsePastedData(decoded);
      if (parsed.error) return alert(parsed.error);
      $("dataText").value = decoded;
      setData(parsed.cols, parsed.rows, name);
      return;
    }
    var wb = XLSX.read(buf, { type: "array", raw: false });
    if (!wb.SheetNames || !wb.SheetNames.length) return alert("Excel 文件中没有工作表");
    var firstNonEmpty = wb.SheetNames.find(function (sn) {
      var ws0 = wb.Sheets[sn];
      var a = XLSX.utils.sheet_to_json(ws0, { header: 1, defval: "" });
      return a.some(function (r) { return r.some(function (c) { return String(c).trim(); }); });
    }) || wb.SheetNames[0];

    currentWorkbook = { wb: wb, name: name, activeSheet: firstNonEmpty };
    var sel = $("sheetSelect");
    sel.innerHTML = "";
    wb.SheetNames.forEach(function (sn) {
      var opt = document.createElement("option");
      opt.value = sn;
      opt.textContent = sn;
      sel.appendChild(opt);
    });
    sel.value = firstNonEmpty;
    $("sheetSwitchWrap").hidden = wb.SheetNames.length <= 1;
    loadSheetFromWorkbook(firstNonEmpty);
  }

  $("btnOpenData").onclick = async function () {
    var buf = null, name = "";
    if (window.labelApp && window.labelApp.isElectron) {
      var r = await window.labelApp.openDataFile();
      if (r.canceled) return;
      if (r.error) return alert("读取文件失败：" + r.error);
      name = r.filePath.split(/[\\/]/).pop();
      buf = Uint8Array.from(atob(r.base64), function (c) { return c.charCodeAt(0); });
    } else {
      var input = $("fileFallback");
      input.accept = ".xlsx,.xls,.csv,.txt"; input.value = "";
      var file = await new Promise(function (resolve) {
        input.onchange = function () { resolve(input.files[0] || null); };
        input.click();
      });
      if (!file) return;
      name = file.name;
      buf = new Uint8Array(await file.arrayBuffer());
    }
    try {
      loadDataBuffer(buf, name);
    } catch (e) { alert("读取失败：" + e.message); }
  };

  /* ================= 拖拽文件导入 ================= */
  window.addEventListener("dragover", function (ev) {
    ev.preventDefault();
    $("labelCanvas").classList.add("drag-over");
  });
  window.addEventListener("dragleave", function (ev) {
    if (!ev.relatedTarget) $("labelCanvas").classList.remove("drag-over");
  });
  window.addEventListener("drop", function (ev) {
    ev.preventDefault();
    $("labelCanvas").classList.remove("drag-over");
    var file = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
    if (!file) return;
    var name = file.name || "";
    var ext = name.split(".").pop().toLowerCase();
    if (ext === "json") {
      file.text().then(function (txt) {
        try { loadTemplateContent(txt); } catch (e) {
          var reason = e instanceof SyntaxError ? "JSON 语法格式错误" : (e && e.message ? e.message : "无效的标签模板 JSON");
          alert("打开模板失败：" + reason);
        }
      });
    } else if (["xlsx", "xls", "csv", "txt"].indexOf(ext) >= 0) {
      file.arrayBuffer().then(function (ab) {
        try {
          loadDataBuffer(new Uint8Array(ab), name);
          $("excelDrawer").hidden = false;
          setTimeout(drawRulers, 20);
        } catch (err) { alert("读取数据失败：" + err.message); }
      });
    } else if (ext === "pdf") {
      file.arrayBuffer().then(function (ab) {
        openPdfCropModal(new Uint8Array(ab), name);
      });
    } else if (ext === "ddl" || ext === "dlabel") {
      file.arrayBuffer().then(function (ab) {
        try {
          loadDLabelBuffer(new Uint8Array(ab), name);
        } catch (err) { alert("打开 DLabel 模板失败：" + err.message); }
      });
    } else if (["png", "jpg", "jpeg", "gif", "bmp", "webp", "svg"].indexOf(ext) >= 0) {
      var reader = new FileReader();
      reader.onload = function () { addImageDataUrl(reader.result, name); };
      reader.readAsDataURL(file);
    } else {
      status("不支持拖入该文件类型：" + name);
    }
  });

  /* ================= 打印机选择 ================= */
  var printers = [];
  function selectedPrinter() { var s = $("printerSelect"); return s && s.value ? s.value : ""; }
  function pickPrinter(list, saved) {
    return list.find(function (p) { return p.name === saved; }) ||
      list.find(function (p) { return /GK888t/i.test(p.name); }) ||
      list.find(function (p) { return /ZDesigner|Zebra|斑马/i.test(p.name); }) ||
      list.find(function (p) { return p.isDefault; }) || list[0] || null;
  }

  async function loadPrinters() {
    var sel = $("printerSelect");
    if (!window.labelApp || !window.labelApp.isElectron || !window.labelApp.listPrinters) {
      sel.innerHTML = '<option value="">（浏览器版：用排版预览/系统打印）</option>';
      sel.disabled = true;
      $("printerHint").textContent = "当前是浏览器版，不能直打；桌面版可在此选斑马打印机直接打印。";
      return;
    }
    try {
      printers = await window.labelApp.listPrinters();
    } catch (_e) { printers = []; }
    sel.innerHTML = "";
    if (!printers.length) {
      sel.innerHTML = '<option value="">（未找到打印机，检查驱动/连线后刷新）</option>';
      $("printerHint").textContent = "没找到系统打印机。装好斑马驱动、开机连线后点「刷新打印机」。";
      return;
    }
    printers.forEach(function (p) {
      var opt = document.createElement("option");
      opt.value = p.name;
      opt.textContent = p.displayName + (p.isDefault ? "（系统默认）" : "");
      sel.appendChild(opt);
    });
    var saved = null;
    try { saved = localStorage.getItem("labelEditorPrinter"); } catch (_e) {}
    var pick = pickPrinter(printers, saved);
    sel.value = pick.name;
    $("printerHint").textContent = "已选：" + pick.name + "。点「直接打印」不弹对话框，纸张按标签总宽高自动设置。";
  }

  $("printerSelect").addEventListener("change", function () {
    try { localStorage.setItem("labelEditorPrinter", this.value); } catch (_e) {}
    $("printerHint").textContent = "已选：" + this.value + "。点「直接打印」不弹对话框，纸张按标签总宽高自动设置。";
    status("打印机已切换为 " + this.value);
  });
  $("btnRefreshPrinters").onclick = async function () {
    await loadPrinters();
    status(printers.length ? "找到 " + printers.length + " 台打印机，已选 " + selectedPrinter() : "未找到打印机，检查驱动/连线");
  };
  $("btnPrintDirect").onclick = function () { printLabels(false, "silent"); };

  /* ================= 打印构建与排版预览 ================= */
  function printLabelHTML(row, scaleMmToPx) {
    var L = doc.label;
    var unit = scaleMmToPx ? "px" : "mm";
    var k = scaleMmToPx || 1;
    var inner = doc.elements.filter(function (el) { return el.visible !== false; }).map(function (el) {
      return '<div class="el el-' + el.type + '" style="left:' + (el.x * k) + unit + ";top:" + (el.y * k) + unit +
        ";width:" + (el.w * k) + unit + ";height:" + (el.h * k) + unit + '">' +
        elInnerHTML(el, row, scaleMmToPx) + "</div>";
    }).join("");
    return '<div class="print-label" style="width:' + (L.w * k) + unit + ";height:" + (L.h * k) + unit + '">' + inner + "</div>";
  }

  var isPrinting = false;

  function buildPrintJob(batch) {
    var L = doc.label;
    var cols = Math.max(1, parseInt(L.cols, 10) || 1);
    var copies = clamp(parseInt(L.copies, 10) || 1, 1, 999);
    var labels = [];
    var rowEntries = [];
    if (batch) {
      if (!dataRows.length) { alert("请先载入批量数据"); return null; }
      var totalCount = 0;
      for (var idx = 0; idx < dataRows.length; idx++) {
        if (!rowChecked[idx]) continue;
        var row = dataRows[idx];
        var q = qtyOf(row);
        if (q <= 0) continue;
        totalCount += q;
        if (totalCount > C.MAX_BATCH_LABELS) {
          alert("单次批量打印上限为 " + C.MAX_BATCH_LABELS + " 张（当前勾选已超过上限），请取消勾选部分行后分批打印。");
          return null;
        }
        rowEntries.push({ rowNum: idx + 1, row: row });
        for (var i = 0; i < q; i++) labels.push(row);
      }
      if (!labels.length) { alert("没有可打印的标签（请检查已勾选行或「数量」列是否均为 0）"); return null; }
    } else if (dataRows.length) {
      var cur = currentRowObj();
      rowEntries.push({ rowNum: currentRow + 1, row: cur });
      for (var k = 0; k < copies; k++) labels.push(cur);
    } else {
      rowEntries.push({ rowNum: null, row: null });
      for (var j = 0; j < copies; j++) labels.push(null);
    }

    var validation = C.validatePrintElements(doc.elements, rowEntries, dataRows.length ? dataCols : null, { printerDpi: L.printerDpi || 203 });
    var pages = [];
    for (var r = 0; r < labels.length; r += cols) {
      pages.push(labels.slice(r, r + cols));
    }
    var totalW = totalWidth();
    var rowH = r2(L.h + L.rowGap);
    return { batch: !!batch, labels: labels, pages: pages, totalW: totalW, rowH: rowH, validation: validation };
  }

  function formatPrintBlockMsg(check) {
    var lines = check.errors.slice(0, 4).map(function (err) {
      if (err.kind === "placeholder") {
        return "占位符 " + err.text + "：" + err.error;
      }
      var prefix = err.rowNum != null ? ("第 " + err.rowNum + " 行 ") : "";
      var kindName = err.kind === "qrcode" ? "二维码" : "条码";
      var content = err.text ? ("「" + err.text.slice(0, 30) + "」") : "（空）";
      return prefix + kindName + content + "：" + err.error;
    });
    if (check.errors.length > 4) lines.push("……另有 " + (check.errors.length - 4) + " 处错误");
    return "打印前校验未通过，已拦截打印，请修正后再试：\n" + lines.join("\n");
  }

  function populatePrintDOM(job) {
    var L = doc.label;
    /* 减 0.05mm 防止 Chromium 亚像素向上取整溢出产生空白页 */
    var safeRowH = Math.max(1, r2(job.rowH - 0.05));
    var html = "";
    job.pages.forEach(function (pageLabels) {
      html += '<div class="print-row" style="width:' + job.totalW + "mm;height:" + safeRowH + 'mm">';
      for (var c = 0; c < pageLabels.length; c++) {
        var leftMm = r2(c * (L.w + L.colGap) + L.offsetX);
        html += '<div style="position:absolute;left:' + leftMm + "mm;top:" + L.offsetY + 'mm">' +
          printLabelHTML(pageLabels[c], null) + "</div>";
      }
      html += "</div>";
    });
    $("printRoot").innerHTML = html;
    $("pageStyle").textContent = "@page { size: " + job.totalW + "mm " + job.rowH + "mm; margin: 0; }";
  }

  function clearPrintDOM() {
    $("printRoot").innerHTML = "";
  }

  window.addEventListener("afterprint", function () {
    clearPrintDOM();
    isPrinting = false;
  });

  function svgToImage(svgStr, wPx, hPx) {
    var s = String(svgStr || "");
    if (s.indexOf("xmlns=") < 0) s = s.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ');
    s = s.replace("<svg ", '<svg width="' + Math.max(1, Math.round(wPx)) + '" height="' + Math.max(1, Math.round(hPx)) + '" ');
    return loadImageEl("data:image/svg+xml;charset=utf-8," + encodeURIComponent(s));
  }

  async function renderJobPageToZpl(pageLabels, totalWmm, rowHmm, dpi, copies) {
    var L = doc.label;
    var pxW = Math.max(2, Math.round(totalWmm / 25.4 * dpi));
    var pxH = Math.max(1, Math.round(rowHmm / 25.4 * dpi));
    var mmToPx = dpi / 25.4;
    var ptToPx = dpi / 72;
    var cv = document.createElement("canvas");
    cv.width = pxW;
    cv.height = pxH;
    var ctx = cv.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, pxW, pxH);

    for (var c = 0; c < pageLabels.length; c++) {
      var row = pageLabels[c];
      var cellX = (c * (L.w + L.colGap) + L.offsetX) * mmToPx;
      var cellY = L.offsetY * mmToPx;
      ctx.save();
      ctx.beginPath();
      ctx.rect(cellX, cellY, L.w * mmToPx, L.h * mmToPx);
      ctx.clip();
      ctx.translate(cellX, cellY);

      for (var i = 0; i < doc.elements.length; i++) {
        var el = doc.elements[i];
        if (!el || el.visible === false) continue;
        var text = bindText(el.text, row);
        var rot = ((el.rotate || 0) % 360 + 360) % 360;
        var effW = (rot === 90 || rot === 270) ? el.h : el.w;
        var effH = (rot === 90 || rot === 270) ? el.w : el.h;
        var boxW = effW * mmToPx;
        var boxH = effH * mmToPx;

        ctx.save();
        ctx.translate((el.x + el.w / 2) * mmToPx, (el.y + el.h / 2) * mmToPx);
        if (rot) ctx.rotate(rot * Math.PI / 180);
        ctx.translate(-boxW / 2, -boxH / 2);
        ctx.beginPath();
        ctx.rect(0, 0, boxW, boxH);
        ctx.clip();

        if (el.type === "text") {
          var fitEl = Object.assign({}, el, { w: effW, h: effH });
          var fit = el.autoFit ? C.fitText(fitEl, text, measureTextMm) : { size: el.fontSize, scaleX: 1, text: text };
          if (el.invert) {
            ctx.fillStyle = "#000";
            ctx.fillRect(0, 0, boxW, boxH);
            ctx.fillStyle = "#fff";
          } else {
            ctx.fillStyle = "#000";
          }
          var fontPx = fit.size * ptToPx;
          ctx.font = (el.bold ? "700 " : "400 ") + fontPx + "px " + fontFamilyOf(el);
          ctx.textBaseline = "alphabetic";
          var lines = String(fit.text).split("\n");
          var lineH = fontPx * (el.autoFit ? 1.05 : 1.12);
          var totalTH = lines.length * lineH;
          var startY = el.valign === "top" ? fontPx * 0.85 : el.valign === "bottom" ? (boxH - totalTH + fontPx * 0.85) : ((boxH - totalTH) / 2 + fontPx * 0.85);
          var anchorX = el.align === "left" ? 0.25 * mmToPx : el.align === "right" ? (boxW - 0.25 * mmToPx) : boxW / 2;
          ctx.textAlign = el.align === "left" ? "left" : el.align === "right" ? "right" : "center";
          for (var li = 0; li < lines.length; li++) {
            ctx.save();
            ctx.translate(anchorX, startY + li * lineH);
            if (fit.scaleX !== 1) ctx.scale(fit.scaleX, 1);
            ctx.fillText(lines[li], 0, 0);
            ctx.restore();
          }
        } else if (el.type === "barcode") {
          var bInfo = C.barcodeRenderInfo(text, el.barcodeType);
          if (bInfo.svg) {
            var bcFontPx = el.showText ? clamp(el.fontSize || 11, 4, 72) * ptToPx : 0;
            var bcTextH = el.showText ? bcFontPx * 1.18 : 0;
            var svgH = Math.max(2, boxH - bcTextH);
            var bImg = await svgToImage(bInfo.svg, boxW, svgH);
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(bImg, 0, 0, boxW, svgH);
            if (el.showText) {
              ctx.fillStyle = "#000";
              ctx.font = (el.bold ? "700 " : "400 ") + bcFontPx + "px " + fontFamilyOf(el);
              ctx.textAlign = "center";
              ctx.textBaseline = "alphabetic";
              ctx.fillText(bInfo.displayText || text, boxW / 2, svgH + bcFontPx * 0.92);
            }
          }
        } else if (el.type === "qrcode") {
          var qInfo = C.qrRenderInfo(text, el.qrEcc);
          if (qInfo.svg) {
            var qSize = Math.min(boxW, boxH);
            var qImg = await svgToImage(qInfo.svg, qSize, qSize);
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(qImg, (boxW - qSize) / 2, (boxH - qSize) / 2, qSize, qSize);
          }
        } else if (el.type === "image") {
          var imgSrc = (row && el.srcKey && row[el.srcKey]) ? row[el.srcKey] : el.src;
          if (imgSrc) {
            var im = await loadImageEl(imgSrc);
            var iw = im.naturalWidth || im.width || 1, ih = im.naturalHeight || im.height || 1;
            ctx.imageSmoothingEnabled = !el.crisp;
            if (el.imageFit === "stretch") {
              ctx.drawImage(im, 0, 0, boxW, boxH);
            } else {
              var scFit = el.imageFit === "cover" ? Math.max(boxW / iw, boxH / ih) : Math.min(boxW / iw, boxH / ih);
              var dw = iw * scFit, dh = ih * scFit;
              ctx.drawImage(im, (boxW - dw) / 2, (boxH - dh) / 2, dw, dh);
            }
          }
        } else if (el.type === "shape") {
          var swPx = Math.max(1, (el.strokeWidth != null ? el.strokeWidth : 0.4) * mmToPx);
          ctx.strokeStyle = "#000";
          ctx.fillStyle = "#000";
          ctx.lineWidth = swPx;
          if (el.shape === "line") {
            ctx.beginPath(); ctx.moveTo(0, swPx / 2); ctx.lineTo(boxW, swPx / 2); ctx.stroke();
          } else if (el.shape === "vline") {
            ctx.beginPath(); ctx.moveTo(swPx / 2, 0); ctx.lineTo(swPx / 2, boxH); ctx.stroke();
          } else if (el.shape === "ellipse") {
            ctx.beginPath();
            ctx.ellipse(boxW / 2, boxH / 2, Math.max(0.5, boxW / 2 - swPx / 2), Math.max(0.5, boxH / 2 - swPx / 2), 0, 0, Math.PI * 2);
            if (el.fill === "solid") ctx.fill(); else ctx.stroke();
          } else if (el.shape === "round") {
            var rad = Math.min(1.5 * mmToPx, boxW / 2, boxH / 2);
            ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect(swPx / 2, swPx / 2, Math.max(1, boxW - swPx), Math.max(1, boxH - swPx), rad);
            else ctx.rect(swPx / 2, swPx / 2, Math.max(1, boxW - swPx), Math.max(1, boxH - swPx));
            if (el.fill === "solid") ctx.fill(); else ctx.stroke();
          } else {
            if (el.fill === "solid") ctx.fillRect(0, 0, boxW, boxH);
            else ctx.strokeRect(swPx / 2, swPx / 2, Math.max(1, boxW - swPx), Math.max(1, boxH - swPx));
          }
        } else if (el.type === "table") {
          var twPx = Math.max(1, (el.strokeWidth != null ? el.strokeWidth : 0.3) * mmToPx);
          var tRows = text.split(/\n/).map(function (ln) { return ln.split("|"); });
          var rCount = Math.max(1, tRows.length);
          var cCount = Math.max(1, Math.max.apply(null, tRows.map(function (r) { return r.length; })));
          var cw = boxW / cCount, ch = boxH / rCount;
          var tFontPx = el.fontSize * ptToPx;
          ctx.strokeStyle = "#000"; ctx.fillStyle = "#000"; ctx.lineWidth = twPx;
          ctx.font = (el.bold ? "700 " : "400 ") + tFontPx + "px " + fontFamilyOf(el);
          ctx.textBaseline = "middle";
          ctx.textAlign = el.align === "left" ? "left" : el.align === "right" ? "right" : "center";
          for (var ri = 0; ri < rCount; ri++) {
            for (var ci = 0; ci < cCount; ci++) {
              ctx.strokeRect(ci * cw, ri * ch, cw, ch);
              var cellTxt = (tRows[ri] && tRows[ri][ci] != null) ? tRows[ri][ci].trim() : "";
              if (cellTxt) {
                var tx = el.align === "left" ? (ci * cw + 0.8 * mmToPx) : el.align === "right" ? ((ci + 1) * cw - 0.8 * mmToPx) : (ci + 0.5) * cw;
                ctx.fillText(cellTxt, tx, (ri + 0.5) * ch, Math.max(1, cw - 1.6 * mmToPx));
              }
            }
          }
        }
        ctx.restore();
      }
      ctx.restore();
    }

    var imgData = ctx.getImageData(0, 0, pxW, pxH);
    return C.buildZplFromRGBA(imgData.data, pxW, pxH, { threshold: 150, copies: copies || 1 });
  }

  async function exportZPL(batch, opts) {
    var job = buildPrintJob(batch);
    if (!job) return null;
    if (!job.validation.ok) {
      var blockMsg = formatPrintBlockMsg(job.validation);
      status("已拦截导出 ZPL：存在无效条码/二维码或过窄不可读条码");
      alert(blockMsg);
      return { success: false, blocked: true, failureReason: blockMsg };
    }

    var dpi = doc.label.printerDpi === 300 ? 300 : 203;
    status("正在生成 " + dpi + " DPI 纯黑白 ^GFA ZPL 指令…");

    var groups = [];
    for (var i = 0; i < job.pages.length; i++) {
      var key = JSON.stringify(job.pages[i]);
      if (groups.length && groups[groups.length - 1].key === key && groups[groups.length - 1].copies < 999) {
        groups[groups.length - 1].copies++;
      } else {
        groups.push({ key: key, pageLabels: job.pages[i], copies: 1 });
      }
    }

    var blocks = [];
    for (var g = 0; g < groups.length; g++) {
      blocks.push(await renderJobPageToZpl(groups[g].pageLabels, job.totalW, job.rowH, dpi, groups[g].copies));
    }
    var fullZpl = blocks.join("");

    if (opts && opts.dryRun) {
      return { success: true, zpl: fullZpl, pageBlocks: groups.length, totalLabels: job.labels.length, dpi: dpi };
    }

    var defName = "标签_" + job.totalW + "x" + job.rowH + "mm_" + dpi + "dpi.zpl";
    if (window.labelApp && window.labelApp.isElectron && window.labelApp.saveZPL) {
      var r = await window.labelApp.saveZPL(fullZpl, defName);
      if (r.error) return alert("导出 ZPL 失败：" + r.error);
      if (!r.canceled) status("已导出 ZPL（" + dpi + " DPI）：" + r.filePath);
      return r;
    }
    var a = document.createElement("a");
    var url = URL.createObjectURL(new Blob([fullZpl], { type: "text/plain;charset=utf-8" }));
    a.href = url;
    a.download = defName;
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    status("已下载 ZPL 指令文件（" + dpi + " DPI）：" + defName);
    return { success: true, downloaded: defName, dpi: dpi };
  }

  /* 暴露 printLabels 供快捷调用与自动化验证 */
  async function printLabels(batch, mode) {
    if (isPrinting) {
      status("正在打印中，请等待当前打印任务完成");
      return null;
    }
    var job = buildPrintJob(batch);
    if (!job) return null;

    if (!job.validation.ok) {
      var blockMsg = formatPrintBlockMsg(job.validation);
      status("已拦截打印：存在无效条码/二维码或未匹配占位符");
      alert(blockMsg);
      return { success: false, blocked: true, failureReason: blockMsg };
    }

    if (job.labels.length > C.CONFIRM_BATCH_LABELS) {
      if (!confirm("本次共将输出 " + job.labels.length + " 张标签（" + job.pages.length + " 页），确认继续吗？")) {
        status("已取消大批量打印");
        return null;
      }
    }

    populatePrintDOM(job);

    var isElectron = !!(window.labelApp && window.labelApp.isElectron && window.labelApp.printSilent);
    var deviceName = selectedPrinter();
    var opts = {
      deviceName: deviceName,
      pageWidthMm: job.totalW,
      pageHeightMm: job.rowH,
      color: !!doc.label.color
    };

    if (mode !== "dialog" && mode !== "pdf" && isElectron && deviceName) {
      isPrinting = true;
      status("正在直接打印 " + job.labels.length + " 张（" + job.pages.length + " 页）到 " + deviceName + "（纸 " + job.totalW + "×" + job.rowH + "mm）…");
      try {
        var r = await window.labelApp.printSilent(opts);
        if (r.success) status("已发送 " + job.labels.length + " 张（" + job.pages.length + " 页）到 " + deviceName + "（纸 " + job.totalW + "×" + job.rowH + "mm）");
        else status("直打失败：" + (r.failureReason || "未知原因") + "。检查打印机开机/纸张，或打开「排版预览」使用系统对话框");
        return r;
      } finally {
        clearPrintDOM();
        isPrinting = false;
      }
    }

    if (mode === "pdf") {
      if (isElectron && window.labelApp.exportPDF) {
        isPrinting = true;
        status("正在导出 PDF（" + job.pages.length + " 页，" + job.totalW + "×" + job.rowH + "mm）…");
        try {
          var rp = await window.labelApp.exportPDF({
            defaultName: "标签_" + job.totalW + "x" + job.rowH + "mm.pdf",
            pageWidthMm: job.totalW,
            pageHeightMm: job.rowH
          });
          if (rp.error) status("导出 PDF 失败：" + rp.error);
          else if (!rp.canceled) status("PDF 已导出：" + rp.filePath);
          return rp;
        } finally {
          clearPrintDOM();
          isPrinting = false;
        }
      } else {
        alert("浏览器版请点击「系统打印对话框」，并在目标打印机中选择「另存为 PDF」。");
        clearPrintDOM();
        return null;
      }
    }

    if (mode !== "dialog" && isElectron && !deviceName) {
      status("未选打印机，先在右侧选斑马 GK888t；本次改用系统打印对话框");
    } else {
      status("打印 " + job.labels.length + " 张（" + job.pages.length + " 页），纸宽 " + job.totalW + "mm × 高 " + job.rowH + "mm");
    }
    if (isElectron) {
      isPrinting = true;
      try {
        var r2res = await window.labelApp.printDialog(opts);
        if (r2res.success) status("已通过系统对话框发送打印（纸 " + job.totalW + "×" + job.rowH + "mm）");
        else status("已取消系统打印或打印未完成" + (r2res.failureReason ? "：" + r2res.failureReason : ""));
        return r2res;
      } finally {
        clearPrintDOM();
        isPrinting = false;
      }
    }
    isPrinting = true;
    setTimeout(function () {
      try { window.print(); } finally { isPrinting = false; }
    }, 60);
    return { success: true };
  }

  /* ================= 排版预览弹窗 ================= */
  var previewState = null;

  function renderPreviewPage() {
    if (!previewState) return;
    var job = previewState.job;
    var idx = previewState.pageIdx;
    var L = doc.label;
    var vp = $("previewViewport");
    var maxW = Math.max(320, (vp.clientWidth || 760) - 48);
    var maxH = Math.max(220, (vp.clientHeight || 380) - 48);
    var scale = clamp(Math.min(maxW / job.totalW, maxH / job.rowH), 2, 12);

    var sheet = $("previewSheet");
    sheet.style.width = (job.totalW * scale) + "px";
    sheet.style.height = (job.rowH * scale) + "px";

    var pageLabels = job.pages[idx] || [];
    var html = "";
    for (var c = 0; c < pageLabels.length; c++) {
      var leftPx = (c * (L.w + L.colGap) + L.offsetX) * scale;
      var topPx = L.offsetY * scale;
      html += '<div class="preview-cell" style="left:' + leftPx + "px;top:" + topPx + "px;width:" + (L.w * scale) + "px;height:" + (L.h * scale) + 'px">' +
        printLabelHTML(pageLabels[c], scale) + "</div>";
    }
    sheet.innerHTML = html;
    $("previewPageLabel").textContent = "第 " + (idx + 1) + " / " + job.pages.length + " 页";
    $("btnPreviewPrev").disabled = idx <= 0;
    $("btnPreviewNext").disabled = idx >= job.pages.length - 1;
  }

  function openPrintPreview(batch) {
    var job = buildPrintJob(batch);
    if (!job) return;
    previewState = { job: job, pageIdx: 0 };
    var L = doc.label;
    var baseSummary = "纸张 " + job.totalW + "×" + job.rowH + "mm（" + L.cols + "排 · " + (L.printerDpi || 203) + "DPI）· 共 " + job.pages.length + " 页 / " + job.labels.length + " 张 · 偏移 X " + L.offsetX + " / Y " + L.offsetY + "mm";
    if (!job.validation.ok) {
      $("previewSummary").innerHTML = esc(baseSummary) + ' <span class="error-text">⚠ 有 ' + job.validation.errors.length + " 处校验错误（条码/二维码/占位符），打印已禁用</span>";
    } else {
      $("previewSummary").textContent = baseSummary;
    }
    $("btnPreviewPrint").disabled = !job.validation.ok;
    $("btnPreviewSystem").disabled = !job.validation.ok;
    $("btnPreviewPDF").disabled = !job.validation.ok;
    if ($("btnPreviewZPL")) $("btnPreviewZPL").disabled = !job.validation.ok;
    $("previewModal").hidden = false;
    setTimeout(renderPreviewPage, 10);
  }

  function closePreview() {
    $("previewModal").hidden = true;
    previewState = null;
  }

  $("btnClosePreview").onclick = closePreview;
  $("btnPreviewCancel").onclick = closePreview;
  $("btnPreviewPrev").onclick = function () { if (previewState && previewState.pageIdx > 0) { previewState.pageIdx--; renderPreviewPage(); } };
  $("btnPreviewNext").onclick = function () { if (previewState && previewState.pageIdx < previewState.job.pages.length - 1) { previewState.pageIdx++; renderPreviewPage(); } };
  $("btnPreviewPrint").onclick = function () { var b = previewState && previewState.job.batch; closePreview(); printLabels(b, "silent"); };
  $("btnPreviewSystem").onclick = function () { var b = previewState && previewState.job.batch; closePreview(); printLabels(b, "dialog"); };
  $("btnPreviewPDF").onclick = function () { var b = previewState && previewState.job.batch; closePreview(); printLabels(b, "pdf"); };
  if ($("btnPreviewZPL")) $("btnPreviewZPL").onclick = function () { var b = previewState && previewState.job.batch; closePreview(); exportZPL(b); };

  $("btnPrintBatch").onclick = function () { printLabels(true, "silent"); };
  $("btnPrintBatchDialog").onclick = function () { openPrintPreview(true); };

  /* ================= PDF 导入 / 交互裁剪 / 去白底 / 搜索删改 ================= */
  function b64ToUint8(b64) {
    var bin = atob(b64), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function InlineCMapFactory() {}
  InlineCMapFactory.prototype.fetch = function (params) {
    var name = params && params.name;
    var map = window.__PDF_CMAPS__ || {};
    var b64 = map[name];
    if (!b64) return Promise.reject(new Error("Missing CMap: " + name));
    return Promise.resolve({ cMapData: b64ToUint8(b64), compressionType: 1 });
  };

  function isPdfPageBatch() {
    return dataRows.length > 1 &&
      dataRows.every(function (r) { return !!(r && r._pdfImg); }) &&
      doc.elements.some(function (e) { return e.type === "image" && e.srcKey === "_pdfImg"; });
  }

  function loadImageEl(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error("图片加载失败")); };
      img.src = src;
    });
  }

  function stripCanvasWhiteBg(cv) {
    var ctx = cv.getContext("2d");
    var imgData = ctx.getImageData(0, 0, cv.width, cv.height);
    C.stripWhiteFromRGBA(imgData.data, cv.width, cv.height, { threshold: 240, mode: "edge" });
    ctx.putImageData(imgData, 0, 0);
    return cv;
  }

  async function stripWhiteFromDataUrl(src) {
    var img = await loadImageEl(src);
    var cv = document.createElement("canvas");
    cv.width = img.naturalWidth || img.width;
    cv.height = img.naturalHeight || img.height;
    var ctx = cv.getContext("2d");
    ctx.drawImage(img, 0, 0);
    stripCanvasWhiteBg(cv);
    return cv.toDataURL("image/png");
  }

  async function crispDataUrlForBox(src, wMm, hMm, targetDpi, threshold) {
    var thr = threshold != null ? clamp(Number(threshold) || 150, 40, 235) : 150;
    var img = await loadImageEl(src);
    var sw = img.naturalWidth || img.width || 100;
    var sh = img.naturalHeight || img.height || 100;
    var probe = document.createElement("canvas");
    probe.width = sw;
    probe.height = sh;
    var pctx = probe.getContext("2d");
    pctx.drawImage(img, 0, 0);
    var pd = pctx.getImageData(0, 0, sw, sh).data;
    var hasAlpha = false;
    for (var i = 3; i < pd.length; i += 4) {
      if (pd[i] < 245) { hasAlpha = true; break; }
    }
    var box = C.targetBitmapPx(wMm, hMm, targetDpi || 203, 4800);
    var fit = Math.min(box.w / Math.max(1, sw), box.h / Math.max(1, sh));
    var dw = Math.max(1, Math.round(sw * fit));
    var dh = Math.max(1, Math.round(sh * fit));
    var cv = document.createElement("canvas");
    cv.width = dw;
    cv.height = dh;
    var ctx = cv.getContext("2d");
    if (!hasAlpha) {
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, dw, dh);
    }
    ctx.drawImage(probe, 0, 0, dw, dh);
    var out = ctx.getImageData(0, 0, dw, dh);
    C.binarizeMonoRGBA(out.data, dw, dh, { threshold: thr, transparentBg: hasAlpha });
    ctx.putImageData(out, 0, 0);
    return cv.toDataURL("image/png");
  }

  function cropCanvasRegion(srcCanvas, norm, transparentBg, forceStripWhite) {
    var c = C.normalizeCropNorm(norm, 0.01);
    var sw = srcCanvas.width, sh = srcCanvas.height;
    var sx = Math.max(0, Math.round(c.x * sw));
    var sy = Math.max(0, Math.round(c.y * sh));
    var cw = Math.max(1, Math.min(sw - sx, Math.round(c.w * sw)));
    var ch = Math.max(1, Math.min(sh - sy, Math.round(c.h * sh)));
    var out = document.createElement("canvas");
    out.width = cw;
    out.height = ch;
    var ctx = out.getContext("2d");
    if (!transparentBg) {
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, cw, ch);
    }
    ctx.drawImage(srcCanvas, sx, sy, cw, ch, 0, 0, cw, ch);
    if (transparentBg && forceStripWhite) {
      stripCanvasWhiteBg(out);
    }
    return out;
  }

  function checkCornerOpaqueWhite(cv) {
    var ctx = cv.getContext("2d");
    var d = ctx.getImageData(0, 0, Math.min(4, cv.width), Math.min(4, cv.height)).data;
    return d[3] > 220 && d[0] >= 242 && d[1] >= 242 && d[2] >= 242;
  }

  async function renderPdfPageArtifacts(pdfDoc, pageNum, opts) {
    var page = await pdfDoc.getPage(pageNum);
    var ptToMm = 25.4 / 72;
    var vp1 = page.getViewport({ scale: 1 });
    var wMm = vp1.width * ptToMm;
    var hMm = vp1.height * ptToMm;
    var maxSidePx = (opts && opts.maxSidePx) || 4800;
    var reqScale = ((opts && opts.dpi) || 203) / 72;
    var scale = Math.min(reqScale, maxSidePx / Math.max(1, vp1.width, vp1.height));
    var vp = page.getViewport({ scale: scale });

    var cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.round(vp.width));
    cv.height = Math.max(1, Math.round(vp.height));
    var realCtx = cv.getContext("2d");
    var transparentBg = opts ? !!opts.transparentBg : true;
    if (!transparentBg) {
      realCtx.fillStyle = "#fff";
      realCtx.fillRect(0, 0, cv.width, cv.height);
    }
    var renderCtx = realCtx;
    if (opts && opts.hideText) {
      renderCtx = new Proxy(realCtx, {
        get: function (target, prop) {
          if (prop === "fillText" || prop === "strokeText") return function () {};
          var val = target[prop];
          return typeof val === "function" ? val.bind(target) : val;
        },
        set: function (target, prop, val) {
          target[prop] = val;
          return true;
        }
      });
    }
    await page.render({ canvasContext: renderCtx, viewport: vp, background: "rgba(0,0,0,0)" }).promise;

    if (transparentBg && checkCornerOpaqueWhite(cv)) {
      stripCanvasWhiteBg(cv);
    }
    if (opts && opts.crispMono) {
      var monoData = realCtx.getImageData(0, 0, cv.width, cv.height);
      C.binarizeMonoRGBA(monoData.data, cv.width, cv.height, { threshold: 150, transparentBg: transparentBg });
      realCtx.putImageData(monoData, 0, 0);
    }

    var items = [];
    if (opts && opts.extractText) {
      var tc = await page.getTextContent();
      var pxScale = cv.width / Math.max(1, wMm);
      var bgImgData = realCtx.getImageData(0, 0, cv.width, cv.height).data;
      function sampleDarkAt(xMm, yMm) {
        var px = Math.max(0, Math.min(cv.width - 1, Math.round(xMm * pxScale)));
        var py = Math.max(0, Math.min(cv.height - 1, Math.round(yMm * pxScale)));
        var o = (py * cv.width + px) * 4;
        return bgImgData[o + 3] > 128 && (bgImgData[o] + bgImgData[o + 1] + bgImgData[o + 2]) / 3 < 95;
      }
      tc.items.forEach(function (it) {
        if (!it || !it.str || !it.str.trim()) return;
        var tx = pdfjsLib.Util.transform(vp1.transform, it.transform);
        var fontH = Math.hypot(tx[2], tx[3]);
        var xMm = tx[4] * ptToMm;
        var yMm = (tx[5] - fontH * 0.85) * ptToMm;
        var wMmItem = Math.max(0.5, (it.width || 0) * ptToMm);
        var hMmItem = Math.max(1.5, Math.max(it.height || fontH, fontH) * ptToMm);
        var realFontName = "";
        try {
          if (page.commonObjs && page.commonObjs.has(it.fontName)) {
            realFontName = (page.commonObjs.get(it.fontName).name || "");
          }
        } catch (_e) {}
        var isBold = /bold|black|heavy/i.test(realFontName);
        var ff = /courier|mono|consolas/i.test(realFontName) ? "mono" : "sans";
        var cy = yMm + hMmItem * 0.5;
        var darkHits = [0.25, 0.5, 0.75].filter(function (f) { return sampleDarkAt(xMm + wMmItem * f, cy); }).length;
        items.push({
          str: it.str,
          xMm: r2(xMm),
          yMm: r2(yMm),
          wMm: r2(wMmItem),
          hMm: r2(hMmItem),
          fontPt: Math.max(4, Math.round(fontH * 0.9 * 10) / 10),
          bold: isBold,
          fontFamily: ff,
          color: darkHits >= 2 ? "#ffffff" : ""
        });
      });
    }

    return {
      pageNum: pageNum,
      wMm: r2(wMm),
      hMm: r2(hMm),
      canvas: cv,
      items: items
    };
  }

  var cropState = null;
  var cropDrag = null;
  var lastPdfImport = null;

  function updateCropBoxUI() {
    if (!cropState) return;
    var c = C.normalizeCropNorm(cropState.norm, 0.02);
    cropState.norm = c;
    var box = $("cropBox");
    box.style.left = (c.x * 100) + "%";
    box.style.top = (c.y * 100) + "%";
    box.style.width = (c.w * 100) + "%";
    box.style.height = (c.h * 100) + "%";
    if (cropState.mode === "pdf") {
      var mm = C.cropPhysicalMm(cropState.pageWmm, cropState.pageHmm, c);
      $("cropSizeLabel").textContent = "裁剪后：" + mm.w + " × " + mm.h + " mm";
    } else {
      var pw = Math.max(1, Math.round(cropState.fullW * c.w));
      var ph = Math.max(1, Math.round(cropState.fullH * c.h));
      var el = doc.elements.find(function (e) { return e.id === cropState.targetElId; });
      var mmTxt = el ? ("（约 " + r2(el.w * c.w) + " × " + r2(el.h * c.h) + " mm）") : "";
      $("cropSizeLabel").textContent = "选区：" + pw + " × " + ph + " px" + mmTxt;
    }
  }

  async function refreshCropPreview() {
    if (!cropState) return;
    var transparentBg = $("cropTransparentBg").checked;
    var dpiChoice = parseInt($("cropTargetDpi").value, 10) || 0;
    var crispMono = dpiChoice > 0;
    var pvCanvas = $("cropPreviewCanvas");
    var maxW = Math.max(360, ($("cropViewport").clientWidth || 780) - 64);
    var maxH = Math.max(240, ($("cropViewport").clientHeight || 420) - 48);

    if (cropState.mode === "pdf") {
      var art = await renderPdfPageArtifacts(cropState.pdfDoc, cropState.pageNum, {
        dpi: dpiChoice > 0 ? dpiChoice : 216,
        maxSidePx: 1400,
        hideText: false,
        transparentBg: transparentBg,
        extractText: false,
        crispMono: crispMono
      });
      cropState.pageWmm = art.wMm;
      cropState.pageHmm = art.hMm;
      cropState.previewSrcCanvas = art.canvas;
      var sc = Math.min(maxW / art.canvas.width, maxH / art.canvas.height, 1.5);
      var dw = Math.max(80, Math.round(art.canvas.width * sc));
      var dh = Math.max(60, Math.round(art.canvas.height * sc));
      pvCanvas.width = dw;
      pvCanvas.height = dh;
      var pvCtx = pvCanvas.getContext("2d");
      pvCtx.imageSmoothingEnabled = !crispMono;
      pvCtx.drawImage(art.canvas, 0, 0, dw, dh);
      $("cropModalMeta").textContent = cropState.fileName + " · 共 " + cropState.numPages + " 页 · 原尺寸 " + art.wMm + "×" + art.hMm + "mm";
      $("cropPageLabel").textContent = "第 " + cropState.pageNum + " / " + cropState.numPages + " 页";
      $("btnCropPrevPage").disabled = cropState.pageNum <= 1;
      $("btnCropNextPage").disabled = cropState.pageNum >= cropState.numPages;
    } else {
      var full = document.createElement("canvas");
      full.width = cropState.fullW;
      full.height = cropState.fullH;
      var fctx = full.getContext("2d");
      fctx.drawImage(cropState.imgEl, 0, 0);
      if (transparentBg) stripCanvasWhiteBg(full);
      if (crispMono) {
        var fData = fctx.getImageData(0, 0, full.width, full.height);
        C.binarizeMonoRGBA(fData.data, full.width, full.height, { threshold: 150, transparentBg: transparentBg });
        fctx.putImageData(fData, 0, 0);
      }
      cropState.previewSrcCanvas = full;
      var sc2 = Math.min(maxW / full.width, maxH / full.height, 2);
      var dw2 = Math.max(80, Math.round(full.width * sc2));
      var dh2 = Math.max(60, Math.round(full.height * sc2));
      pvCanvas.width = dw2;
      pvCanvas.height = dh2;
      var pvCtx2 = pvCanvas.getContext("2d");
      pvCtx2.imageSmoothingEnabled = !crispMono;
      pvCtx2.drawImage(full, 0, 0, dw2, dh2);
    }
    updateCropBoxUI();
  }

  async function openPdfCropModal(uint8Bytes, fileName, presetNorm) {
    if (!window.pdfjsLib) return alert("PDF 解析组件未加载，请检查 app/vendor/pdf.min.js");
    try {
      status("正在读取 PDF：" + (fileName || "标签.pdf") + "…");
      var copy = new Uint8Array(uint8Bytes);
      var pdfDoc = await pdfjsLib.getDocument({
        data: copy,
        CMapReaderFactory: InlineCMapFactory,
        disableWorker: true,
        disableFontFace: false,
        useSystemFonts: true,
        verbosity: 0
      }).promise;
      cropState = {
        mode: "pdf",
        fileName: fileName || "标签.pdf",
        pdfBytes: new Uint8Array(uint8Bytes),
        pdfDoc: pdfDoc,
        numPages: pdfDoc.numPages,
        pageNum: 1,
        pageWmm: 50,
        pageHmm: 30,
        norm: presetNorm ? Object.assign({}, presetNorm) : { x: 0, y: 0, w: 1, h: 1 }
      };
      $("cropModalTitle").textContent = "📑 PDF 标签导入与裁剪";
      $("pdfPageControls").hidden = pdfDoc.numPages <= 1;
      $("cropSplitTextWrap").hidden = false;
      $("cropSplitText").checked = true;
      $("cropKeepAspectWrap").hidden = true;
      $("cropPdfActions").hidden = false;
      $("cropImageActions").hidden = true;
      $("cropTransparentBg").checked = true;
      $("cropTargetDpi").value = String(doc.label.printerDpi === 300 ? 300 : 203);
      $("btnPdfApplyCanvas").textContent = pdfDoc.numPages > 1
        ? ("适配标签尺寸并批量导入（" + pdfDoc.numPages + " 页）")
        : "适配标签尺寸并导入";
      $("cropFootHint").textContent = pdfDoc.numPages > 1
        ? "提示：默认按 203 DPI 热敏点阵纯黑白锐化防糊；可先「✂️ 自动去白边」再批量导入"
        : "提示：默认按 203 DPI 热敏点阵锐化，拆出文字后支持修改、搜索与一键删除";
      $("cropModal").hidden = false;
      await refreshCropPreview();
      status("已打开 PDF 预览（共 " + pdfDoc.numPages + " 页），可裁剪或直接导入");
    } catch (err) {
      alert("打开 PDF 失败：" + (err && err.message ? err.message : String(err)));
      status("打开 PDF 失败");
    }
  }

  async function openImageCropModal(el) {
    if (!el || !el.src) return status("当前图片没有可裁剪内容");
    try {
      var imgEl = await loadImageEl(el.src);
      var w = imgEl.naturalWidth || imgEl.width || 100;
      var h = imgEl.naturalHeight || imgEl.height || 100;
      cropState = {
        mode: "image",
        targetElId: el.id,
        imgEl: imgEl,
        fullW: w,
        fullH: h,
        norm: { x: 0, y: 0, w: 1, h: 1 }
      };
      $("cropModalTitle").textContent = "✂️ 裁剪画布图片";
      $("cropModalMeta").textContent = "原图 " + w + "×" + h + " px · 画布元素 " + r2(el.w) + "×" + r2(el.h) + " mm";
      $("pdfPageControls").hidden = true;
      $("cropSplitTextWrap").hidden = true;
      $("cropKeepAspectWrap").hidden = false;
      $("cropSyncSize").checked = true;
      $("cropPdfActions").hidden = true;
      $("cropImageActions").hidden = false;
      $("cropTransparentBg").checked = false;
      $("cropTargetDpi").value = el.crisp ? "203" : "0";
      $("cropFootHint").textContent = "拖拽蓝色框或边角调整裁剪区，支持一键去白边、去白底与热敏点阵锐化";
      $("cropModal").hidden = false;
      await refreshCropPreview();
    } catch (err) {
      alert("加载图片失败：" + err.message);
    }
  }

  function closeCropModal() {
    $("cropModal").hidden = true;
    cropDrag = null;
    cropState = null;
  }

  $("btnCloseCrop").onclick = closeCropModal;
  $("btnCropCancel").onclick = closeCropModal;
  $("btnCropPrevPage").onclick = function () {
    if (cropState && cropState.mode === "pdf" && cropState.pageNum > 1) {
      cropState.pageNum--;
      refreshCropPreview();
    }
  };
  $("btnCropNextPage").onclick = function () {
    if (cropState && cropState.mode === "pdf" && cropState.pageNum < cropState.numPages) {
      cropState.pageNum++;
      refreshCropPreview();
    }
  };
  $("cropTransparentBg").onchange = function () { refreshCropPreview(); };
  $("cropTargetDpi").onchange = function () { refreshCropPreview(); };
  $("btnCropReset").onclick = function () {
    if (!cropState) return;
    cropState.norm = { x: 0, y: 0, w: 1, h: 1 };
    updateCropBoxUI();
  };
  $("btnCropAutoTrim").onclick = function () {
    if (!cropState || !cropState.previewSrcCanvas) return;
    var cv = cropState.previewSrcCanvas;
    var imgData = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data;
    var b = C.computeContentBounds(imgData, cv.width, cv.height, 245);
    if (b.empty) return status("未检测到非空白内容");
    cropState.norm = C.normalizeCropNorm({
      x: b.x / cv.width,
      y: b.y / cv.height,
      w: b.w / cv.width,
      h: b.h / cv.height
    }, 0.03);
    updateCropBoxUI();
    status("已自动框选内容区域（去除多余白边）");
  };

  $("cropStage").addEventListener("mousedown", function (ev) {
    if (!cropState) return;
    var stage = $("cropStage").getBoundingClientRect();
    if (!stage.width || !stage.height) return;
    var hEl = ev.target.closest("[data-crop-h]");
    var inBox = !!ev.target.closest("#cropBox");
    var px = clamp((ev.clientX - stage.left) / stage.width, 0, 1);
    var py = clamp((ev.clientY - stage.top) / stage.height, 0, 1);
    ev.preventDefault();
    cropDrag = {
      kind: hEl ? "resize" : (inBox ? "move" : "draw"),
      handle: hEl ? hEl.dataset.cropH : "",
      startNx: px,
      startNy: py,
      orig: Object.assign({}, cropState.norm),
      stageW: stage.width,
      stageH: stage.height
    };
  });

  window.addEventListener("mousemove", function (ev) {
    if (!cropDrag || !cropState) return;
    var stage = $("cropStage").getBoundingClientRect();
    var nx = clamp((ev.clientX - stage.left) / cropDrag.stageW, 0, 1);
    var ny = clamp((ev.clientY - stage.top) / cropDrag.stageH, 0, 1);
    var dx = nx - cropDrag.startNx, dy = ny - cropDrag.startNy;
    var o = cropDrag.orig, minS = 0.03;

    if (cropDrag.kind === "move") {
      cropState.norm = {
        x: clamp(o.x + dx, 0, 1 - o.w),
        y: clamp(o.y + dy, 0, 1 - o.h),
        w: o.w,
        h: o.h
      };
    } else if (cropDrag.kind === "draw") {
      var x1 = Math.min(cropDrag.startNx, nx), x2 = Math.max(cropDrag.startNx, nx);
      var y1 = Math.min(cropDrag.startNy, ny), y2 = Math.max(cropDrag.startNy, ny);
      cropState.norm = {
        x: x1, y: y1,
        w: Math.max(minS, x2 - x1),
        h: Math.max(minS, y2 - y1)
      };
    } else {
      var h = cropDrag.handle;
      var l = o.x, t = o.y, r = o.x + o.w, b = o.y + o.h;
      if (h.indexOf("w") >= 0) l = clamp(o.x + dx, 0, r - minS);
      if (h.indexOf("e") >= 0) r = clamp(o.x + o.w + dx, l + minS, 1);
      if (h.indexOf("n") >= 0) t = clamp(o.y + dy, 0, b - minS);
      if (h.indexOf("s") >= 0) b = clamp(o.y + o.h + dy, t + minS, 1);
      cropState.norm = { x: l, y: t, w: r - l, h: b - t };
    }
    updateCropBoxUI();
  });

  window.addEventListener("mouseup", function () {
    cropDrag = null;
  });

  async function finalizePdfImport(mode) {
    if (!cropState || cropState.mode !== "pdf") return;
    var pdfDoc = cropState.pdfDoc;
    var norm = C.normalizeCropNorm(cropState.norm, 0.02);
    var transparentBg = $("cropTransparentBg").checked;
    var splitText = $("cropSplitText").checked;
    var dpiChoice = parseInt($("cropTargetDpi").value, 10) || 0;
    var crispMono = dpiChoice > 0;
    var targetDpi = crispMono ? dpiChoice : 300;
    var fileName = cropState.fileName;
    var totalPages = pdfDoc.numPages;

    if (mode === "apply" && totalPages > 60) {
      if (!confirm("该 PDF 共 " + totalPages + " 页，单次最多导入前 60 页以保证响应速度，是否继续？")) return;
    }
    var count = mode === "overlay" ? 1 : Math.min(totalPages, 60);
    status("正在处理 PDF（共 " + count + " 页）…");

    var rendered = [];
    for (var i = 0; i < count; i++) {
      var pNum = mode === "overlay" ? cropState.pageNum : (i + 1);
      var art = await renderPdfPageArtifacts(pdfDoc, pNum, {
        dpi: targetDpi,
        maxSidePx: 4800,
        hideText: splitText,
        transparentBg: transparentBg,
        extractText: splitText,
        crispMono: crispMono
      });
      var croppedCv = cropCanvasRegion(art.canvas, norm, transparentBg, false);
      rendered.push({
        pageNum: pNum,
        wMm: art.wMm,
        hMm: art.hMm,
        croppedCv: croppedCv,
        bgDataUrl: croppedCv.toDataURL("image/png"),
        items: art.items
      });
    }

    var mm = C.cropPhysicalMm(rendered[0].wMm, rendered[0].hMm, norm);
    var decomp = splitText ? C.buildPdfElementsAndBatch(rendered, norm) : null;
    var hasText = !!(decomp && decomp.textSpecs.length > 0);

    pushHistory();
    if (mode === "overlay") {
      var fitScale = (mm.w <= doc.label.w && mm.h <= doc.label.h)
        ? 1
        : Math.min((doc.label.w * 0.92) / mm.w, (doc.label.h * 0.92) / mm.h);
      var insW = r2(mm.w * fitScale), insH = r2(mm.h * fitScale);
      var ox = r2(Math.max(0, (doc.label.w - insW) / 2));
      var oy = r2(Math.max(0, (doc.label.h - insH) / 2));

      if (hasText && fitScale === 1) {
        var r0 = rendered[0];
        var gb = C.computeContentBounds(
          r0.croppedCv.getContext("2d").getImageData(0, 0, r0.croppedCv.width, r0.croppedCv.height).data,
          r0.croppedCv.width, r0.croppedCv.height, 245
        );
        if (!gb.empty) {
          var subCv = cropCanvasRegion(r0.croppedCv, {
            x: gb.x / r0.croppedCv.width, y: gb.y / r0.croppedCv.height,
            w: gb.w / r0.croppedCv.width, h: gb.h / r0.croppedCv.height
          }, transparentBg, false);
          var bgEl = newEl("image", {
            x: r2(ox + (gb.x / r0.croppedCv.width) * mm.w),
            y: r2(oy + (gb.y / r0.croppedCv.height) * mm.h),
            w: r2((gb.w / r0.croppedCv.width) * mm.w),
            h: r2((gb.h / r0.croppedCv.height) * mm.h),
            src: subCv.toDataURL("image/png"),
            crisp: crispMono
          });
          doc.elements.push(bgEl);
          selectedId = bgEl.id;
        }
        decomp.textSpecs.forEach(function (spec) {
          var tEl = newEl("text", Object.assign({}, spec, { x: r2(ox + spec.x), y: r2(oy + spec.y) }));
          doc.elements.push(tEl);
          selectedId = tEl.id;
        });
      } else {
        var overlayDpi = crispMono ? Math.max(72, Math.min(400, Math.round(targetDpi * fitScale))) : 300;
        var needReRender = hasText || (crispMono && fitScale < 0.98);
        var fullArt = needReRender
          ? await renderPdfPageArtifacts(pdfDoc, rendered[0].pageNum, { dpi: overlayDpi, maxSidePx: 4800, hideText: false, transparentBg: transparentBg, extractText: false, crispMono: crispMono })
          : null;
        var flatCv = fullArt ? cropCanvasRegion(fullArt.canvas, norm, transparentBg, false) : rendered[0].croppedCv;
        var imgEl = newEl("image", { x: ox, y: oy, w: insW, h: insH, src: flatCv.toDataURL("image/png"), crisp: crispMono });
        doc.elements.push(imgEl);
        selectedId = imgEl.id;
      }
      closeCropModal();
      render();
      status("已贴入 PDF 内容（" + insW + "×" + insH + "mm，" + (crispMono ? dpiChoice + "DPI 锐化" : "原图平滑") + "）");
      return;
    }

    var isLarge = mm.w > 65 || mm.h > 50;
    doc.label.w = mm.w;
    doc.label.h = mm.h;
    doc.label.cols = isLarge ? 1 : (doc.label.cols || 2);
    doc.elements = [];
    selectedId = null;

    if (count === 1) {
      lastPdfImport = null;
      if (dataRows.length && dataRows.every(function (r) { return !!(r && r._pdfImg); })) {
        dataRows = []; dataCols = []; rowChecked = []; currentRow = 0;
        $("excelDrawer").hidden = true;
      }
      if (hasText) {
        var pSingle = rendered[0];
        var gb1 = C.computeContentBounds(
          pSingle.croppedCv.getContext("2d").getImageData(0, 0, pSingle.croppedCv.width, pSingle.croppedCv.height).data,
          pSingle.croppedCv.width, pSingle.croppedCv.height, 245
        );
        if (!gb1.empty) {
          var subCv1 = cropCanvasRegion(pSingle.croppedCv, {
            x: gb1.x / pSingle.croppedCv.width, y: gb1.y / pSingle.croppedCv.height,
            w: gb1.w / pSingle.croppedCv.width, h: gb1.h / pSingle.croppedCv.height
          }, transparentBg, false);
          doc.elements.push(newEl("image", {
            x: r2((gb1.x / pSingle.croppedCv.width) * mm.w),
            y: r2((gb1.y / pSingle.croppedCv.height) * mm.h),
            w: r2((gb1.w / pSingle.croppedCv.width) * mm.w),
            h: r2((gb1.h / pSingle.croppedCv.height) * mm.h),
            src: subCv1.toDataURL("image/png"),
            crisp: crispMono
          }));
        }
        decomp.textSpecs.forEach(function (spec) {
          doc.elements.push(newEl("text", spec));
        });
      } else {
        doc.elements.push(newEl("image", { x: 0, y: 0, w: mm.w, h: mm.h, src: rendered[0].bgDataUrl, crisp: crispMono }));
      }
      closeCropModal();
      render();
      setTimeout(function () { $("zoomFit").click(); }, 20);
      status("已导入 PDF「" + fileName + "」（" + mm.w + "×" + mm.h + "mm，" +
        (crispMono ? dpiChoice + "DPI 锐化 · " : "") +
        (hasText ? ("已拆出 " + decomp.textSpecs.length + " 处可编辑文字，可修改或搜索一键删除") : "整页图像") + "）");
      return;
    }

    lastPdfImport = {
      bytes: new Uint8Array(cropState.pdfBytes),
      name: fileName,
      norm: Object.assign({}, norm)
    };
    $("dataText").value = "";
    doc.elements.push(newEl("image", { x: 0, y: 0, w: mm.w, h: mm.h, src: rendered[0].bgDataUrl, srcKey: "_pdfImg", crisp: crispMono }));
    if (hasText) {
      decomp.textSpecs.forEach(function (spec) {
        doc.elements.push(newEl("text", spec));
      });
      setData(decomp.batchCols, decomp.batchRows, fileName + "（" + count + " 页）");
    } else {
      var imgOnlyCols = ["页码", "数量"];
      var imgOnlyRows = rendered.map(function (p) {
        return { "页码": "第 " + p.pageNum + " 页", "数量": "1", _pdfImg: p.bgDataUrl };
      });
      setData(imgOnlyCols, imgOnlyRows, fileName + "（" + count + " 页）");
    }
    $("excelDrawer").hidden = false;
    closeCropModal();
    render();
    setTimeout(function () { $("zoomFit").click(); }, 20);
    status("已导入 " + count + " 页 PDF（" + mm.w + "×" + mm.h + "mm，" + doc.label.cols + "排，" +
      (crispMono ? dpiChoice + "DPI 热敏锐化" : "原图平滑") + "），支持逐行编辑、搜索文字与一键删除");
  }

  $("btnPdfApplyCanvas").onclick = function () { finalizePdfImport("apply"); };
  $("btnPdfInsertOverlay").onclick = function () { finalizePdfImport("overlay"); };

  $("btnCropConfirm").onclick = async function () {
    if (!cropState || cropState.mode !== "image") return;
    var el = doc.elements.find(function (e) { return e.id === cropState.targetElId; });
    if (!el) return closeCropModal();
    var c = C.normalizeCropNorm(cropState.norm, 0.02);
    var dpiChoice = parseInt($("cropTargetDpi").value, 10) || 0;
    var thr = el.threshold != null ? el.threshold : 150;
    var newW = $("cropSyncSize").checked ? r2(Math.max(2, el.w * c.w)) : el.w;
    var newH = $("cropSyncSize").checked ? r2(Math.max(2, el.h * c.h)) : el.h;
    var srcCv = document.createElement("canvas");
    srcCv.width = cropState.fullW;
    srcCv.height = cropState.fullH;
    srcCv.getContext("2d").drawImage(cropState.imgEl, 0, 0);
    var outCv = cropCanvasRegion(srcCv, c, $("cropTransparentBg").checked, $("cropTransparentBg").checked);
    var rawUrl = outCv.toDataURL("image/png");
    var finalUrl = dpiChoice > 0 ? await crispDataUrlForBox(rawUrl, newW, newH, dpiChoice, thr) : rawUrl;
    pushHistory();
    rawImageCache[el.id] = { raw: rawUrl, lastCrisp: finalUrl };
    el.src = finalUrl;
    el.srcKey = "";
    el.crisp = dpiChoice > 0;
    if ($("cropSyncSize").checked) {
      if (!el.rotate) {
        el.x = r2(el.x + el.w * c.x);
        el.y = r2(el.y + el.h * c.y);
      } else {
        var oldCx = el.x + el.w / 2, oldCy = el.y + el.h / 2;
        el.x = r2(oldCx - (el.w * c.w) / 2);
        el.y = r2(oldCy - (el.h * c.h) / 2);
      }
      el.w = newW;
      el.h = newH;
    }
    closeCropModal();
    render();
    status("已完成图片裁剪（" + r2(el.w) + "×" + r2(el.h) + "mm" + (dpiChoice > 0 ? "，" + dpiChoice + "DPI 锐化" : "") + "，按 Ctrl+Z 可撤销）");
  };

  $("btnCropImage").onclick = function () {
    var el = selected();
    if (!el || el.type !== "image" || el.locked) return;
    if (el.srcKey === "_pdfImg" && lastPdfImport) {
      return openPdfCropModal(lastPdfImport.bytes, lastPdfImport.name, lastPdfImport.norm);
    }
    openImageCropModal(el);
  };

  $("btnStripImageBg").onclick = async function () {
    var el = selected();
    if (!el || el.locked || el.type !== "image" || !el.src) return;
    try {
      pushHistory();
      el.src = await stripWhiteFromDataUrl(el.src);
      rawImageCache[el.id] = { raw: el.src, lastCrisp: el.src };
      if (el.srcKey && dataRows.length) {
        for (var i = 0; i < dataRows.length; i++) {
          if (dataRows[i][el.srcKey]) {
            dataRows[i][el.srcKey] = await stripWhiteFromDataUrl(dataRows[i][el.srcKey]);
          }
        }
      }
      render();
      status("已去除图片白底（透明背景）");
    } catch (err) {
      alert("去白底失败：" + err.message);
    }
  };

  $("btnCrispImage").onclick = async function () {
    var el = selected();
    if (!el || el.locked || el.type !== "image" || !el.src) return;
    var dpi = doc.label.printerDpi === 300 ? 300 : 203;
    var thr = el.threshold != null ? el.threshold : 150;
    try {
      var entry = rawImageCache[el.id];
      var srcOrig = (entry && entry.lastCrisp === el.src) ? entry.raw : el.src;
      var outUrl = await crispDataUrlForBox(srcOrig, el.w, el.h, dpi, thr);
      pushHistory();
      rawImageCache[el.id] = { raw: srcOrig, lastCrisp: outUrl };
      el.src = outUrl;
      el.crisp = true;
      if (el.srcKey && dataRows.length) {
        for (var i = 0; i < dataRows.length; i++) {
          if (dataRows[i][el.srcKey]) {
            dataRows[i][el.srcKey] = await crispDataUrlForBox(dataRows[i][el.srcKey], el.w, el.h, dpi, thr);
          }
        }
      }
      render();
      status("已完成 " + dpi + " DPI 热敏黑白锐化（阈值 " + thr + "，Ctrl+Z 可撤销）");
    } catch (err) {
      alert("热敏黑白锐化失败：" + err.message);
    }
  };

  /* ================= 搜索文字 & 一键删除 ================= */
  var matchCycleIdx = 0;
  $("textSearchInput").addEventListener("input", function () {
    matchCycleIdx = 0;
    render();
  });

  $("btnNextMatch").onclick = function () {
    var ids = currentMatchedIds();
    if (!ids.length) return status("未匹配到包含该文字的元素");
    matchCycleIdx = matchCycleIdx % ids.length;
    selectedId = ids[matchCycleIdx];
    matchCycleIdx = (matchCycleIdx + 1) % ids.length;
    render();
    status("已选中第 " + (ids.indexOf(selectedId) + 1) + " / " + ids.length + " 处匹配元素，右侧可直接修改文字");
  };

  $("btnDeleteMatched").onclick = function () {
    var ids = currentMatchedIds();
    if (!ids.length) return status("没有可删除的匹配元素");
    var idMap = {};
    ids.forEach(function (id) { idMap[id] = true; });
    var unlockedIds = doc.elements.filter(function (e) { return idMap[e.id] && !e.locked; }).map(function (e) { return e.id; });
    if (!unlockedIds.length) return status("匹配元素均已锁定，请先解锁再删除");
    var delMap = {};
    unlockedIds.forEach(function (id) { delMap[id] = true; });
    pushHistory();
    doc.elements = doc.elements.filter(function (e) { return !delMap[e.id]; });
    if (delMap[selectedId]) selectedId = null;
    $("textSearchInput").value = "";
    matchCycleIdx = 0;
    render();
    status("已一键删除 " + unlockedIds.length + " 个匹配文字（按 Ctrl+Z 可撤销）");
  };

  /* ================= 初始化 ================= */
  function isOldDefaultTemplate(d) {
    if (!d.label || d.label.w !== 50 || d.label.h !== 30 || d.elements.length !== 4) return false;
    var texts = d.elements.map(function (e) { return e.text; }).join("|");
    var sizes = d.elements.map(function (e) { return e.fontSize; }).join(",");
    var ys = d.elements.map(function (e) { return e.y; }).join(",");
    if (texts === "{FNSKU}|X000EXAMPLE|{产品名}|Made in China" && sizes === "11,11,9,10") return true;
    return texts === "{FNSKU}|{FNSKU}|{产品名}|Made in China" && sizes === "13,16,12,14" && ys === "0.6,12.6,18.7,23.8";
  }

  (function init() {
    var migrated = false;
    try {
      var saved = localStorage.getItem("labelEditorDoc");
      if (saved) {
        var parsed = JSON.parse(saved);
        if (parsed && parsed.label && Array.isArray(parsed.elements) && parsed.elements.length) {
          if (isOldDefaultTemplate(parsed)) { doc = amazonTemplate(2); migrated = true; }
          else doc = normalizeDoc(parsed);
        }
      }
    } catch (_e) {
      doc = amazonTemplate(2);
    }
    render();
    loadPrinters();
    setTimeout(function () { $("zoomFit").click(); }, 50);
    status(migrated ? "已自动升级为新排版 FNSKU 模板（大字版）；批量打印点上方「批量数据」"
      : "就绪。默认亚马逊 FNSKU 模板，支持直接打印、PDF 标签拖入、裁剪与导出 PDF/ZPL");
  })();

  /* 暴露调试接口给自动化测试使用 */
  window._labelApp = {
    getDoc: function () { return doc; },
    getDataRows: function () { return dataRows; },
    setCurrentRow: function (idx) { currentRow = clamp(idx || 0, 0, Math.max(0, dataRows.length - 1)); renderDataTable(); render(); },
    openPdfBytes: function (uint8OrB64, name, presetNorm) {
      var bytes = typeof uint8OrB64 === "string" ? b64ToUint8(uint8OrB64) : uint8OrB64;
      return openPdfCropModal(bytes, name || "test.pdf", presetNorm);
    },
    getCropState: function () { return cropState; },
    printLabels: printLabels,
    exportZPL: exportZPL,
    openPrintPreview: openPrintPreview,
    closePreview: closePreview,
    setZoom: setZoom,
    loadTemplateContent: loadTemplateContent
  };
})();
