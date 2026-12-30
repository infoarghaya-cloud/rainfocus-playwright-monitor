"""Loopback-only web chat UI for the local Python Playwright agent."""
from __future__ import annotations

import atexit
import io
import os
import threading
import time
import uuid
from pathlib import Path
from urllib.parse import urlparse

from dotenv import load_dotenv
from flask import Flask, jsonify, request, send_file

from agent import PythonBrowserAgent
from chat_agent import ChatBrowserAgent

ROOT = Path(__file__).resolve().parent
load_dotenv(ROOT / ".env")

HOST = os.getenv("HOST", "127.0.0.1")
PORT = int(os.getenv("PORT", "8788"))
if HOST not in {"127.0.0.1", "localhost", "::1"}:
    raise RuntimeError("The chat server must bind to loopback only. Do not expose it publicly.")

app = Flask(__name__, static_folder="chat-ui", static_url_path="")
app.config["MAX_CONTENT_LENGTH"] = 24 * 1024
browser = PythonBrowserAgent(headless=False, slow_mo=100)
runner: ChatBrowserAgent | None = None
state_lock = threading.RLock()
active_thread: threading.Thread | None = None
task = {"id": None, "status": "idle", "prompt": "", "summary": "", "error": "", "started_at": None, "finished_at": None}
events: list[dict] = []
browser_ready = False


def emit(event: dict):
    with state_lock:
        events.append(event)
        if len(events) > 180:
            del events[:-180]


def ensure_browser():
    global browser_ready
    if not browser_ready:
        browser.__enter__()
        browser_ready = True
    return browser


def is_loopback_host(value: str) -> bool:
    host = value.split(":")[0].strip("[]").lower()
    return host in {"127.0.0.1", "localhost", "::1"}


@app.before_request
def local_only():
    if not is_loopback_host(request.host):
        return jsonify({"error": "Local connections only."}), 403
    origin = request.headers.get("Origin")
    if origin:
        try:
            if not is_loopback_host(urlparse(origin).netloc):
                return jsonify({"error": "Cross-origin requests are blocked."}), 403
        except Exception:
            return jsonify({"error": "Invalid request origin."}), 403
    return None


@app.after_request
def security_headers(response):
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    return response


@app.get("/")
def index():
    return app.send_static_file("index.html")


@app.get("/api/status")
def status():
    with state_lock:
        current_task = dict(task)
        current_events = list(events[-100:])
    configured = bool(os.getenv("AI_API_KEY", "").strip())
    current_url = None
    tabs = []
    if browser_ready and browser.context:
        tabs = [{"index": i, "url": p.url, "title": p.title()} for i, p in enumerate(browser.context.pages) if not p.is_closed()]
        current_url = browser.page.url if browser.page and not browser.page.is_closed() else None
    return jsonify({
        "ok": True,
        "api_configured": configured,
        "model": os.getenv("AI_MODEL", "gpt-4o-mini"),
        "provider_base": os.getenv("AI_BASE_URL", "https://api.openai.com/v1"),
        "browser_ready": browser_ready,
        "current_url": current_url,
        "tabs": tabs,
        "task": current_task,
        "runner_state": runner.state if runner else "idle",
        "pause_reason": runner.pause_reason if runner else "",
        "pending_action": runner.pending_action if runner else None,
        "events": current_events
    })


