import os
import unittest
from unittest.mock import patch

from chat_agent import OpenAICompatibleClient, TOOLS, SYSTEM_PROMPT


class ChatAgentConfigTests(unittest.TestCase):
    def test_tools_are_fixed_and_do_not_expose_code_execution(self):
        names = {item["function"]["name"] for item in TOOLS}
        self.assertIn("search_web", names)
        self.assertIn("open_new_tab", names)
        self.assertIn("fill_field", names)
        self.assertIn("request_human_control", names)
        self.assertIn("click", names)
        self.assertNotIn("execute_python", names)
        self.assertNotIn("run_shell", names)

    def test_system_prompt_requires_human_captcha_handoff(self):
        self.assertIn("Never solve, bypass, evade, outsource or automate CAPTCHA", SYSTEM_PROMPT)
        self.assertIn("explicit per-action user approval", SYSTEM_PROMPT)

    def test_openai_compatible_endpoint_resolution(self):
        with patch.dict(os.environ, {
            "AI_API_KEY": "test-key",
            "AI_BASE_URL": "https://api.example.test/v1",
            "AI_MODEL": "example-tool-model"
        }, clear=False):
            client = OpenAICompatibleClient()
            self.assertEqual(client.endpoint, "https://api.example.test/v1/chat/completions")
            self.assertEqual(client.model, "example-tool-model")

    def test_remote_http_is_rejected(self):
        with patch.dict(os.environ, {
            "AI_API_KEY": "test-key",
            "AI_BASE_URL": "http://model.example.test/v1"
        }, clear=False):
            with self.assertRaises(RuntimeError):
                OpenAICompatibleClient()


if __name__ == "__main__":
    unittest.main()
