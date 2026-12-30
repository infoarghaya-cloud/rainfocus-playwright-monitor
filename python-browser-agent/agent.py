#!/usr/bin/env python3
"""Local, Python-only Playwright browser automation. No AI/search API is used."""
from __future__ import annotations

import argparse
import csv
import json
import re
import sys
import time
from pathlib import Path
from urllib.parse import quote_plus, urlparse

from playwright.sync_api import sync_playwright, TimeoutError as PlaywrightTimeoutError

ROOT = Path(__file__).resolve().parent
PROFILE = ROOT / ".browser-profile"
OUTPUT = ROOT / "output"
EMAIL_RE = re.compile(r"(?i)\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b")
PHONE_RE = re.compile(r"(?<!\w)(?:\+?\d{1,3}[\s().-]*)?(?:\d[\s().-]*){8,13}\d(?!\w)")
CHALLENGE_RE = re.compile(r"captcha|recaptcha|hcaptcha|verify you are human|unusual traffic|robot check|automated queries|security verification|are you a robot", re.I)

class HumanHandoffRequired(RuntimeError):
    """The browser needs a person to complete a permitted verification or sign-in."""

class HumanApprovalRequired(RuntimeError):
    """A final form submission or external message needs explicit user approval."""

BLOCKED_RE = re.compile(r"\b(pay|payment|purchase|buy now|place order|checkout|transfer|delete|remove|cancel subscription|publish|confirm order)\b", re.I)
REVIEW_RE = re.compile(r"\b(submit|apply|send(?: message| email)?|book now|confirm booking|finalize|post comment)\b", re.I)


def validate_http_url(value: str) -> str:
    parsed = urlparse(value.strip())
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise ValueError("Use a complete http:// or https:// URL.")
    if parsed.username or parsed.password:
        raise ValueError("URLs containing embedded usernames or passwords are not allowed.")
    return value.strip()


def classify_action(label: str, element_type: str = "", tag: str = "") -> str:
    value = f"{label} {element_type} {tag}"
    if BLOCKED_RE.search(value):
        return "blocked"
    if REVIEW_RE.search(value) or element_type.lower() == "submit":
        return "human_review"
    return "normal"


def unique(values: list[str]) -> list[str]:
    return list(dict.fromkeys(v.strip() for v in values if v and v.strip()))