@app.post("/api/chat")
def chat():
    global active_thread, runner
    body = request.get_json(silent=True) or {}
    prompt = str(body.get("message", "")).strip()
    if len(prompt) < 2 or len(prompt) > 6000:
        return jsonify({"error": "Enter a message between 2 and 6,000 characters."}), 400
    if not os.getenv("AI_API_KEY", "").strip():
        return jsonify({"error": "AI_API_KEY is not configured. Add your provider key to the local .env file, then restart the server."}), 503
    with state_lock:
        if active_thread and active_thread.is_alive():
            return jsonify({"error": "The browser agent is busy. Wait for the current task, approval or manual handoff."}), 409
        task.update({"id": str(uuid.uuid4()), "status": "queued", "prompt": prompt, "summary": "", "error": "", "started_at": None, "finished_at": None})
        current_id = task["id"]
        if runner is None:
            try:
                ensure_browser()
                runner = ChatBrowserAgent(browser, emit)
            except Exception as exc:
                task["status"] = "failed"
                task["error"] = str(exc)
                return jsonify({"error": str(exc)}), 500

        def worker():
            with state_lock:
                task["status"] = "running"
                task["started_at"] = time.time()
            emit({"type": "user_task", "message": prompt, "at": time.time()})
            try:
                summary = runner.run(prompt)
                with state_lock:
                    task["status"] = "completed"
                    task["summary"] = summary
            except Exception as exc:
                with state_lock:
                    task["status"] = "failed"
                    task["error"] = str(exc)
                emit({"type": "error", "message": str(exc), "at": time.time()})
            finally:
                with state_lock:
                    task["finished_at"] = time.time()

        active_thread = threading.Thread(target=worker, name="local-playwright-chat-agent", daemon=True)
        active_thread.start()
    return jsonify({"ok": True, "task_id": current_id, "status": "queued"}), 202


@app.post("/api/browser/open")
def open_browser():
    try:
        current = ensure_browser()
        return jsonify({"ok": True, "url": current.page.url if current.page else "about:blank"})
    except Exception as exc:
        return jsonify({"error": str(exc)}), 500


@app.post("/api/control/pause")
def pause_agent():
    if not runner or not active_thread or not active_thread.is_alive():
        return jsonify({"error": "There is no active browser task to pause."}), 409
    runner.request_pause("You requested manual browser control. The agent will pause between browser operations.")
    return jsonify({"ok": True, "message": "Pause requested. The agent will stop at the next safe action boundary."})


@app.post("/api/control/resume")
def resume_agent():
    if not runner:
        return jsonify({"error": "No browser agent is active."}), 409
    runner.resume()
    return jsonify({"ok": True, "message": "The agent has been asked to resume. It will inspect the page first."})


@app.post("/api/control/approval")
def decide_action():
    if not runner:
        return jsonify({"error": "No browser agent is active."}), 409
    body = request.get_json(silent=True) or {}
    decision = str(body.get("decision", ""))
    try:
        runner.decide(decision)
    except Exception as exc:
        return jsonify({"error": str(exc)}), 409
    return jsonify({"ok": True, "message": "Action decision recorded."})


@app.post("/api/control/cancel")
def cancel_agent():
    if not runner or not active_thread or not active_thread.is_alive():
        return jsonify({"error": "There is no active task to stop."}), 409
    runner.cancel()
    return jsonify({"ok": True, "message": "Stop requested."})


@app.get("/api/download/<path:filename>")
def download_file(filename: str):
    # Only simple output filenames may be downloaded; never allow path traversal.
    if Path(filename).name != filename or not filename.lower().endswith((".csv", ".json")):
        return jsonify({"error": "Only generated CSV and JSON files can be downloaded."}), 400
    target = (ROOT / "output" / filename).resolve()
    output_dir = (ROOT / "output").resolve()
    if target.parent != output_dir or not target.is_file():
        return jsonify({"error": "File not found."}), 404
    return send_file(target, as_attachment=True, download_name=target.name, max_age=0)


@app.get("/api/screenshot")
def screenshot():
    if not browser_ready or not browser.page or browser.page.is_closed():
        return jsonify({"error": "No browser page is open."}), 404
    try:
        image = browser.page.screenshot(type="png", full_page=False, animations="disabled")
        return send_file(io.BytesIO(image), mimetype="image/png", max_age=0)
    except Exception as exc:
        return jsonify({"error": str(exc)}), 500


def shutdown():
    global browser_ready
    if browser_ready:
        try:
            browser.__exit__(None, None, None)
        except Exception:
            pass
        browser_ready = False


atexit.register(shutdown)


if __name__ == "__main__":
    print("Python Browser Chat Agent: http://%s:%s" % (HOST, PORT))
    print("Model: %s via %s" % (os.getenv("AI_MODEL", "gpt-4o-mini"), os.getenv("AI_BASE_URL", "https://api.openai.com/v1")))
    if not os.getenv("AI_API_KEY", "").strip():
        print("WARNING: AI_API_KEY is not configured. Add it to .env before sending chat tasks.")
    ensure_browser()
    app.run(host=HOST, port=PORT, debug=False, threaded=True)
