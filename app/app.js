"use strict";
/* ================= Code128 编码（内嵌，离线可用） ================= */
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

function isDigit(ch){ return ch >= "0" && ch <= "9"; }
function digitRun(text, i){ var n = 0; while (i + n < text.length && isDigit(text[i + n])) n++; return n; }
function encodeCode128(text){
  if (!text) return null;
  for (var k = 0; k < text.length; k++){ var c = text.charCodeAt(k); if (c < 32 || c > 126) return null; }
  var values = [], i = 0, subset, run0 = digitRun(text, 0);
  if (run0 >= 4 || (run0 === text.length && run0 >= 2 && run0 % 2 === 0)){ values.push(105); subset = "C"; }
  else { values.push(104); subset = "B"; }
  while (i < text.length){
    if (subset === "B"){
      var run = digitRun(text, i);
      if (run >= 4){
        if (run % 2 === 1){ values.push(text.charCodeAt(i) - 32); i++; }
        values.push(99); subset = "C";
      } else { values.push(text.charCodeAt(i) - 32); i++; }
    } else {
      if (i + 1 < text.length && isDigit(text[i]) && isDigit(text[i + 1])){
        values.push(parseInt(text.substr(i, 2), 10)); i += 2;
      } else { values.push(100); subset = "B"; }
    }
  }
  var sum = values[0];
  for (var j = 1; j < values.length; j++) sum += j * values[j];
  values.push(sum % 103); values.push(106);
  return values;
}
function barcodeSVG(text){
  var values = encodeCode128(text);
  if (!values) return null;
  var bits = "";
  values.forEach(function(v){
    var pat = C128[v];
    for (var s = 0; s < pat.length; s++) bits += (s % 2 === 0 ? "1" : "0").repeat(pat.charCodeAt(s) - 48);
  });
  var rects = "", x = 0;
  while (x < bits.length){
    if (bits[x] === "1"){
      var x2 = x; while (x2 < bits.length && bits[x2] === "1") x2++;
      rects += '<rect x="' + x + '" y="0" width="' + (x2 - x) + '" height="10"/>';
      x = x2;
    } else x++;
  }
  /* 两边各留 8 模块静区（扫码安全），preserveAspectRatio=none 自动铺满元素宽度 */
  return '<svg viewBox="-8 0 ' + (bits.length + 16) + ' 10" preserveAspectRatio="none" shape-rendering="crispEdges">' +
    '<rect x="-8" y="0" width="' + (bits.length + 16) + '" height="10" fill="#fff"/><g fill="#000">' + rects + "</g></svg>";
}
function qrSVG(text){
  try {
    var qr = qrcode(0, "M");
    qr.addData(text || " ", "Byte");
    qr.make();
    var n = qr.getModuleCount(), rects = "";
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++)
      if (qr.isDark(r, c)) rects += '<rect x="' + c + '" y="' + r + '" width="1" height="1"/>';
    return '<svg viewBox="-2 -2 ' + (n + 4) + " " + (n + 4) + '" preserveAspectRatio="none" shape-rendering="crispEdges">' +
      '<rect x="-2" y="-2" width="' + (n + 4) + '" height="' + (n + 4) + '" fill="#fff"/><g fill="#000">' + rects + "</g></svg>";
  } catch (e) { return '<div style="color:#c00;font-size:11px">二维码内容太长</div>'; }
}
function esc(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(ch){
  return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]; }); }
function $(id){ return document.getElementById(id); }
function clamp(v, lo, hi){ return Math.min(hi, Math.max(lo, v)); }
function r2(v){ return Math.round(v * 100) / 100; }

/* ================= 文档模型 ================= */
var uid = 1;
/* 单引号：要拼进 style="..." 属性里，双引号会截断属性 */
var FONT_FAMILIES = {
  narrow: "'Arial Narrow','Liberation Sans Narrow','Noto Sans Condensed','Microsoft YaHei',sans-serif",
  sans: "'Microsoft YaHei','PingFang SC',sans-serif",
  serif: "'SimSun','Songti SC',serif",
  mono: "Consolas,'Courier New',monospace"
};
function fontFamilyOf(el){ return FONT_FAMILIES[el.fontFamily] || FONT_FAMILIES.sans; }
function newEl(type, props){
  var base = { id: "el" + (uid++), type: type, x: 5, y: 5, w: 30, h: 8,
    text: "", fontSize: 12, fontFamily: "sans", autoFit: false,
    bold: false, align: "center", showText: true, src: "", shape: "rect" };
  return Object.assign(base, props || {});
}
/* 亚马逊标准标排版（50×30 双排）：条码占上半部铺满，FNSKU 大字居中，
   产品名一行居中自动缩字，Made in China 右下大字 */
function amazonTemplate(){
  uid = 1;
  return {
    label: { w: 50, h: 30, cols: 2, colGap: 2, rowGap: 2, offsetX: 0, offsetY: 0, copies: 1 },
    elements: [
      newEl("barcode", { x: 0.6, y: 0.6, w: 48.8, h: 11.8, text: "{FNSKU}", fontSize: 13, showText: false }),
      newEl("text", { x: 2, y: 12.6, w: 46, h: 5.8, text: "{FNSKU}", fontSize: 16, fontFamily: "narrow", align: "center", autoFit: true }),
      newEl("text", { x: 1.5, y: 18.7, w: 47, h: 4.8, text: "{产品名}", fontSize: 12, fontFamily: "narrow", align: "center", autoFit: true }),
      newEl("text", { x: 17, y: 23.8, w: 31.5, h: 5.4, text: "Made in China", fontSize: 14, fontFamily: "narrow", align: "right", autoFit: true })
    ]
  };
}
function blankTemplate(){
  uid = 1;
  return { label: { w: 50, h: 30, cols: 1, colGap: 2, rowGap: 2, offsetX: 0, offsetY: 0, copies: 1 },
    elements: [ newEl("text", { x: 5, y: 12, w: 40, h: 6, text: "双击编辑文本", fontSize: 14 }) ] };
}