class PythonBrowserAgent:
    def __init__(self, headless: bool = False, slow_mo: int = 150):
        self.headless = headless
        self.slow_mo = slow_mo
        self.playwright = None
        self.context = None
        self.page = None

    def __enter__(self):
        PROFILE.mkdir(parents=True, exist_ok=True)
        OUTPUT.mkdir(parents=True, exist_ok=True)
        self.playwright = sync_playwright().start()
        self.context = self.playwright.chromium.launch_persistent_context(
            user_data_dir=str(PROFILE), headless=self.headless, slow_mo=self.slow_mo,
            viewport={"width": 1440, "height": 950}, accept_downloads=False
        )
        self.page = self.context.pages[0] if self.context.pages else self.context.new_page()
        self.page.set_default_timeout(12000)
        self.page.set_default_navigation_timeout(45000)
        return self

    def __exit__(self, *_):
        if self.context:
            self.context.close()
        if self.playwright:
            self.playwright.stop()

    def _page(self):
        if not self.page:
            raise RuntimeError("Browser is not started.")
        return self.page

    def _check_challenge(self):
        try:
            body = self._page().locator("body").inner_text(timeout=2500)
        except PlaywrightTimeoutError:
            body = ""
        try:
            frames = self._page().locator("iframe").evaluate_all(
                "(items) => items.map(x => [x.title, x.name, x.src].join(' ')).join(' ')"
            )
        except Exception:
            frames = ""
        try:
            widgets = self._page().locator(
                "[data-sitekey], .g-recaptcha, .h-captcha, iframe[src*='captcha'], iframe[title*='captcha' i]"
            ).count()
        except Exception:
            widgets = 0
        if CHALLENGE_RE.search(body[:12000]) or CHALLENGE_RE.search(str(frames)) or widgets:
            raise HumanHandoffRequired("A CAPTCHA or anti-bot verification was detected. Take control of the visible browser, complete the check yourself if permitted, then resume the agent.")

    def open(self, url: str) -> dict:
        page = self._page()
        page.goto(validate_http_url(url), wait_until="domcontentloaded")
        page.wait_for_timeout(500)
        self._check_challenge()
        return self.inspect()

    def inspect(self) -> dict:
        self._check_challenge()
        return self._page().evaluate("""
          () => {
            const visible = el => {
              const s=getComputedStyle(el), r=el.getBoundingClientRect();
              return s.display!=='none' && s.visibility!=='hidden' && r.width>0 && r.height>0;
            };
            const clean = v => String(v||'').replace(/\\s+/g,' ').trim().slice(0,180);
            const controls = [...document.querySelectorAll('button,a[href],input,textarea,select,[role=button],[role=tab]')]
              .filter(visible).slice(0,100).map(el => ({
                tag:el.tagName.toLowerCase(), role:el.getAttribute('role')||'',
                type:el.getAttribute('type')||'',
                text:clean(el.innerText||el.getAttribute('aria-label')||el.getAttribute('placeholder')),
                href:el.tagName==='A'?el.href:'', placeholder:clean(el.getAttribute('placeholder'))
              }));
            return {title:document.title,url:location.href,
              text:String(document.body?.innerText||'').replace(/\\s+/g,' ').trim().slice(0,20000),controls};
          }
        """)

    def search(self, query: str, limit: int = 10, engine: str = "duckduckgo") -> list[dict]:
        if not query.strip():
            raise ValueError("Search query cannot be empty.")
        q = quote_plus(query.strip())
        limit = max(1, min(int(limit), 25))
        if engine == "duckduckgo":
            url = "https://html.duckduckgo.com/html/?q=" + q
        elif engine == "bing":
            url = "https://www.bing.com/search?q=" + q
        else:
            raise ValueError("Choose duckduckgo or bing.")
        page = self._page()
        page.goto(url, wait_until="domcontentloaded")
        page.wait_for_timeout(900)
        self._check_challenge()
        anchors = page.locator("a.result__a") if engine == "duckduckgo" else page.locator("li.b_algo h2 a")
        if engine == "duckduckgo" and anchors.count() == 0:
            anchors = page.locator("a[data-testid='result-title-a']")
        results = []
        for i in range(min(anchors.count(), limit * 3)):
            item = anchors.nth(i)
            try:
                title = item.inner_text(timeout=1500).strip()
                href = item.get_attribute("href") or ""
                if not title or not href.startswith(("http://", "https://")):
                    continue
                if "duckduckgo.com/y.js" in href or "bing.com/ck/a" in href:
                    continue
                try:
                    snippet = item.locator("xpath=../..").inner_text(timeout=800)
                except Exception:
                    snippet = ""
                snippet = re.sub(r"\s+", " ", snippet.replace(title, "", 1)).strip()[:500]
                if not any(row["url"] == href for row in results):
                    results.append({"title": title, "url": href, "snippet": snippet})
                if len(results) >= limit:
                    break
            except Exception:
                continue
        return results

    def extract(self) -> dict:
        data = self._page().evaluate("""
          () => {
            const meta=document.querySelector('meta[name="description"]');
            const links=[...document.querySelectorAll('a[href]')].map(a=>({
              text:(a.innerText||a.getAttribute('aria-label')||'').replace(/\\s+/g,' ').trim().slice(0,160),
              url:a.href
            })).filter(x=>x.url.startsWith('http')&&x.text).slice(0,500);
            return {url:location.href,title:document.title,description:meta?.content||'',
              text:String(document.body?.innerText||'').slice(0,100000),links};
          }
        """)
        data["emails"] = unique(EMAIL_RE.findall(data["text"]))
        data["phones"] = unique(PHONE_RE.findall(data["text"]))
        return data

    def click(self, target: str, kind: str = "auto", approved: bool = False) -> dict:
        page = self._page()
        if kind == "button":
            loc = page.get_by_role("button", name=target, exact=False).first
        elif kind == "link":
            loc = page.get_by_role("link", name=target, exact=False).first
        elif kind == "text":
            loc = page.get_by_text(target, exact=False).first
        else:
            loc = page.get_by_role("button", name=target, exact=False).first
            if loc.count() == 0:
                loc = page.get_by_role("link", name=target, exact=False).first
            if loc.count() == 0:
                loc = page.get_by_text(target, exact=False).first
        if loc.count() == 0:
            raise RuntimeError("Could not find a visible target matching: " + target)
        info = loc.evaluate("el=>{const target=el.closest('button,a[href],input[type=submit],input[type=button],[role=button]')||el;return {text:(target.innerText||target.getAttribute('aria-label')||target.title||target.value||'').trim(),type:target.getAttribute('type')||'',tag:target.tagName.toLowerCase(),disabled:!!target.disabled}}")
        if info["disabled"]:
            raise RuntimeError("That control is disabled.")
        risk = classify_action(info["text"] or target, info["type"], info["tag"])
        if risk == "blocked":
            raise RuntimeError("Safety stop: payment, purchase, deletion and irreversible actions are blocked.")
        if risk == "human_review" and not approved:
            raise HumanApprovalRequired("Human approval is required before a final submission or outbound message.")
        loc.click()
        page.wait_for_timeout(450)
        self._check_challenge()
        return self.inspect()

    def fill(self, label: str, value: str):
        page = self._page()
        field = page.get_by_label(label, exact=False).first
        if field.count() == 0:
            field = page.get_by_placeholder(label, exact=False).first
        if field.count() == 0:
            field = page.get_by_role("textbox", name=label, exact=False).first
        if field.count() == 0:
            raise RuntimeError("Could not find a text field labelled: " + label)
        field.fill(value)

    def screenshot(self, filename: str | None = None) -> Path:
        OUTPUT.mkdir(parents=True, exist_ok=True)
        target = Path(filename or f"screenshot-{int(time.time())}.png")
        if not target.is_absolute():
            target = OUTPUT / target.name
        target.parent.mkdir(parents=True, exist_ok=True)
        self._page().screenshot(path=str(target), full_page=True, animations="disabled")
        return target

    def research(self, query: str, limit: int = 5, engine: str = "duckduckgo", visit: bool = True) -> list[dict]:
        results = self.search(query, limit, engine)
        records = []
        page = self._page()
        for rank, result in enumerate(results, 1):
            record = {"rank": rank, **result}
            if visit:
                try:
                    page.goto(validate_http_url(result["url"]), wait_until="domcontentloaded", timeout=30000)
                    page.wait_for_timeout(450)
                    self._check_challenge()
                    record.update(self.extract())
                    record["page_text"] = record.pop("text", "")[:4000]
                except Exception as exc:
                    record["visit_error"] = str(exc)
            records.append(record)
        return records


