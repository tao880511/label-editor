import os
import re
import tempfile
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX_URL = "file://" + os.path.join(ROOT, "app", "index.html")


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path="/usr/bin/google-chrome", headless=True)
        page = browser.new_page(viewport={"width": 1400, "height": 900})
        errors = []
        page.on("pageerror", lambda err: errors.append(f"pageerror: {err}"))
        page.on("console", lambda msg: errors.append(f"console.{msg.type}: {msg.text}") if msg.type == "error" else None)

        page.goto(INDEX_URL)
        page.wait_for_timeout(300)
        page.evaluate("window.print = () => {}; window.alert = (m) => { window.__lastAlert = m; };")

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

        # 4. Grid toggle & screenshot
        page.click("#btnGrid")
        assert page.locator("#canvasGrid").count() == 1
        page.locator("#labelCanvas .el").nth(1).click()
        page.wait_for_timeout(150)
        page.screenshot(path="/tmp/after_main.png")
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

        # 6. Preset 100x100 template
        page.select_option("#presetSelect", "shipping100x100")
        page.wait_for_timeout(150)
        assert page.locator("#labelW").input_value() == "100"
        assert page.locator(".el-text-inner.invert").count() == 1
        fits = page.evaluate("""() => {
          const el = window._labelApp.getDoc().elements[2];
          const div = document.querySelector(`[data-id="${el.id}"]`);
          const span = div.querySelector("span");
          return span.getBoundingClientRect().width <= div.getBoundingClientRect().width;
        }""")
        assert fits, "AutoFit text overflowed its bounding box!"
        page.screenshot(path="/tmp/after_100x100.png")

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
        page.screenshot(path="/tmp/after_excel.png")

        # 8. Preview modal paging + Escape close
        page.click("#btnPrintBatchDialog")
        page.wait_for_timeout(150)
        assert not page.locator("#previewModal").is_hidden()
        summary = page.locator("#previewSummary").text_content()
        assert "102×32mm" in summary and "8 页 / 15 张" in summary, summary
        assert page.locator("#previewPageLabel").text_content() == "第 1 / 8 页"
        page.screenshot(path="/tmp/after_preview.png")
        page.click("#btnPreviewNext")
        assert page.locator("#previewPageLabel").text_content() == "第 2 / 8 页"
        page.keyboard.press("Escape")
        assert page.locator("#previewModal").is_hidden()

        # 9. CRITICAL: Multi-page PDF export test (15 labels / 2 cols = exact 8 pages)
        page.evaluate("window._labelApp.printLabels(true, 'dialog')")
        page.wait_for_timeout(120)
        assert page.locator("#printRoot .print-row").count() == 8
        pdf_bytes = page.pdf(prefer_css_page_size=True, print_background=True)
        pdf_pages = len(re.findall(rb"/Type\s*/Page\b", pdf_bytes))
        assert pdf_pages == 8, f"Expected 8 PDF pages, got {pdf_pages}"

        # 10. Uncheck row 2 + verify only row 1 (10 labels = 5 pages) builds
        page.locator(".row-chk").nth(1).uncheck()
        assert "共 10 张" in page.locator("#dataInfo").text_content()
        page.evaluate("window._labelApp.printLabels(true, 'dialog')")
        page.wait_for_timeout(100)
        assert page.locator("#printRoot .print-row").count() == 5

        # 11. GBK CSV upload via #fileFallback
        with tempfile.NamedTemporaryFile(suffix=".csv", delete=False) as tf:
            gbk_path = tf.name
            gbk_text = 'FNSKU,产品名,数量\nX009GBK,"测试花架, 黑色",2\n'
            tf.write(gbk_text.encode("gb18030"))
        try:
            page.evaluate("""() => {
                const inp = document.getElementById('fileFallback');
                inp.accept = '.xlsx,.xls,.csv,.txt';
            }""")
            # Trigger open-data flow with file chooser
            with page.expect_file_chooser() as fc_info:
                page.click("#btnOpenData")
            fc_info.value.set_files(gbk_path)
            page.wait_for_timeout(200)
            table_txt = page.locator("#dataTableWrap").text_content()
            assert "测试花架, 黑色" in table_txt, table_txt
            assert "X009GBK" in table_txt
        finally:
            os.unlink(gbk_path)

        assert not errors, f"Runtime errors detected: {errors}"
        print("E2E OK: 8 PDF pages verified, GBK CSV verified, 0 runtime errors!")
        browser.close()


if __name__ == "__main__":
    run()