var doc = amazonTemplate();
var selectedId = null;
var zoom = 9.2; /* px per mm，约 244%（96dpi 下 1mm=3.78px） */
var clipboard = null;
var dataRows = [], dataCols = [], currentRow = 0;

function selected(){ return doc.elements.find(function(e){ return e.id === selectedId; }) || null; }
function status(msg){ $("statusText").textContent = msg; }

/* 绑定数据替换：{列名} -> 当前行值；无数据时条码/文本给出占位示例 */
function bindText(text, row){
  if (row) return String(text || "").replace(/\{([^{}]+)\}/g, function(m, k){
    return row[k.trim()] != null ? String(row[k.trim()]) : m; });
  return String(text || "").replace(/\{FNSKU\}/gi, "X000EXAMPLE")
    .replace(/\{产品名\}/g, 'New - Example Corner Plant Stand 27" Tall, Black Metal')
    .replace(/\{([^{}]+)\}/g, "$1");
}
function currentRowObj(){ return dataRows.length ? dataRows[currentRow] : null; }

/* ================= 元素渲染 ================= */
/* 画布按 zoom px/mm 显示，字号 pt 必须同步缩放，否则屏幕上比实际小 2.4 倍；
   打印时 @page 是真实 mm，缩放为 1 */
function fontScale(forPrint){ return forPrint ? 1 : zoom * 25.4 / 96; }
var measureCtx = null;
function textWidthMm(text, fontSizePt, el){
  if (!measureCtx) measureCtx = document.createElement("canvas").getContext("2d");
  measureCtx.font = (el.bold ? "700 " : "400 ") + fontSizePt + "pt " + fontFamilyOf(el);
  return measureCtx.measureText(text).width * 25.4 / 96; /* css px -> mm */
}
/* 自动缩字适应宽度：一行不换行，先缩字号（保底 7pt / 不低于原字号 72%），
   再横向压缩（亚马逊标同款窄字效果），压到 0.5 还不够就中间省略 */
function fitText(el, text){
  var base = el.fontSize || 12;
  var boxW = Math.max(4, el.w - 0.6);
  var lines = String(text).split("\n");
  var widest = Math.max.apply(null, lines.map(function(l){ return textWidthMm(l, base, el); }).concat([0.1]));
  if (widest <= boxW) return { size: base, scaleX: 1, text: text };
  var ratio = boxW / widest;
  var size = Math.max(7, base * Math.max(0.72, Math.sqrt(ratio)));
  if (size > base) size = base;
  var scaleX = ratio * base / size;
  var out = text;
  if (scaleX < 0.5 && lines.length === 1){
    var keep = Math.max(8, Math.floor(text.length * (0.5 / scaleX) * 0.98));
    while (keep > 8){
      var head = Math.ceil(keep * 0.55), tail = keep - head;
      out = text.slice(0, head) + "..." + text.slice(text.length - tail);
      scaleX = boxW / textWidthMm(out, size, el);
      if (scaleX >= 0.5) break;
      keep -= 2;
    }
    scaleX = Math.min(1, scaleX);
  }
  return { size: Math.round(size * 10) / 10, scaleX: Math.round(scaleX * 1000) / 1000, text: out };
}
function elInnerHTML(el, row, forPrint){
  var text = bindText(el.text, row);
  var fs = fontScale(forPrint);
  if (el.type === "text"){
    var fit = el.autoFit ? fitText(el, text) : { size: el.fontSize, scaleX: 1, text: text };
    var justify = el.align === "left" ? "flex-start" : el.align === "right" ? "flex-end" : "center";
    var origin = el.align === "left" ? "left center" : el.align === "right" ? "right center" : "center center";
    return '<div class="el-text-inner' + (el.autoFit ? " autofit" : "") + '" style="font-size:' + (fit.size * fs) +
      "pt;font-family:" + fontFamilyOf(el) + ";text-align:" + el.align +
      ";font-weight:" + (el.bold ? "700" : "400") + ";justify-content:" + justify + '">' +
      '<span style="transform:scaleX(' + fit.scaleX + ");transform-origin:" + origin + '">' +
      esc(fit.text) + "</span></div>";
  }
  if (el.type === "barcode"){
    var svg = barcodeSVG(text.trim());
    var textH = el.showText ? Math.min(4.5, el.h * 0.28) : 0;
    var barH = Math.max(2, el.h - textH);
    var unit = forPrint ? "mm" : "px";
    var barHv = forPrint ? barH : barH * zoom;
    var html = svg ? svg.replace("<svg", '<svg style="height:' + barHv + unit + '"')
                   : '<div style="color:#c00;font-size:11px">条码内容无效（仅英文/数字）</div>';
    if (el.showText) html += '<div class="bc-text" style="font-size:' + (el.fontSize * fs) +
      "pt;font-family:" + fontFamilyOf(el) + '">' + esc(text) + "</div>";
    return html;
  }
  if (el.type === "qrcode") return qrSVG(text);
  if (el.type === "image") return el.src ? '<img src="' + el.src + '" alt="">' : '<div class="hint">图片</div>';
  if (el.type === "shape") return '<div class="el-shape ' + el.shape + '" style="width:100%;height:100%"></div>';
  if (el.type === "table"){
    var rows = text.split(/\n/).map(function(line){
      return "<tr>" + line.split("|").map(function(c){ return "<td>" + esc(c.trim()) + "</td>"; }).join("") + "</tr>";
    }).join("");
    return '<table style="font-size:' + (el.fontSize * fs) + "pt;font-family:" + fontFamilyOf(el) + '">' + rows + "</table>";
  }
  return "";
}
function render(){
  var L = doc.label, canvas = $("labelCanvas");
  canvas.style.width = L.w * zoom + "px";
  canvas.style.height = L.h * zoom + "px";
  canvas.innerHTML = "";
  var row = currentRowObj();
  doc.elements.forEach(function(el){
    var d = document.createElement("div");
    d.className = "el el-" + el.type + (el.id === selectedId ? " selected" : "");
    d.dataset.id = el.id;
    d.style.left = el.x * zoom + "px"; d.style.top = el.y * zoom + "px";
    d.style.width = el.w * zoom + "px"; d.style.height = el.h * zoom + "px";
    d.innerHTML = elInnerHTML(el, row, false);
    if (el.id === selectedId){
      ["se", "e", "s"].forEach(function(pos){
        var h = document.createElement("div");
        h.className = "handle " + pos; h.dataset.handle = pos;
        d.appendChild(h);
      });
    }
    canvas.appendChild(d);
  });
  syncLabelPanel(); syncPropPanel(); renderLayers(); drawRulers();
  $("zoomLabel").textContent = Math.round(zoom / (96 / 25.4) * 100) + "%";
  try { localStorage.setItem("labelEditorDoc", JSON.stringify(doc)); } catch (e) {}
}
var TYPE_NAMES = { text: "文本", barcode: "条码", qrcode: "二维码", image: "图片", shape: "图形", table: "表格" };
function renderLayers(){
  var ul = $("layerList"); ul.innerHTML = "";
  doc.elements.slice().reverse().forEach(function(el){
    var li = document.createElement("li");
    li.textContent = TYPE_NAMES[el.type] + "：" + (bindText(el.text, currentRowObj()).slice(0, 18) || "(空)");
    if (el.id === selectedId) li.className = "active";
    li.onclick = function(){ selectedId = el.id; render(); };
    ul.appendChild(li);
  });
}

