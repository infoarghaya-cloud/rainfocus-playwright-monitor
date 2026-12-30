import unittest
from agent import validate_http_url, classify_action

class PolicyTests(unittest.TestCase):
    def test_valid_urls(self):
        self.assertEqual(validate_http_url('https://example.com'), 'https://example.com')
        self.assertEqual(validate_http_url('http://localhost:3000'), 'http://localhost:3000')

    def test_rejects_non_http_and_credentials(self):
        for url in ('file:///etc/passwd', 'javascript:alert(1)', 'https://user:pass@example.com'):
            with self.assertRaises(ValueError):
                validate_http_url(url)

    def test_blocked_actions(self):
        self.assertEqual(classify_action('Delete account'), 'blocked')
        self.assertEqual(classify_action('Pay now'), 'blocked')

    def test_human_review_actions(self):
        self.assertEqual(classify_action('Apply now'), 'human_review')
        self.assertEqual(classify_action('Continue', 'submit', 'button'), 'human_review')

    def test_normal_actions(self):
        self.assertEqual(classify_action('Open about page', '', 'a'), 'normal')

if __name__ == '__main__':
    unittest.main()