def save_records(records: list[dict], filename: str) -> Path:
    target = Path(filename)
    if not target.is_absolute():
        target = OUTPUT / target
    target.parent.mkdir(parents=True, exist_ok=True)
    if target.suffix.lower() == ".csv":
        keys = list(dict.fromkeys(k for row in records for k in row))
        with target.open("w", newline="", encoding="utf-8-sig") as handle:
            writer = csv.DictWriter(handle, fieldnames=keys, extrasaction="ignore")
            writer.writeheader()
            for row in records:
                normalized = {
                    key: json.dumps(value, ensure_ascii=False) if isinstance(value, (dict, list)) else value
                    for key, value in row.items()
                }
                writer.writerow(normalized)
    else:
        target.write_text(json.dumps(records, ensure_ascii=False, indent=2), encoding="utf-8")
    return target


def run_workflow(agent: PythonBrowserAgent, filename: Path):
    workflow = json.loads(filename.read_text(encoding="utf-8"))
    steps = workflow.get("steps", [])
    if not isinstance(steps, list) or not steps:
        raise ValueError("Workflow JSON must contain a non-empty steps array.")
    results = []
    for index, step in enumerate(steps, 1):
        action = step.get("action")
        print(f"\n[{index}/{len(steps)}] {action}")
        if action == "search":
            results = agent.search(step["query"], step.get("limit", 10), step.get("engine", "duckduckgo"))
            for row in results:
                print(f"- {row['title']}\n  {row['url']}\n  {row['snippet'][:220]}")
        elif action == "research":
            results = agent.research(step["query"], step.get("limit", 5), step.get("engine", "duckduckgo"), step.get("visit", True))
            print(f"Collected {len(results)} result(s).")
        elif action == "open":
            state = agent.open(step["url"])
            print(state["title"], state["url"], state["text"][:1200])
        elif action == "inspect":
            state = agent.inspect()
            print(state["title"], state["url"], state["text"][:3000])
        elif action == "click":
            print(agent.click(step["target"], step.get("kind", "auto"))["url"])
        elif action == "fill":
            agent.fill(step["label"], step["value"])
            print("Filled:", step["label"])
        elif action == "screenshot":
            print(agent.screenshot(step.get("filename")).resolve())
        elif action == "extract":
            results = [agent.extract()]
            print("Extracted current page.")
        elif action == "save":
            print("Saved:", save_records(results, step.get("output", "results.csv")).resolve())
        elif action == "wait":
            time.sleep(max(0.1, min(float(step.get("seconds", 1)), 15)))
        else:
            raise ValueError("Unsupported workflow action: " + str(action))