/* 标尺（mm） */
function drawRulers(){
  var scroll = $("canvasScroll"), stage = $("stage"), canvas = $("labelCanvas");
  var cr = canvas.getBoundingClientRect(), sr = scroll.getBoundingClientRect();
  var originX = cr.left - sr.left, originY = cr.top - sr.top;
  [["rulerTop", true], ["rulerLeft", false]].forEach(function(pair){
    var cv = $(pair[0]), horiz = pair[1];
    var size = horiz ? cv.clientWidth : cv.clientHeight;
    if (horiz) cv.width = size; else cv.height = size;
    var ctx = cv.getContext("2d");
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = "#888"; ctx.strokeStyle = "#bbb"; ctx.font = "9px sans-serif";
    var origin = horiz ? originX : originY;
    var maxMm = Math.ceil(size / zoom) + 10;
    for (var mm = -20; mm < maxMm; mm++){
      var p = origin + mm * zoom;
      if (p < 0 || p > size) continue;
      var len = mm % 10 === 0 ? 10 : mm % 5 === 0 ? 7 : 4;
      ctx.beginPath();
      if (horiz){ ctx.moveTo(p, 22); ctx.lineTo(p, 22 - len); }
      else { ctx.moveTo(22, p); ctx.lineTo(22 - len, p); }
      ctx.stroke();
      if (mm % 10 === 0 && mm >= 0){
        if (horiz) ctx.fillText(mm, p + 2, 10); else ctx.fillText(mm, 2, p - 2);
      }
    }
  });
}

/* ================= 面板同步 ================= */
function syncLabelPanel(){
  var L = doc.label;
  $("labelW").value = L.w; $("labelH").value = L.h; $("labelCols").value = L.cols;
  $("colGap").value = L.colGap; $("rowGap").value = L.rowGap;
  $("offsetX").value = L.offsetX; $("offsetY").value = L.offsetY; $("copies").value = L.copies;
}
function syncPropPanel(){
  var el = selected();
  $("noSelection").hidden = !!el; $("propBody").hidden = !el;
  if (!el) return;
  $("elW").value = r2(el.w); $("elH").value = r2(el.h);
  $("elX").value = r2(el.x); $("elY").value = r2(el.y);
  if (document.activeElement !== $("elText") || syncPropPanel._id !== el.id) $("elText").value = el.text;
  syncPropPanel._id = el.id;
  $("elFont").value = el.fontSize; $("elAlign").value = el.align; $("elBold").checked = !!el.bold;
  $("elFontFamily").value = el.fontFamily || "sans";
  $("elAutoFit").checked = !!el.autoFit;
  $("elShowText").checked = !!el.showText;
  $("autoFitWrap").style.display = el.type === "text" ? "" : "none";
  $("showTextWrap").style.display = el.type === "barcode" ? "" : "none";
  $("fontProps").style.display = (el.type === "image" || el.type === "shape" || el.type === "qrcode") ? "none" : "";
}

