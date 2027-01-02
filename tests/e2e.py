import base64
import os
import re
import tempfile
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX_URL = "file://" + os.path.join(ROOT, "app", "index.html")


def run():
    save_docs = os.environ.get("SAVE_SCREENSHOTS") == "1"
    shot_dir = os.path.join(ROOT, "docs", "screenshots")
    if save_docs:
        os.makedirs(shot_dir, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path="/usr/bin/google-chrome", headless=True)
        page = browser.new_page(viewport={"width": 1400, "height": 900})
        errors = []
        page.on("pageerror", lambda err: errors.append(f"pageerror: {err}"))
        page.on("console", lambda msg: errors.append(f"console.{msg.type}: {msg.text}") if msg.type == "error" else None)

        page.goto(INDEX_URL)
        page.wait_for_timeout(300)
        page.evaluate("""() => {
            window.print = () => {};
            window.alert = (m) => { window.__lastAlert = m; };
            window.confirm = (m) => { window.__lastConfirm = m; return true; };
        }""")

        # 1. Default template & 8 handles
        assert page.locator("#labelCanvas .el").count() == 4
        page.locator("#labelCanvas .el").nth(1).click()
        assert page.locator("#labelCanvas .el.selected .handle").count() == 8
        assert page.evaluate("document.getElementById('qrProps').offsetParent === null")
        assert page.evaluate("document.getElementById('shapeProps').offsetParent === null")

        # 2. Arrow key nudge (0.1mm / Shift+1mm) + undo/redo
        orig_x = float(page.locator("#elX").input_value())
        page.keyboard.press("ArrowRight")
        assert abs(float(page.locator("#elX").input_value()) - (orig_x + 0.1)) < 1e-6
        page.keyboard.press("Control+z")
        assert abs(float(page.locator("#elX").input_value()) - orig_x) < 1e-6
        page.keyboard.press("Control+y")
        assert abs(float(page.locator("#elX").input_value()) - (orig_x + 0.1)) < 1e-6
        page.keyboard.press("Shift+ArrowRight")
        assert abs(float(page.locator("#elX").input_value()) - (orig_x + 1.1)) < 1e-6
        page.keyboard.press("Control+z")
        page.keyboard.press("Control+z")

        # 3. Ctrl+Z inside textarea must NOT undo canvas element state
        count_before = page.locator("#labelCanvas .el").count()
        page.locator("#elText").focus()
        page.keyboard.press("Control+z")
        assert page.locator("#labelCanvas .el").count() == count_before
        page.locator("#labelCanvas").click(position={"x": 2, "y": 2})

        # 4. Grid toggle & main screenshot
        page.click("#btnGrid")
        assert page.locator("#canvasGrid").count() == 1
        page.locator("#labelCanvas .el").nth(1).click()
        page.wait_for_timeout(150)
        if save_docs:
            page.screenshot(path=os.path.join(shot_dir, "main.png"))
        page.click("#btnGrid")
        assert page.locator("#canvasGrid").count() == 0

        # 5. Add shape + rotate 90
        page.click('[data-add="shape"]')
        page.select_option("#elShape", "ellipse")
        page.select_option("#elFill", "solid")
        w_before = float(page.locator("#elW").input_value())
        h_before = float(page.locator("#elH").input_value())
        page.click("#btnRotate90")
        assert abs(float(page.locator("#elW").input_value()) - h_before) < 1e-6
        assert abs(float(page.locator("#elH").input_value()) - w_before) < 1e-6
        page.keyboard.press("Delete")

        # 6. Preset 100x100 template (check QR 4-module quiet zone & autofit non-clipping)
        page.select_option("#presetSelect", "shipping100x100")
        page.wait_for_timeout(150)
        assert page.locator("#labelW").input_value() == "100"
        assert page.locator(".el-text-inner.invert").count() == 1
        assert page.locator('.el-qrcode-inner svg[viewBox^="-4 -4 "]').count() == 1
        fits = page.evaluate("""() => {
          const el = window._labelApp.getDoc().elements[2];
          const div = document.querySelector(`[data-id="${el.id}"]`);
          const span = div.querySelector("span");
          return span.getBoundingClientRect().width <= div.getBoundingClientRect().width;
        }""")
        assert fits, "AutoFit text overflowed its bounding box!"

        # Switch back to amazon2
        page.click("#btnAmazon")
        page.wait_for_timeout(150)

        # 7. Batch drawer docked (statusBar remains visible) + sample data + row selection
        page.click("#btnExcel")
        page.click("#btnSampleData")
        page.wait_for_timeout(150)
        status_box = page.locator("#statusBar").bounding_box()
        drawer_box = page.locator("#excelDrawer").bounding_box()
        assert status_box is not None and drawer_box is not None
        assert status_box["y"] >= drawer_box["y"] + drawer_box["height"] - 1
        assert page.locator("#dataFieldsBar .field-chip").count() == 3
        if save_docs:
            page.screenshot(path=os.path.join(shot_dir, "batch.png"))

        # 8. Preview modal paging + Escape close
        page.click("#btnPrintBatchDialog")
        page.wait_for_timeout(150)
        assert not page.locator("#previewModal").is_hidden()
        summary = page.locator("#previewSummary").text_content()
        assert "102×32mm" in summary and "8 页 / 15 张" in summary, summary
        assert page.locator("#previewPageLabel").text_content() == "第 1 / 8 页"
        if save_docs:
            page.screenshot(path=os.path.join(shot_dir, "preview.png"))
        page.click("#btnPreviewNext")
        assert page.locator("#previewPageLabel").text_content() == "第 2 / 8 页"
        page.keyboard.press("Escape")
        assert page.locator("#previewModal").is_hidden()

        # 9. Multi-page PDF export test (15 labels / 2 cols = exact 8 pages)
        page.evaluate("window._labelApp.printLabels(true, 'dialog')")
        page.wait_for_timeout(120)
        assert page.locator("#printRoot .print-row").count() == 8
        pdf_bytes = page.pdf(prefer_css_page_size=True, print_background=True)
        pdf_pages = len(re.findall(rb"/Type\s*/Page\b", pdf_bytes))
        assert pdf_pages == 8, f"Expected 8 PDF pages, got {pdf_pages}"
        page.evaluate("window.dispatchEvent(new Event('afterprint'))")

        # 10. Uncheck row 2 + verify only row 1 (10 labels = 5 pages) builds
        page.locator(".row-chk").nth(1).uncheck()
        assert "共 10 张" in page.locator("#dataInfo").text_content()
        page.evaluate("window._labelApp.printLabels(true, 'dialog')")
        page.wait_for_timeout(100)
        assert page.locator("#printRoot .print-row").count() == 5
        page.evaluate("window.dispatchEvent(new Event('afterprint'))")

        # 11. Invalid barcode blocking in batch print & preview
        page.locator("#dataText").fill("FNSKU\t产品名\t数量\n中文非法\tTest\t2\n")
        page.click("#btnParseData")
        res_block = page.evaluate("window._labelApp.printLabels(true, 'silent')")
        assert res_block and res_block.get("blocked") is True
        assert "已拦截打印" in page.evaluate("window.__lastAlert")
        page.click("#btnPrintBatchDialog")
        assert page.locator("#btnPreviewPrint").is_disabled()
        assert page.locator("#btnPreviewPDF").is_disabled()
        page.keyboard.press("Escape")

        # 12. Batch max cap (>5000) & confirm (>300)
        many_rows = "\n".join([f"X000{i:04d}\tItem {i}\t500" for i in range(11)])
        page.locator("#dataText").fill("FNSKU\t产品名\t数量\n" + many_rows)
        page.click("#btnParseData")
        assert "超出单次上限" in page.locator("#dataInfo").text_content()
        res_over = page.evaluate("window._labelApp.printLabels(true, 'silent')")
        assert res_over is None
        assert "上限" in page.evaluate("window.__lastAlert")

        # Confirm prompt for >300 labels
        page.locator("#dataText").fill("FNSKU\t产品名\t数量\nX0000001\tItem\t350")
        page.click("#btnParseData")
        page.evaluate("window.__lastConfirm = ''; window._labelApp.printLabels(true, 'dialog')")
        assert "350 张" in page.evaluate("window.__lastConfirm")
        page.evaluate("window.dispatchEvent(new Event('afterprint'))")

        # 13. Bad template rejection (cols=0 must throw without corrupting doc)
        bad_err = page.evaluate("""() => {
          try {
            window._labelApp.loadTemplateContent(JSON.stringify({ label: { w: 50, h: 30, cols: 0 }, elements: [] }));
            return null;
          } catch (e) { return e.message; }
        }""")
        assert bad_err and "cols" in bad_err
        assert page.evaluate("window._labelApp.getDoc().label.cols") == 2

        # 14. GBK CSV upload via #fileFallback
        with tempfile.NamedTemporaryFile(suffix=".csv", delete=False) as tf:
            gbk_path = tf.name
            gbk_text = 'FNSKU,产品名,数量\nX009GBK,"测试花架, 黑色",2\n'
            tf.write(gbk_text.encode("gb18030"))
        try:
            with page.expect_file_chooser() as fc_info:
                page.click("#btnOpenData")
            fc_info.value.set_files(gbk_path)
            page.wait_for_timeout(200)
            table_txt = page.locator("#dataTableWrap").text_content()
            assert "测试花架, 黑色" in table_txt, table_txt
            assert "X009GBK" in table_txt
            assert page.locator("#sheetSwitchWrap").is_hidden()
        finally:
            os.unlink(gbk_path)

        # 15. Multi-sheet Excel (.xlsx) upload and sheet switching
        xlsx_b64 = page.evaluate("""() => {
          const wb = XLSX.utils.book_new();
          const ws1 = XLSX.utils.aoa_to_sheet([["FNSKU", "产品名", "数量"], ["X001S1", "Sheet1 Item", 1]]);
          const ws2 = XLSX.utils.aoa_to_sheet([["FNSKU", "产品名", "数量"], ["X002S2", "Sheet2 Item", 3]]);
          XLSX.utils.book_append_sheet(wb, ws1, "汇总表");
          XLSX.utils.book_append_sheet(wb, ws2, "今日发货");
          return XLSX.write(wb, { type: "base64", bookType: "xlsx" });
        }""")
        with tempfile.NamedTemporaryFile(suffix=".xlsx", delete=False) as tf:
            xlsx_path = tf.name
            tf.write(base64.b64decode(xlsx_b64))
        try:
            with page.expect_file_chooser() as fc_info:
                page.click("#btnOpenData")
            fc_info.value.set_files(xlsx_path)
            page.wait_for_timeout(200)
            assert not page.locator("#sheetSwitchWrap").is_hidden()
            assert "X001S1" in page.locator("#dataTableWrap").text_content()
            assert "汇总表" in page.locator("#dataInfo").text_content()
            page.select_option("#sheetSelect", "今日发货")
            page.wait_for_timeout(120)
            assert "X002S2" in page.locator("#dataTableWrap").text_content()
            assert "今日发货" in page.locator("#dataInfo").text_content()
        finally:
            os.unlink(xlsx_path)

        # 16. Oversized QR code blocking & unmatched placeholder blocking
        page.click('[data-add="qrcode"]')
        page.locator("#elText").fill("A" * 4000)
        page.locator("#elText").dispatch_event("change")
        qr_block = page.evaluate("window._labelApp.printLabels(true, 'silent')")
        assert qr_block and qr_block.get("blocked") is True
        assert "二维码" in page.evaluate("window.__lastAlert")
        page.click("#btnPrintBatchDialog")
        assert page.locator("#btnPreviewPrint").is_disabled()
        page.keyboard.press("Escape")
        page.locator("#labelCanvas .el.selected").click()
        page.keyboard.press("Delete")

        # Unmatched placeholder {不存在列} while batch data is loaded must block print
        page.click('[data-add="text"]')
        page.locator("#elText").fill("{不存在列}")
        page.locator("#elText").dispatch_event("change")
        ph_block = page.evaluate("window._labelApp.printLabels(true, 'silent')")
        assert ph_block and ph_block.get("blocked") is True
        assert "{不存在列}" in page.evaluate("window.__lastAlert")
        page.click("#btnPrintBatchDialog")
        assert page.locator("#btnPreviewPrint").is_disabled()
        page.keyboard.press("Escape")

        # 17. Single-line autofit: increasing fontSize raises vertical glyph height without wrapping or overflow
        page.click("#btnAmazon")
        page.wait_for_timeout(150)
        page.locator("#labelCanvas .el").nth(2).click()
        page.locator("#elText").fill('New - Corner Plant Stand 27" Tall, Black Metal')
        page.locator("#elText").dispatch_event("change")
        page.wait_for_timeout(100)
        m1 = page.evaluate("""() => {
          const el = window._labelApp.getDoc().elements[2];
          const div = document.querySelector(`[data-id="${el.id}"]`);
          const span = div.querySelector("span");
          const dr = div.getBoundingClientRect();
          const sr = span.getBoundingClientRect();
          const cs = getComputedStyle(span);
          return {
            fs: parseFloat(cs.fontSize),
            whiteSpace: cs.whiteSpace,
            transform: span.style.transform || "",
            divW: dr.width, spanW: sr.width, spanH: sr.height
          };
        }""")
        assert m1["whiteSpace"] == "pre", f"Unexpected whiteSpace: {m1}"
        assert m1["spanW"] <= m1["divW"] + 0.5, f"Autofit overflowed before resize: {m1}"
        assert m1["spanH"] <= m1["fs"] * 1.45, f"Wrapped into multiple lines: {m1}"

        page.locator("#elFont").fill("13.5")
        page.locator("#elFont").dispatch_event("change")
        page.wait_for_timeout(100)
        m2 = page.evaluate("""() => {
          const el = window._labelApp.getDoc().elements[2];
          const div = document.querySelector(`[data-id="${el.id}"]`);
          const span = div.querySelector("span");
          const dr = div.getBoundingClientRect();
          const sr = span.getBoundingClientRect();
          const cs = getComputedStyle(span);
          return {
            fs: parseFloat(cs.fontSize),
            whiteSpace: cs.whiteSpace,
            transform: span.style.transform || "",
            divW: dr.width, spanW: sr.width, spanH: sr.height
          };
        }""")
        assert m2["fs"] > m1["fs"] * 1.05, f"Font height did not increase as expected: before={m1}, after={m2}"
        assert "scaleX(" in m2["transform"], f"Expected scaleX horizontal compression: {m2}"
        assert m2["spanW"] <= m2["divW"] + 0.5, f"Autofit overflowed after fontSize bump: {m2}"
        assert m2["spanH"] <= m2["fs"] * 1.45, f"Text wrapped after fontSize bump: {m2}"

        # 18. Transparent barcode/QR SVGs (no white fill rect) + Search & one-click delete + Undo
        page.click("#btnAmazon")
        page.wait_for_timeout(120)
        bc_html = page.locator(".el-barcode-svgwrap").first.inner_html()
        assert 'fill="#fff"' not in bc_html and 'fill="#ffffff"' not in bc_html, f"Barcode still has white background: {bc_html}"
        page.click('[data-add="qrcode"]')
        qr_html = page.locator(".el-qrcode-inner").first.inner_html()
        assert 'fill="#fff"' not in qr_html and 'fill="#ffffff"' not in qr_html, f"QR still has white background: {qr_html}"
        page.keyboard.press("Delete")

        el_count_before = len(page.evaluate("window._labelApp.getDoc().elements"))
        page.locator("#textSearchInput").fill("Made in China")
        page.wait_for_timeout(80)
        assert page.locator("#labelCanvas .el.search-hit").count() == 1
        page.click("#btnDeleteMatched")
        page.wait_for_timeout(80)
        assert len(page.evaluate("window._labelApp.getDoc().elements")) == el_count_before - 1
        page.keyboard.press("Control+z")
        page.wait_for_timeout(80)
        assert len(page.evaluate("window._labelApp.getDoc().elements")) == el_count_before

        # 19. Interactive Image Crop modal + strip white bg + Synthetic 2-page PDF drop/auto-trim/editable delete
        img_data_url = page.evaluate("""() => {
          const cv = document.createElement("canvas");
          cv.width = 100; cv.height = 100;
          const ctx = cv.getContext("2d");
          ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 100, 100);
          ctx.fillStyle = "#000"; ctx.fillRect(20, 10, 60, 30);
          return cv.toDataURL("image/png");
        }""")
        page.evaluate("""(src) => {
          const dt = new DataTransfer();
          fetch(src).then(r => r.blob()).then(b => {
            dt.items.add(new File([b], "crop-test.png", { type: "image/png" }));
            window.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt }));
          });
        }""", img_data_url)
        page.wait_for_timeout(150)
        page.click("#btnCropImage")
        page.wait_for_selector("#cropModal:not([hidden])", timeout=5000)
        page.click("#btnCropAutoTrim")
        page.click("#btnCropConfirm")
        page.wait_for_selector("#cropModal[hidden]", state="attached", timeout=5000)
        cropped_el = page.evaluate("window._labelApp.getDoc().elements.slice(-1)[0]")
        assert cropped_el["h"] < 10, f"Expected image height shrunk after bottom-blank auto-trim, got {cropped_el}"
        page.keyboard.press("Delete")

        # Build a valid minimal 2-page PDF cleanly to test PDF drop + auto-trim + multi-page split/delete
        def build_two_page_pdf():
            objs = []
            objs.append(b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n")
            objs.append(b"2 0 obj\n<< /Type /Pages /Kids [3 0 R 6 0 R] /Count 2 >>\nendobj\n")
            objs.append(b"3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 288 432] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n")
            objs.append(b"4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n")
            s1 = b"0 0 0 rg 20 350 200 40 re f BT /F1 12 Tf 20 320 Td (RemoveMeAddr) Tj 20 290 Td (FBA_UNIT_001) Tj ET"
            objs.append(f"5 0 obj\n<< /Length {len(s1)} >>\nstream\n".encode() + s1 + b"\nendstream\nendobj\n")
            objs.append(b"6 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 288 432] /Resources << /Font << /F1 4 0 R >> >> /Contents 7 0 R >>\nendobj\n")
            s2 = b"0 0 0 rg 20 350 200 40 re f BT /F1 12 Tf 20 320 Td (RemoveMeAddr) Tj 20 290 Td (FBA_UNIT_002) Tj ET"
            objs.append(f"7 0 obj\n<< /Length {len(s2)} >>\nstream\n".encode() + s2 + b"\nendstream\nendobj\n")
            out = bytearray(b"%PDF-1.4\n")
            offsets = [0]
            for obj in objs:
                offsets.append(len(out))
                out.extend(obj)
            xref_pos = len(out)
            out.extend(f"xref\n0 {len(offsets)}\n0000000000 65535 f \n".encode())
            for off in offsets[1:]:
                out.extend(f"{off:010d} 00000 n \n".encode())
            out.extend(f"trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode())
            return bytes(out)

        pdf_b64 = base64.b64encode(build_two_page_pdf()).decode()
        page.evaluate("""(b64) => {
          const bin = atob(b64), u8 = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
          const dt = new DataTransfer();
          dt.items.add(new File([u8], "test-fba.pdf", { type: "application/pdf" }));
          window.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt }));
        }""", pdf_b64)
        page.wait_for_selector("#cropModal:not([hidden])", timeout=10000)
        page.click("#btnCropAutoTrim")
        page.click("#btnPdfApplyCanvas")
        page.wait_for_selector("#cropModal[hidden]", state="attached", timeout=10000)
        pdf_doc = page.evaluate("window._labelApp.getDoc()")
        assert pdf_doc["label"]["h"] < 80, f"PDF auto-trim did not reduce height: {pdf_doc['label']}"
        assert len(page.evaluate("window._labelApp.getDataRows()")) == 2
        page.locator("#textSearchInput").fill("RemoveMeAddr")
        page.wait_for_timeout(80)
        assert page.locator("#labelCanvas .el.search-hit").count() == 1
        page.click("#btnDeleteMatched")
        page.wait_for_timeout(80)
        assert all("RemoveMeAddr" not in el.get("text", "") for el in page.evaluate("window._labelApp.getDoc().elements"))
        page.click("#btnPrintDialog")
        assert "第 1 / 2 页" in page.locator("#previewPageLabel").text_content()
        page.keyboard.press("Escape")

        # 20. Dragging a DLabel .ddl XML template loads paper cols, barcode, entities, and autofit text
        ddl_xml = """<?xml version="1.0" encoding="utf-8"?>
<DLabel version="3.2.8" source="pc">
  <paper w="50" h="30" colcount="2" colspacing="2" horoffset="0" veroffset="0" />
  <drawobj itemtype="7" barcodetype="CODE_128" l="2.80" t="1.42" w="45.97" h="16.52" fontsize="9" textposition="0">
    <textlist><text value="X005CPJR5N" datasource="0" sourcetext="1" /></textlist>
  </drawobj>
  <drawobj itemtype="5" l="2.30" t="18.44" w="46.47" h="5.03" fontsize="10" alignment="3" fontfamily="微软雅黑">
    <textlist><text value="New - Aobrodzo Corner Plant Stand 27&quot; Tall, Black Metal" datasource="0" sourcetext="0" /></textlist>
  </drawobj>
  <drawobj itemtype="5" l="25.66" t="23.76" w="22.23" h="4.50" fontsize="9" alignment="4" fontfamily="微软雅黑">
    <textlist><text value="Made in China" datasource="0" sourcetext="1" /></textlist>
  </drawobj>
</DLabel>"""
        page.evaluate("""(xmlText) => {
          const dt = new DataTransfer();
          dt.items.add(new File([xmlText], "u-leg.ddl", { type: "text/xml" }));
          window.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt }));
        }""", ddl_xml)
        page.wait_for_timeout(120)
        ddl_doc = page.evaluate("window._labelApp.getDoc()")
        assert ddl_doc["label"]["w"] == 50 and ddl_doc["label"]["h"] == 30, f"Unexpected DLabel paper: {ddl_doc['label']}"
        assert ddl_doc["label"]["cols"] == 2 and ddl_doc["label"]["colGap"] == 2
        assert len(page.evaluate("window._labelApp.getDataRows()")) == 0, "DLabel drop should clear active PDF batch"
        assert len(ddl_doc["elements"]) == 3
        assert ddl_doc["elements"][0]["type"] == "barcode" and ddl_doc["elements"][0]["text"] == "X005CPJR5N"
        assert ddl_doc["elements"][1]["autoFit"] is True and '27"' in ddl_doc["elements"][1]["text"]
        assert ddl_doc["elements"][2]["align"] == "right" and ddl_doc["elements"][2]["text"] == "Made in China"

        # 21. PDF crisp 203 DPI mode + image btnCrispImage produce zero gray/alpha-fringe pixels and img.crisp
        page.evaluate("""(b64) => {
          const bin = atob(b64), u8 = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
          const dt = new DataTransfer();
          dt.items.add(new File([u8], "crisp-box.pdf", { type: "application/pdf" }));
          window.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt }));
        }""", pdf_b64)
        page.wait_for_selector("#cropModal:not([hidden])", timeout=10000)
        assert page.locator("#cropTargetDpi").input_value() == "203"
        page.click("#btnCropAutoTrim")
        page.click("#btnPdfApplyCanvas")
        page.wait_for_selector("#cropModal[hidden]", state="attached", timeout=10000)
        crisp_stats = page.evaluate("""async () => {
          const doc = window._labelApp.getDoc();
          const imgEl = doc.elements.find(e => e.type === "image");
          const im = new Image();
          await new Promise(r => { im.onload = r; im.src = imgEl.src; });
          const cv = document.createElement("canvas");
          cv.width = im.naturalWidth; cv.height = im.naturalHeight;
          const ctx = cv.getContext("2d");
          ctx.drawImage(im, 0, 0);
          const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
          let grayOrSemiAlpha = 0;
          for (let i = 0; i < d.length; i += 4) {
            const a = d[i + 3];
            const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
            if (a !== 0 && !(a === 255 && (lum <= 2 || lum >= 253))) grayOrSemiAlpha++;
          }
          return {
            crisp: imgEl.crisp,
            hasDomCrispClass: !!document.querySelector("#labelCanvas .el-image-inner img.crisp"),
            px: [cv.width, cv.height],
            effDpi: +(cv.width / (imgEl.w / 25.4)).toFixed(1),
            grayOrSemiAlpha
          };
        }""")
        assert crisp_stats["crisp"] is True and crisp_stats["hasDomCrispClass"] is True
        assert 195 <= crisp_stats["effDpi"] <= 212, f"Expected ~203 DPI bitmap, got {crisp_stats}"
        assert crisp_stats["grayOrSemiAlpha"] == 0, f"Expected 0 gray/semi-alpha pixels, got {crisp_stats}"

        # Also test #btnCrispImage on a dropped fuzzy anti-aliased PNG image
        page.evaluate("""() => {
          const cv = document.createElement("canvas");
          cv.width = 400; cv.height = 120;
          const ctx = cv.getContext("2d");
          ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 400, 120);
          ctx.fillStyle = "#666"; ctx.font = "bold 40px sans-serif";
          ctx.fillText("CARTON", 20, 75);
          const dt = new DataTransfer();
          cv.toBlob(b => {
            dt.items.add(new File([b], "fuzzy.png", { type: "image/png" }));
            window.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt }));
          });
        }""")
        page.wait_for_timeout(150)
        page.click("#btnCrispImage")
        page.wait_for_timeout(150)
        sh_res = page.evaluate("""async () => {
          const el = window._labelApp.getDoc().elements.slice(-1)[0];
          const im = new Image();
          await new Promise(r => { im.onload = r; im.src = el.src; });
          const cv = document.createElement("canvas");
          cv.width = im.naturalWidth; cv.height = im.naturalHeight;
          const ctx = cv.getContext("2d");
          ctx.drawImage(im, 0, 0);
          const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
          let gray = 0;
          for (let i = 0; i < d.length; i += 4) {
            if (d[i+3] !== 0 && !(d[i+3] === 255 && (d[i] === 0 || d[i] === 255))) gray++;
          }
          return { crisp: el.crisp, gray };
        }""")
        assert sh_res["crisp"] is True and sh_res["gray"] == 0, f"Unexpected crisp button result: {sh_res}"

        # 25. Image fit mode & monochrome threshold slider re-sharpen losslessly from raw source
        page.select_option("#elImageFit", "cover")
        page.wait_for_timeout(40)
        assert page.locator("#labelCanvas .el-image-inner img.fit-cover").count() == 1
        thresh_res = page.evaluate("""async () => {
          const inp = document.getElementById("elImageThreshold");
          async function setThreshAndCount(v) {
            inp.value = String(v);
            inp.dispatchEvent(new Event("input", { bubbles: true }));
            inp.dispatchEvent(new Event("change", { bubbles: true }));
            await new Promise(r => setTimeout(r, 80));
            const doc = window._labelApp.getDoc();
            const imgs = doc.elements.filter(e => e.type === "image");
            const imgEl = imgs[imgs.length - 1];
            const im = new Image();
            await new Promise(r => { im.onload = r; im.src = imgEl.src; });
            const cv = document.createElement("canvas");
            cv.width = im.naturalWidth; cv.height = im.naturalHeight;
            const ctx = cv.getContext("2d");
            ctx.drawImage(im, 0, 0);
            const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
            let black = 0, gray = 0;
            for (let i = 0; i < d.length; i += 4) {
              const a = d[i + 3];
              const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
              if (a === 255 && lum <= 2) black++;
              else if (a !== 0 && !(a === 255 && lum >= 253)) gray++;
            }
            return { valText: document.getElementById("elImageThresholdVal").textContent, black, gray, thresh: imgEl.threshold };
          }
          const low = await setThreshAndCount(80);
          const high = await setThreshAndCount(200);
          return { low, high };
        }""")
        assert thresh_res["low"]["valText"] == "80" and thresh_res["high"]["valText"] == "200"
        assert thresh_res["low"]["thresh"] == 80 and thresh_res["high"]["thresh"] == 200
        assert thresh_res["low"]["gray"] == 0 and thresh_res["high"]["gray"] == 0
        assert thresh_res["high"]["black"] > thresh_res["low"]["black"], f"Expected threshold 200 to recover more dark pixels than 80: {thresh_res}"

        # 24. Locked element allows selection & duplicate (#btnDupEl & Ctrl+D) into unlocked copy while blocking edits/delete
        before_lock_cnt = len(page.evaluate("window._labelApp.getDoc().elements"))
        locked_id = page.evaluate("(() => { const imgs = window._labelApp.getDoc().elements.filter(e => e.type === 'image'); return imgs[imgs.length - 1].id; })()")
        page.click("#btnToggleLock")
        page.wait_for_selector("#lockedPropNotice:not([hidden])", timeout=3000)
        assert page.locator("#elW").is_disabled() is True
        page.keyboard.press("Delete")
        assert len(page.evaluate("window._labelApp.getDoc().elements")) == before_lock_cnt
        page.click("#btnDupEl")
        page.wait_for_timeout(40)
        dup_doc = page.evaluate("window._labelApp.getDoc()")
        assert len(dup_doc["elements"]) == before_lock_cnt + 1
        assert dup_doc["elements"][-1].get("locked", False) is False
        assert page.locator("#elW").is_disabled() is False
        page.locator('#labelCanvas .el[data-id="' + locked_id + '"]').click(position={"x": 12, "y": 2})
        page.keyboard.press("Control+d")
        page.wait_for_timeout(40)
        dup_doc2 = page.evaluate("window._labelApp.getDoc()")
        assert len(dup_doc2["elements"]) == before_lock_cnt + 2
        assert dup_doc2["elements"][-1].get("locked", False) is False

        # 22. All 5 new barcode types + 203/300 DPI dot-width hint & narrow-bar print blocking
        tpl_203 = """{
          "label": { "w": 50, "h": 30, "cols": 1, "colGap": 2, "rowGap": 2, "offsetX": 0, "offsetY": 0, "copies": 3, "color": false, "printerDpi": 203 },
          "elements": [
            { "id": "el1", "type": "barcode", "barcodeType": "upca", "text": "01234567890", "x": 3, "y": 4, "w": 42, "h": 18, "showText": true }
          ]
        }"""
        page.evaluate("""(txt) => {
          const dt = new DataTransfer();
          dt.items.add(new File([txt], "barcodes.json", { type: "application/json" }));
          window.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt }));
        }""", tpl_203)
        page.wait_for_timeout(80)
        page.locator('#labelCanvas .el[data-id="el1"]').click()
        for btype, sample in [
            ("upca", "01234567890"),
            ("ean8", "9638507"),
            ("itf", "12345678901234"),
            ("pdf417", "Batch-2027 中文"),
            ("datamatrix", "DM-00123-CN"),
        ]:
            page.select_option("#elBarcodeType", btype)
            page.fill("#elText", sample)
            page.locator("#elText").dispatch_event("change")
            page.wait_for_timeout(30)
            svg_nodes = page.locator('#labelCanvas .el[data-id="el1"] svg path, #labelCanvas .el[data-id="el1"] svg rect').count()
            assert svg_nodes > 0, f"Barcode {btype} rendered 0 SVG paths/rects"
            assert "点" in (page.locator("#barcodeDotHint").text_content() or "")

        # Odd-length ITF must block print
        page.select_option("#elBarcodeType", "itf")
        page.fill("#elText", "12345")
        page.locator("#elText").dispatch_event("change")
        page.click("#btnPrintDialog")
        assert page.locator("#btnPreviewPrint").is_disabled() is True
        page.click("#btnClosePreview")

        # 203 vs 300 DPI hint and Code 128 narrow-bar (< 1 dot at 203 DPI) blocking
        page.select_option("#elBarcodeType", "code128")
        page.fill("#elText", "CODE128BARCODE99")
        page.fill("#elW", "42")
        page.locator("#elW").dispatch_event("change")
        assert "203 DPI" in (page.locator("#barcodeDotHint").text_content() or "")
        page.evaluate("""() => {
          const el = document.getElementById("printerDpi");
          const d = el && el.closest("details");
          if (d && !d.open) d.querySelector("summary").click();
        }""")
        page.select_option("#printerDpi", "300")
        assert "300 DPI" in (page.locator("#barcodeDotHint").text_content() or "")
        page.select_option("#printerDpi", "203")
        page.fill("#elW", "8")
        page.locator("#elW").dispatch_event("change")
        hint_narrow = page.locator("#barcodeDotHint").text_content() or ""
        assert "不足 203 DPI" in hint_narrow, f"Expected 203 DPI underflow warning, got: {hint_narrow}"
        page.click("#btnPrintDialog")
        assert page.locator("#btnPreviewPrint").is_disabled() is True
        assert page.locator("#btnPreviewZPL").is_disabled() is True
        assert "校验错误" in (page.locator("#previewSummary").text_content() or "")
        page.click("#btnClosePreview")

        # 23. Layer visibility eye toggle hides invalid barcode from canvas & unblocks print, then restores
        page.click("#layerList li .layer-vis")
        page.wait_for_timeout(40)
        assert page.locator("#layerList li.is-hidden-layer").count() == 1
        assert page.locator('#labelCanvas .el[data-id="el1"]').count() == 0
        assert page.evaluate("window._labelApp.getDoc().elements[0].visible") is False
        page.click("#btnPrintDialog")
        page.wait_for_timeout(50)
        assert page.locator("#btnPreviewPrint").is_disabled() is False
        assert page.locator("#btnPreviewZPL").is_disabled() is False
        assert page.locator("#previewSheet .el").count() == 0
        page.click("#btnClosePreview")
        page.click("#layerList li .layer-vis")
        page.wait_for_timeout(40)
        assert page.locator("#layerList li.is-hidden-layer").count() == 0
        assert page.locator('#labelCanvas .el[data-id="el1"]').count() == 1

        # 26. Pure 1-bit ^GFA ZPL II export (^PQ coalescing + RLE round-trip + preview download button)
        page.locator('#labelCanvas .el[data-id="el1"]').click()
        page.fill("#elText", "TEST-ZPL-01")
        page.fill("#elW", "42")
        page.locator("#elW").dispatch_event("change")
        zpl_res = page.evaluate("""async () => {
          const out = await window._labelApp.exportZPL(false, { dryRun: true });
          const hdr = out.zpl.match(/GFA,(\\d+),(\\d+),(\\d+),/);
          if (!hdr) return { ok: false, zpl: out.zpl };
          const total = parseInt(hdr[1], 10), bpr = parseInt(hdr[3], 10);
          const rows = Math.round(total / bpr);
          const hexStart = hdr.index + hdr[0].length;
          const hexEnd = out.zpl.indexOf("^FS", hexStart);
          const raw = window.LabelCore.decodeZplHexRLE(out.zpl.slice(hexStart, hexEnd), bpr, rows);
          let blackBits = 0;
          for (let i = 0; i < raw.length; i++) {
            for (let b = 0; b < 8; b++) if (raw[i] & (1 << b)) blackBits++;
          }
          return { ok: true, zpl: out.zpl, xaCount: out.zpl.split("^XA").length - 1, bytes: raw.length, total, rows, bpr, blackBits };
        }""")
        assert zpl_res["ok"] is True, f"ZPL export failed: {zpl_res}"
        assert zpl_res["xaCount"] == 1, f"Expected 3 copies coalesced into 1 ^XA command: {zpl_res}"
        assert "^XA" in zpl_res["zpl"] and "^PW400" in zpl_res["zpl"] and "^LL256" in zpl_res["zpl"]
        assert "^PQ3" in zpl_res["zpl"] and "^XZ" in zpl_res["zpl"]
        assert zpl_res["bytes"] == zpl_res["total"] and zpl_res["blackBits"] > 100

        page.click("#btnPrintDialog")
        assert page.locator("#btnPreviewZPL").is_disabled() is False
        with page.expect_download() as dl_info:
            page.click("#btnPreviewZPL")
        dl_path = dl_info.value.path()
        with open(dl_path, "r", encoding="utf-8") as zf:
            dl_zpl = zf.read()
        assert "^FO0,0^GFA," in dl_zpl and "^PQ3" in dl_zpl

        assert not errors, f"Runtime errors detected: {errors}"
        print("E2E OK: 8 PDF pages, single-line font height, transparent SVG, image crop, 2-page PDF drop/search/delete, DLabel .ddl import, 203 DPI crisp print, 5 industrial barcodes, DPI dot guard, layer hide, lock dup, image fit/threshold, ZPL ^GFA export, 0 errors!")
        browser.close()


if __name__ == "__main__":
    run()