def interactive(agent: PythonBrowserAgent):
    print("\nPython Browser Agent — search, open, inspect, click, fill, extract, screenshot, quit")
    while True:
        try:
            raw = input("\nagent> ").strip()
        except (EOFError, KeyboardInterrupt):
            print("\nExiting.")
            return
        if not raw:
            continue
        command, _, arg = raw.partition(" ")
        command = command.lower()
        try:
            if command in {"quit", "exit"}:
                return
            if command == "search":
                for i, row in enumerate(agent.search(arg, 10), 1):
                    print(f"{i}. {row['title']}\n   {row['url']}\n   {row['snippet'][:220]}")
            elif command == "open":
                state = agent.open(arg)
                print(state["title"], state["url"], state["text"][:4000])
            elif command == "inspect":
                state = agent.inspect()
                print(state["title"], state["url"], state["text"][:6000])
            elif command == "click":
                kind, sep, target = arg.partition(":")
                state = agent.click(target.strip(), kind) if sep and kind in {"button", "link", "text"} else agent.click(arg)
                print("Current page:", state["url"])
            elif command == "fill":
                label, sep, value = arg.partition("=")
                if not sep:
                    raise ValueError("Use: fill Label=value")
                agent.fill(label.strip(), value.strip())
                print("Filled:", label.strip())
            elif command == "extract":
                row = agent.extract()
                path = save_records([row], "page-extract.json")
                print("Emails:", row["emails"], "\nPhones:", row["phones"], "\nSaved:", path.resolve())
            elif command == "screenshot":
                print(agent.screenshot(arg or None).resolve())
            else:
                print("Unknown command. Use search/open/inspect/click/fill/extract/screenshot/quit.")
        except Exception as exc:
            print("Stopped:", exc)


def main() -> int:
    parser = argparse.ArgumentParser(description="Python Playwright automation. No external AI or search API.")
    parser.add_argument("--headless", action="store_true")
    parser.add_argument("--slow-mo", type=int, default=150)
    sub = parser.add_subparsers(dest="command")
    sub.add_parser("interactive")
    search = sub.add_parser("search")
    search.add_argument("query")
    search.add_argument("--engine", choices=["duckduckgo", "bing"], default="duckduckgo")
    search.add_argument("--limit", type=int, default=10)
    search.add_argument("--visit", action="store_true")
    search.add_argument("--output", default="search-results.csv")
    visit = sub.add_parser("visit")
    visit.add_argument("url")
    visit.add_argument("--output", default="page-extract.json")
    workflow = sub.add_parser("workflow")
    workflow.add_argument("file", type=Path)
    args = parser.parse_args()
    if not args.command:
        parser.print_help()
        return 0
    try:
        with PythonBrowserAgent(args.headless, max(0, min(args.slow_mo, 2000))) as agent:
            if args.command == "interactive":
                interactive(agent)
            elif args.command == "search":
                records = agent.research(args.query, args.limit, args.engine, True) if args.visit else agent.search(args.query, args.limit, args.engine)
                for row in records:
                    print(row.get("rank", ""), row.get("title", ""), row.get("url", ""))
                    if row.get("emails"):
                        print("  Emails:", row["emails"])
                print("Saved:", save_records(records, args.output).resolve())
            elif args.command == "visit":
                agent.open(args.url)
                row = agent.extract()
                print("Title:", row["title"], "\nURL:", row["url"], "\nEmails:", row["emails"], "\nPhones:", row["phones"])
                print("Saved:", save_records([row], args.output).resolve())
            elif args.command == "workflow":
                run_workflow(agent, args.file)
        return 0
    except Exception as exc:
        print("ERROR:", exc, file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