/* ================= 历史（撤销/重做） ================= */
var undoStack = [], redoStack = [];
function snapshot(){ return JSON.stringify(doc); }
function pushHistory(){
  undoStack.push(snapshot());
  if (undoStack.length > 80) undoStack.shift();
  redoStack = [];
}
function restore(json){
  doc = JSON.parse(json);
  uid = doc.elements.reduce(function(m, e){ return Math.max(m, parseInt(e.id.slice(2), 10) + 1 || 1); }, 1);
  if (!selected()) selectedId = null;
  render();
}
function undo(){ if (!undoStack.length) return status("没有可撤销的"); redoStack.push(snapshot()); restore(undoStack.pop()); status("已撤销"); }
function redo(){ if (!redoStack.length) return status("没有可重做的"); undoStack.push(snapshot()); restore(redoStack.pop()); status("已重做"); }

/* ================= 画布交互：拖拽/缩放 ================= */
var drag = null;
$("labelCanvas").addEventListener("pointerdown", function(ev){
  var elDiv = ev.target.closest(".el");
  if (!elDiv){ selectedId = null; render(); return; }
  var el = doc.elements.find(function(e){ return e.id === elDiv.dataset.id; });
  if (!el) return;
  if (selectedId !== el.id){ selectedId = el.id; render(); elDiv = $("labelCanvas").querySelector('[data-id="' + el.id + '"]'); }
  var handle = ev.target.dataset ? ev.target.dataset.handle : null;
  drag = { el: el, handle: handle, startX: ev.clientX, startY: ev.clientY,
    orig: { x: el.x, y: el.y, w: el.w, h: el.h }, moved: false };
  ev.preventDefault();
});
window.addEventListener("pointermove", function(ev){
  var canvas = $("labelCanvas"), cr = canvas.getBoundingClientRect();
  var mx = (ev.clientX - cr.left) / zoom, my = (ev.clientY - cr.top) / zoom;
  if (mx >= -5 && my >= -5 && mx <= doc.label.w + 5 && my <= doc.label.h + 5)
    $("posText").textContent = "X " + r2(mx) + " mm · Y " + r2(my) + " mm";
  if (!drag) return;
  var dx = (ev.clientX - drag.startX) / zoom, dy = (ev.clientY - drag.startY) / zoom;
  if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 0.15) return;
  if (!drag.moved){ pushHistory(); drag.moved = true; }
  var el = drag.el, o = drag.orig, snap = function(v){ return Math.round(v * 2) / 2; };
  if (!drag.handle){
    el.x = clamp(snap(o.x + dx), -el.w + 2, doc.label.w - 2);
    el.y = clamp(snap(o.y + dy), -el.h + 2, doc.label.h - 2);
  } else {
    if (drag.handle.indexOf("e") >= 0 || drag.handle === "se") el.w = clamp(snap(o.w + dx), 3, doc.label.w);
    if (drag.handle.indexOf("s") >= 0) el.h = clamp(snap(o.h + dy), 2, doc.label.h);
  }
  render();
});
window.addEventListener("pointerup", function(){
  if (drag && drag.moved) status("元素 " + TYPE_NAMES[drag.el.type] + "：X " + r2(drag.el.x) + " Y " + r2(drag.el.y) + "，宽 " + r2(drag.el.w) + " 高 " + r2(drag.el.h) + " mm");
  drag = null;
});
$("labelCanvas").addEventListener("dblclick", function(ev){
  var elDiv = ev.target.closest(".el");
  if (elDiv){ selectedId = elDiv.dataset.id; render(); $("elText").focus(); $("elText").select(); }
});
$("canvasScroll").addEventListener("scroll", drawRulers);
window.addEventListener("resize", drawRulers);

/* 键盘 */
window.addEventListener("keydown", function(ev){
  var tag = document.activeElement && document.activeElement.tagName;
  var typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "z"){ ev.preventDefault(); undo(); return; }
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "y"){ ev.preventDefault(); redo(); return; }
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "s"){ ev.preventDefault(); saveTemplate(); return; }
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "p"){ ev.preventDefault(); printLabels(false, "silent"); return; }
  if (typing) return;
  var el = selected();
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "c" && el){ clipboard = JSON.parse(JSON.stringify(el)); status("已复制元素"); return; }
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "v"){ pasteEl(); return; }
  if (!el) return;
  if (ev.key === "Delete" || ev.key === "Backspace"){ deleteEl(); return; }
  var step = ev.shiftKey ? 1 : 0.5, moved = true;
  if (ev.key === "ArrowLeft") el.x -= step;
  else if (ev.key === "ArrowRight") el.x += step;
  else if (ev.key === "ArrowUp") el.y -= step;
  else if (ev.key === "ArrowDown") el.y += step;
  else moved = false;
  if (moved){ ev.preventDefault(); render(); }
});
function pasteEl(){
  if (!clipboard) return status("剪贴板是空的，先复制一个元素");
  pushHistory();
  var el = JSON.parse(JSON.stringify(clipboard));
  el.id = "el" + (uid++); el.x += 2; el.y += 2;
  doc.elements.push(el); selectedId = el.id; render(); status("已粘贴元素");
}
function deleteEl(){
  var el = selected(); if (!el) return status("先选中一个元素");
  pushHistory();
  doc.elements = doc.elements.filter(function(e){ return e.id !== el.id; });
  selectedId = null; render(); status("已删除元素");
}

