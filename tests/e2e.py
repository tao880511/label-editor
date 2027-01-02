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

        # 2. Arrow key nudge + undo/redo
        orig_x = float(page.locator("#elX").input_value())
        page.keyboard.press("ArrowRight")
        assert abs(float(page.locator("#elX").input_value()) - (orig_x + 0.5)) < 1e-6
        page.keyboard.press("Control+z")
        assert abs(float(page.locator("#elX").input_value()) - orig_x) < 1e-6
        page.keyboard.press("Control+y")
        assert abs(float(page.locator("#elX").input_value()) - (orig_x + 0.5)) < 1e-6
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

        assert not errors, f"Runtime errors detected: {errors}"
        print("E2E OK: 8 PDF pages, single-line font height, barcode/QR/placeholder block, bad template reject, batch caps, GBK CSV, multi-sheet Excel, 0 errors!")
        browser.close()


if __name__ == "__main__":
    run()
