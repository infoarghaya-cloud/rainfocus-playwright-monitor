import os
import unittest
from unittest.mock import patch

from chat_server import app


class ChatServerTests(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def test_status_is_available_on_loopback(self):
        response = self.client.get("/api/status", headers={"Host":"127.0.0.1:8788"})
        self.assertEqual(response.status_code, 200)
        self.assertIn("api_configured", response.get_json())

    def test_non_loopback_host_is_rejected(self):
        response = self.client.get("/api/status", headers={"Host":"attacker.example"})
        self.assertEqual(response.status_code, 403)

    def test_chat_requires_local_api_key_configuration(self):
        with patch.dict(os.environ, {"AI_API_KEY":""}, clear=False):
            response = self.client.post("/api/chat", json={"message":"Search websites"})
        self.assertEqual(response.status_code, 503)
        self.assertIn("AI_API_KEY", response.get_json()["error"])

    def test_static_chat_ui_loads(self):
        response = self.client.get("/", headers={"Host":"127.0.0.1:8788"})
        self.assertEqual(response.status_code, 200)
        self.assertIn(b"Chat with your browser agent", response.data)


if __name__ == "__main__":
    unittest.main()