/* ================= 添加元素 ================= */
document.querySelectorAll("[data-add]").forEach(function(btn){
  btn.addEventListener("click", function(){ addElement(btn.dataset.add); });
});
function addElement(type){
  if (type === "image") return pickImage();
  pushHistory();
  var L = doc.label, el;
  if (type === "text") el = newEl("text", { x: 5, y: L.h / 2 - 3, w: L.w - 10, h: 6, text: "文本内容", fontSize: 14, autoFit: true });
  else if (type === "barcode") el = newEl("barcode", { x: 2, y: 2, w: L.w - 4, h: 14, text: "{FNSKU}", fontSize: 13 });
  else if (type === "qrcode") el = newEl("qrcode", { x: L.w / 2 - 7, y: L.h / 2 - 7, w: 14, h: 14, text: "https://example.com" });
  else if (type === "shape") el = newEl("shape", { x: 5, y: 5, w: 20, h: 12, shape: "rect" });
  else if (type === "table") el = newEl("table", { x: 3, y: 3, w: L.w - 6, h: 16, fontSize: 10,
    text: "品名 | 数量\n花架 | 10\n旗杆支架 | 20" });
  doc.elements.push(el); selectedId = el.id; render();
  status("已添加" + TYPE_NAMES[type] + "，右侧改内容和尺寸");
  if (type === "text" || type === "barcode" || type === "qrcode") { $("elText").focus(); $("elText").select(); }
}
async function pickImage(){
  var dataUrl = null;
  if (window.labelApp && window.labelApp.isElectron){
    var r = await window.labelApp.openImage();
    if (r.canceled) return;
    dataUrl = r.dataUrl;
  } else {
    dataUrl = await pickFileAsDataUrl("image/*");
    if (!dataUrl) return;
  }
  pushHistory();
  var el = newEl("image", { x: 5, y: 5, w: 20, h: 15, src: dataUrl });
  doc.elements.push(el); selectedId = el.id; render(); status("已添加图片");
}
function pickFileAsDataUrl(accept){
  return new Promise(function(resolve){
    var input = $("fileFallback");
    input.accept = accept; input.value = "";
    input.onchange = function(){
      var f = input.files[0]; if (!f) return resolve(null);
      var reader = new FileReader();
      reader.onload = function(){ resolve(reader.result); };
      reader.readAsDataURL(f);
    };
    input.click();
  });
}

/* ================= 工具栏 ================= */
$("btnNew").onclick = function(){
  if (!confirm("新建空白模板？当前未保存的修改会丢失。")) return;
  pushHistory(); doc = blankTemplate(); selectedId = null; render(); status("已新建空白模板（50×30mm）");
};
$("btnAmazon").onclick = function(){
  pushHistory(); doc = amazonTemplate(); selectedId = null; render();
  status("已载入亚马逊 FNSKU 模板（50×30 双排），条码绑 {FNSKU}、产品名绑 {产品名}");
};
$("btnUndo").onclick = undo;
$("btnRedo").onclick = redo;
$("btnCopy").onclick = function(){ var el = selected(); if (el){ clipboard = JSON.parse(JSON.stringify(el)); status("已复制元素"); } else status("先选中一个元素"); };
$("btnPaste").onclick = pasteEl;
$("btnDelete").onclick = deleteEl;
$("btnPrint").onclick = function(){ printLabels(false, "silent"); };
$("btnPrintDialog").onclick = function(){ printLabels(false, "dialog"); };
$("btnLabelSettings").onclick = function(){
  $("moreSettings").open = true;
  $("labelW").focus(); $("labelW").select();
  status("右侧面板改标签宽高、单排/双排和偏移");
};
$("btnExcel").onclick = toggleExcel;
$("btnExcelSide").onclick = toggleExcel;
$("btnCloseExcel").onclick = function(){ $("excelDrawer").hidden = true; };
function toggleExcel(){ $("excelDrawer").hidden = !$("excelDrawer").hidden; drawRulers(); }

/* 缩放 */
function setZoom(z){ zoom = clamp(z, 2, 24); render(); }
$("zoomIn").onclick = function(){ setZoom(zoom * 1.2); };
$("zoomOut").onclick = function(){ setZoom(zoom / 1.2); };
$("zoomFit").onclick = function(){
  var wrap = $("canvasScroll");
  setZoom(Math.min(11, (wrap.clientWidth - 100) / doc.label.w, (wrap.clientHeight - 100) / doc.label.h));
};

/* ================= 标签设置 / 属性输入 ================= */
function bindLabelInput(id, key, min, max){
  $(id).addEventListener("change", function(){
    var v = parseFloat(this.value);
    if (!isFinite(v)) return render();
    pushHistory(); doc.label[key] = clamp(v, min, max); render();
  });
}
bindLabelInput("labelW", "w", 10, 200); bindLabelInput("labelH", "h", 10, 200);
bindLabelInput("colGap", "colGap", 0, 20); bindLabelInput("rowGap", "rowGap", 0, 20);
bindLabelInput("offsetX", "offsetX", -10, 10); bindLabelInput("offsetY", "offsetY", -10, 10);
bindLabelInput("copies", "copies", 1, 999);
$("labelCols").addEventListener("change", function(){
  pushHistory(); doc.label.cols = parseInt(this.value, 10); render();
  status("已切换为" + (doc.label.cols === 1 ? "单排" : doc.label.cols + "排") + "，打印纸宽 " + totalWidth() + "mm");
});
document.querySelectorAll("[data-size]").forEach(function(btn){
  btn.onclick = function(){
    var parts = btn.dataset.size.split("x");
    pushHistory(); doc.label.w = +parts[0]; doc.label.h = +parts[1]; render();
  };
});
function totalWidth(){ var L = doc.label; return r2(L.w * L.cols + L.colGap * (L.cols - 1)); }

