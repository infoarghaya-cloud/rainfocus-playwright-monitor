import unittest
from playwright.sync_api import sync_playwright

class BrowserSmokeTests(unittest.TestCase):
    def test_chromium_can_open_and_interact_with_a_page(self):
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            try:
                page = browser.new_page()
                page.set_content("<title>Python agent smoke test</title><button>Continue</button><p id='state'>Ready</p>")
                page.get_by_role("button", name="Continue").click()
                self.assertEqual(page.title(), "Python agent smoke test")
                self.assertEqual(page.locator("#state").inner_text(), "Ready")
            finally:
                browser.close()

if __name__ == "__main__":
    unittest.main()