function bindElInput(id, key){
  $(id).addEventListener("change", function(){
    var el = selected(); if (!el) return;
    var v = parseFloat(this.value); if (!isFinite(v)) return render();
    pushHistory(); el[key] = v; render();
  });
}
bindElInput("elW", "w"); bindElInput("elH", "h"); bindElInput("elX", "x"); bindElInput("elY", "y");
bindElInput("elFont", "fontSize");
$("elText").addEventListener("input", function(){
  var el = selected(); if (!el) return;
  el.text = this.value;
  /* 只重渲染画布元素，不打断输入 */
  var d = $("labelCanvas").querySelector('[data-id="' + el.id + '"]');
  if (d){
    var handles = d.querySelectorAll(".handle");
    d.innerHTML = elInnerHTML(el, currentRowObj(), false);
    handles.forEach(function(h){ d.appendChild(h); });
  }
  renderLayers();
});
$("elText").addEventListener("change", function(){ pushHistory(); render(); });
$("elAlign").addEventListener("change", function(){ var el = selected(); if (el){ pushHistory(); el.align = this.value; render(); } });
$("elBold").addEventListener("change", function(){ var el = selected(); if (el){ pushHistory(); el.bold = this.checked; render(); } });
$("elFontFamily").addEventListener("change", function(){ var el = selected(); if (el){ pushHistory(); el.fontFamily = this.value; render(); } });
$("elAutoFit").addEventListener("change", function(){ var el = selected(); if (el){ pushHistory(); el.autoFit = this.checked; render(); } });
$("elShowText").addEventListener("change", function(){ var el = selected(); if (el){ pushHistory(); el.showText = this.checked; render(); } });
$("btnBringFront").onclick = function(){ moveLayer(1); };
$("btnSendBack").onclick = function(){ moveLayer(-1); };
function moveLayer(dir){
  var el = selected(); if (!el) return;
  var i = doc.elements.indexOf(el), j = dir > 0 ? doc.elements.length - 1 : 0;
  if (i === j) return;
  pushHistory(); doc.elements.splice(i, 1); doc.elements.splice(j, 0, el); render();
}
$("btnDupEl").onclick = function(){
  var el = selected(); if (!el) return;
  clipboard = JSON.parse(JSON.stringify(el)); pasteEl();
};

/* ================= 模板保存 / 打开 ================= */
async function saveTemplate(){
  var content = JSON.stringify(doc, null, 2);
  if (window.labelApp && window.labelApp.isElectron){
    var r = await window.labelApp.saveTemplate(content, "标签模板.json");
    if (!r.canceled) status("模板已保存：" + r.filePath);
  } else {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([content], { type: "application/json" }));
    a.download = "标签模板.json"; a.click();
    status("模板已下载");
  }
}
$("btnSave").onclick = saveTemplate;
$("btnOpen").onclick = async function(){
  var content = null;
  if (window.labelApp && window.labelApp.isElectron){
    var r = await window.labelApp.openTemplate();
    if (r.canceled) return;
    content = r.content;
  } else {
    var input = $("fileFallback");
    input.accept = ".json"; input.value = "";
    content = await new Promise(function(resolve){
      input.onchange = function(){
        var f = input.files[0]; if (!f) return resolve(null);
        var reader = new FileReader();
        reader.onload = function(){ resolve(reader.result); };
        reader.readAsText(f);
      };
      input.click();
    });
    if (!content) return;
  }
  try {
    var parsed = JSON.parse(content);
    if (!parsed.label || !Array.isArray(parsed.elements)) throw new Error("格式不对");
    pushHistory(); doc = parsed; selectedId = null;
    uid = doc.elements.reduce(function(m, e){ return Math.max(m, parseInt(String(e.id).slice(2), 10) + 1 || 1); }, 1);
    render(); status("模板已打开：" + doc.label.w + "×" + doc.label.h + "mm，" + doc.elements.length + " 个元素");
  } catch (e) { alert("打开失败：不是有效的标签模板 JSON"); }
};

/* ================= 批量数据（Excel / CSV / 粘贴） ================= */
function setData(cols, rows, sourceName){
  dataCols = cols; dataRows = rows; currentRow = 0;
  var total = rows.reduce(function(s, r){ return s + qtyOf(r); }, 0);
  $("dataInfo").textContent = sourceName + "：共 " + rows.length + " 行，列：" + cols.join("、") +
    "，按数量共打 " + total + " 张。画布预览当前行。";
  renderDataTable(); render();
  status("批量数据已载入 " + rows.length + " 行");
}
function qtyOf(row){
  var q = parseInt(row["数量"] || row["qty"] || row["Qty"] || 1, 10);
  return isFinite(q) ? clamp(q, 1, 999) : 1;
}
function renderDataTable(){
  var wrap = $("dataTableWrap");
  if (!dataRows.length){ wrap.innerHTML = ""; $("rowLabel").textContent = "-"; return; }
  var html = "<table><tr><th>#</th>" + dataCols.map(function(c){ return "<th>" + esc(c) + "</th>"; }).join("") + "</tr>";
  dataRows.forEach(function(r, i){
    html += '<tr data-row="' + i + '"' + (i === currentRow ? ' class="current"' : "") + "><td>" + (i + 1) + "</td>" +
      dataCols.map(function(c){ return "<td>" + esc(r[c] != null ? r[c] : "") + "</td>"; }).join("") + "</tr>";
  });
  wrap.innerHTML = html + "</table>";
  wrap.querySelectorAll("tr[data-row]").forEach(function(tr){
    tr.onclick = function(){ currentRow = +tr.dataset.row; renderDataTable(); render(); };
  });
  $("rowLabel").textContent = "第 " + (currentRow + 1) + " / " + dataRows.length + " 行";
}
$("btnPrevRow").onclick = function(){ if (currentRow > 0){ currentRow--; renderDataTable(); render(); } };
$("btnNextRow").onclick = function(){ if (currentRow < dataRows.length - 1){ currentRow++; renderDataTable(); render(); } };
$("btnClearData").onclick = function(){
  dataRows = []; dataCols = []; currentRow = 0;
  $("dataInfo").textContent = "尚未载入数据。载入后画布按当前行预览，打印时逐行批量打印。";
  renderDataTable(); render(); status("批量数据已清除");
};
$("btnSampleData").onclick = function(){
  $("dataText").value = "FNSKU\t产品名\t数量\n" +
    'X000EXAMPLE\tNew - Example Corner Plant Stand 27" Tall, Black Metal\t10\n' +
    "X005ABC123\tNew - Example Flag Pole Bracket, Black\t5";
  parsePasted();
};
function parsePasted(){
  var text = $("dataText").value.trim();
  if (!text) return alert("先粘贴数据（第一行列名），或打开 Excel/CSV 文件");
  var lines = text.split(/\r?\n/).filter(function(l){ return l.trim(); });
  var delim = lines[0].indexOf("\t") >= 0 ? "\t" : ",";
  var cols = lines[0].split(delim).map(function(c){ return c.trim(); });
  var rows = lines.slice(1).map(function(line){
    var parts = line.split(delim), row = {};
    cols.forEach(function(c, i){ row[c] = (parts[i] || "").trim(); });
    return row;
  });
  if (!rows.length) return alert("没有数据行，第一行要是列名");
  setData(cols, rows, "粘贴数据");
}
$("btnParseData").onclick = parsePasted;
$("btnOpenData").onclick = async function(){
  var buf = null, name = "";
  if (window.labelApp && window.labelApp.isElectron){
    var r = await window.labelApp.openDataFile();
    if (r.canceled) return;
    name = r.filePath.split(/[\\/]/).pop();
    buf = Uint8Array.from(atob(r.base64), function(c){ return c.charCodeAt(0); });
  } else {
    var input = $("fileFallback");
    input.accept = ".xlsx,.xls,.csv,.txt"; input.value = "";
    var file = await new Promise(function(resolve){
      input.onchange = function(){ resolve(input.files[0] || null); };
      input.click();
    });
    if (!file) return;
    name = file.name;
    buf = new Uint8Array(await file.arrayBuffer());
  }
  try {
    var wb = XLSX.read(buf, { type: "array" });
    var ws = wb.Sheets[wb.SheetNames[0]];
    var aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
    aoa = aoa.filter(function(r){ return r.some(function(c){ return String(c).trim(); }); });
    if (aoa.length < 2) return alert("文件里没有数据行（第一行列名，下面是数据）");
    var cols = aoa[0].map(function(c){ return String(c).trim(); });
    var rows = aoa.slice(1).map(function(r){
      var row = {}; cols.forEach(function(c, i){ row[c] = r[i] != null ? String(r[i]).trim() : ""; }); return row;
    });
    setData(cols, rows, name);
  } catch (e) { alert("读取失败：" + e.message); }
};

/* ================= 打印机选择 ================= */
var printers = [];
function selectedPrinter(){ var s = $("printerSelect"); return s && s.value ? s.value : ""; }
/* 默认选择：上次选的 > GK888t > ZDesigner/斑马 > 系统默认 > 第一台 */
function pickPrinter(list, saved){
  return list.find(function(p){ return p.name === saved; }) ||
    list.find(function(p){ return /GK888t/i.test(p.name); }) ||
    list.find(function(p){ return /ZDesigner|Zebra|斑马/i.test(p.name); }) ||
    list.find(function(p){ return p.isDefault; }) || list[0] || null;
}
async function loadPrinters(){
  var sel = $("printerSelect");
  if (!window.labelApp || !window.labelApp.isElectron || !window.labelApp.listPrinters){
    sel.innerHTML = '<option value="">（浏览器版：用预览/对话框打印）</option>';
    sel.disabled = true;
    $("printerHint").textContent = "当前是浏览器版，不能直打；桌面版可在此选斑马打印机直接打印。";
    return;
  }
  try {
    printers = await window.labelApp.listPrinters();
  } catch (e) { printers = []; }
  sel.innerHTML = "";
  if (!printers.length){
    sel.innerHTML = '<option value="">（未找到打印机，检查驱动/连线后刷新）</option>';
    $("printerHint").textContent = "没找到系统打印机。装好斑马驱动、开机连线后点「刷新打印机」。";
    return;
  }
  printers.forEach(function(p){
    var opt = document.createElement("option");
    opt.value = p.name;
    opt.textContent = p.displayName + (p.isDefault ? "（系统默认）" : "");
    sel.appendChild(opt);
  });
  var saved = null;
  try { saved = localStorage.getItem("labelEditorPrinter"); } catch (e) {}
  var pick = pickPrinter(printers, saved);
  sel.value = pick.name;
  $("printerHint").textContent = "已选：" + pick.name + "。点「直接打印」不弹对话框，纸张按标签总宽高自动设置。";
}
$("printerSelect").addEventListener("change", function(){
  try { localStorage.setItem("labelEditorPrinter", this.value); } catch (e) {}
  $("printerHint").textContent = "已选：" + this.value + "。点「直接打印」不弹对话框，纸张按标签总宽高自动设置。";
  status("打印机已切换为 " + this.value);
});
$("btnRefreshPrinters").onclick = async function(){
  await loadPrinters();
  status(printers.length ? "找到 " + printers.length + " 台打印机，已选 " + selectedPrinter() : "未找到打印机，检查驱动/连线");
};
$("btnPrintDirect").onclick = function(){ printLabels(false, "silent"); };

/* ================= 打印 ================= */
function printLabelHTML(row){
  var L = doc.label;
  var inner = doc.elements.map(function(el){
    return '<div class="el el-' + el.type + '" style="left:' + el.x + "mm;top:" + el.y + "mm;width:" + el.w + "mm;height:" + el.h + 'mm">' +
      elInnerHTML(el, row, true) + "</div>";
  }).join("");
  return '<div class="print-label" style="width:' + L.w + "mm;height:" + L.h + 'mm">' + inner + "</div>";
}
/* mode: "silent" 直打所选打印机（默认）；"dialog" 弹系统预览/对话框（备用） */
async function printLabels(batch, mode){
  var L = doc.label;
  var labels = [];
  if (batch){
    if (!dataRows.length) return alert("先载入批量数据");
    dataRows.forEach(function(row){ for (var i = 0; i < qtyOf(row); i++) labels.push(row); });
  } else if (dataRows.length) {
    for (var i = 0; i < L.copies; i++) labels.push(currentRowObj());
  } else {
    for (var j = 0; j < L.copies; j++) labels.push(null);
  }
  var totalW = totalWidth(), rowH = L.h + L.rowGap;
  var html = "";
  for (var r = 0; r < labels.length; r += L.cols){
    html += '<div class="print-row" style="width:' + totalW + "mm;height:" + rowH + 'mm">';
    for (var c = 0; c < L.cols && r + c < labels.length; c++){
      html += '<div style="position:absolute;left:' + (c * (L.w + L.colGap) + L.offsetX) + "mm;top:" + L.offsetY + 'mm">' +
        printLabelHTML(labels[r + c]) + "</div>";
    }
    html += "</div>";
  }
  $("printRoot").innerHTML = html;
  $("pageStyle").textContent = "@page { size: " + totalW + "mm " + rowH + "mm; margin: 0; }";
  var isElectron = !!(window.labelApp && window.labelApp.isElectron && window.labelApp.printSilent);
  var deviceName = selectedPrinter();
  if (mode !== "dialog" && isElectron && deviceName){
    status("正在直接打印 " + labels.length + " 张到 " + deviceName + "（纸 " + totalW + "×" + rowH + "mm）…");
    var r = await window.labelApp.printSilent({ deviceName: deviceName, pageWidthMm: totalW, pageHeightMm: rowH });
    if (r.success) status("已发送 " + labels.length + " 张到 " + deviceName + "（纸 " + totalW + "×" + rowH + "mm）");
    else status("直打失败：" + (r.failureReason || "未知原因") + "。检查打印机开机/纸张，或点「预览/对话框」备用打印");
    return r;
  }
  if (mode !== "dialog" && isElectron && !deviceName)
    status("未选打印机，先在右侧选斑马 GK888t（没找到就刷新）；本次改用对话框打印");
  else
    status("打印 " + labels.length + " 张，纸宽 " + totalW + "mm × 高 " + rowH + "mm。对话框选同尺寸纸、边距无、缩放100%、关页眉页脚");
  if (isElectron){
    var r2 = await window.labelApp.printDialog({ deviceName: deviceName, pageWidthMm: totalW, pageHeightMm: rowH });
    if (r2.success) status("已通过对话框发送打印（纸 " + totalW + "×" + rowH + "mm）");
    return r2;
  }
  setTimeout(function(){ window.print(); }, 60);
}
$("btnPrintBatch").onclick = function(){ printLabels(true, "silent"); };
$("btnPrintBatchDialog").onclick = function(){ printLabels(true, "dialog"); };

/* ================= 初始化 ================= */
/* 旧版默认模板（字号偏小）指纹：未改动过就自动换新排版，改过的模板不动 */
function isOldDefaultTemplate(d){
  if (!d.label || d.label.w !== 50 || d.label.h !== 30 || d.elements.length !== 4) return false;
  var texts = d.elements.map(function(e){ return e.text; }).join("|");
  var sizes = d.elements.map(function(e){ return e.fontSize; }).join(",");
  return texts === "{FNSKU}|X000EXAMPLE|{产品名}|Made in China" && sizes === "11,11,9,10";
}
(function init(){
  var migrated = false;
  try {
    var saved = localStorage.getItem("labelEditorDoc");
    if (saved){
      var parsed = JSON.parse(saved);
      if (parsed.label && Array.isArray(parsed.elements) && parsed.elements.length){
        if (isOldDefaultTemplate(parsed)){ doc = amazonTemplate(); migrated = true; }
        else {
          doc = parsed;
          uid = doc.elements.reduce(function(m, e){ return Math.max(m, parseInt(String(e.id).slice(2), 10) + 1 || 1); }, 1);
        }
      }
    }
  } catch (e) {}
  render();
  loadPrinters();
  setTimeout(function(){ $("zoomFit").click(); }, 50);
  status(migrated ? "已自动升级为新排版 FNSKU 模板（大字版）；批量打印点上方「批量数据」"
                  : "就绪。默认亚马逊 FNSKU 模板，条码自动铺满；批量打印点上方「批量数据」");
})();
