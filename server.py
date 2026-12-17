"""
Eazee Voice Desk - a talking help desk for placeora students.

What this file does, top to bottom:
  1. Loads the placeora help guides (kb/*.md) and cuts them into small sections.
  2. find_sections(): picks the sections that best match what the student asked
     (simple word matching - no vector database, so it is easy to explain).
  3. ask_gemini(): sends the student's conversation + those sections to Gemini and
     gets back JSON: what Eazee should say, and whether to offer / raise a ticket.
  4. Tickets are saved in a small SQLite file (tickets.db) with numbers EZ-1001, EZ-1002...
  5. API routes:  POST /api/chat   GET /api/tickets   GET /api/health
     and the web page in web/ is served at "/".

Run:  set GEMINI_API_KEY=...   then   python server.py   ->  http://localhost:8040
Without a key it still works in English in "guide-only" mode (reads out the best guide section).
"""
import json
import math
import os
import re
import sqlite3
import time
from pathlib import Path

import httpx
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

ROOT = Path(__file__).parent

# Read settings from a local .env file if there is one (it is git-ignored, so the key never goes to GitHub).
_env = ROOT / ".env"
if _env.exists():
    for line in _env.read_text(encoding="utf-8").splitlines():
        if "=" in line and not line.lstrip().startswith("#"):
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip())

KB_DIR = ROOT / "kb"
DB_PATH = Path(os.getenv("TICKETS_DB", ROOT / "tickets.db"))
GEMINI_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-flash-lite-latest")
LANG_NAMES = {"en": "English", "te": "Telugu", "hi": "Hindi"}

# ---------------------------------------------------------------- 1. load the guides
def load_sections():
    """Each '## Question' heading in a guide becomes one section."""
    sections = []
    for md in sorted(KB_DIR.glob("*.md")):
        text = md.read_text(encoding="utf-8")
        parts = re.split(r"\n(?=## )", text)
        for part in parts:
            lines = part.strip().splitlines()
            if not lines:
                continue
            title = lines[0].lstrip("# ").strip()
            body = "\n".join(lines[1:]).strip()
            if len(body) < 30:
                continue
            sections.append({"guide": md.stem, "title": title, "body": body})
    return sections


SECTIONS = load_sections()
STOP = set("a an the is are was i my me to of in on for and or it can how do does what why when with not this that you your be at by from have has".split())


def words(text):
    return [w for w in re.findall(r"[a-z0-9]+", text.lower()) if w not in STOP and len(w) > 1]


# Inverse document frequency: rare words (like "consent") count more than common ones.
DOC_FREQ = {}
for s in SECTIONS:
    for w in set(words(s["title"] + " " + s["body"])):
        DOC_FREQ[w] = DOC_FREQ.get(w, 0) + 1


# ---------------------------------------------------------------- 2. pick matching sections
def find_sections(question, k=4):
    q = words(question)
    if not q:
        return []
    scored = []
    for s in SECTIONS:
        title_w, body_w = words(s["title"]), words(s["body"])
        score = 0.0
        for w in set(q):
            idf = math.log(1 + len(SECTIONS) / (1 + DOC_FREQ.get(w, 0)))
            score += idf * (3 * title_w.count(w) + min(body_w.count(w), 3))
        if score > 0:
            scored.append((score, s))
    scored.sort(key=lambda x: -x[0])
    return [s for _, s in scored[:k]]


# ---------------------------------------------------------------- 3. ask Gemini
SYSTEM = """You are Eazee, the friendly voice help desk of placeora, a placement-preparation website for college students in India.
You are SPEAKING out loud, so:
- Reply in {lang_name} only (use its own script; technical words like "Resume Score" or "OTP" may stay in English).
- Keep replies short: 1 to 3 sentences, no lists, no markdown, no emojis, no links.
- Ask at most one question at a time.

Answer ONLY from the GUIDE SECTIONS below. Never invent buttons, prices, rules or numbers.
Do not solve test questions or interview answers; you help with using the website only.

Tickets (the useful thing you can do at the end):
- If the guides do not solve the problem, or it needs a human (a bug, wrong score, credits, account change),
  or the student asks for a person, OFFER to raise a support ticket: set action "offer_ticket".
- Before raising it you need: the student's name, and a username OR email to contact them, and a clear description of the problem.
  Ask for whatever is missing, one thing at a time.
- Only when the student has said yes AND you have all three, set action "create_ticket" and fill ticket.
  In that reply, tell them the ticket is raised and the team will reply (do not invent a time).
- Otherwise action is "none".

GUIDE SECTIONS:
{sections}
"""

REPLY_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "reply": {"type": "STRING"},
        "action": {"type": "STRING", "enum": ["none", "offer_ticket", "create_ticket"]},
        "ticket": {
            "type": "OBJECT",
            "properties": {
                "name": {"type": "STRING"},
                "contact": {"type": "STRING"},
                "category": {"type": "STRING", "enum": ["login", "credits", "scores", "technical", "account", "other"]},
                "summary": {"type": "STRING", "description": "One line in English for the support team"},
                "details": {"type": "STRING", "description": "What happened and what the student already tried, in English"},
            },
        },
    },
    "required": ["reply", "action"],
}


async def ask_gemini(messages, lang, sections):
    sec_text = "\n\n".join(f"[{s['guide']}] {s['title']}\n{s['body']}" for s in sections) or "(no matching section)"
    contents = [
        {"role": "user" if m.role == "user" else "model", "parts": [{"text": m.text}]}
        for m in messages[-12:]  # last 12 turns is plenty and keeps it cheap
    ]
    body = {
        "systemInstruction": {"parts": [{"text": SYSTEM.format(lang_name=LANG_NAMES[lang], sections=sec_text)}]},
        "contents": contents,
        "generationConfig": {
            "temperature": 0.3,
            "responseMimeType": "application/json",
            "responseSchema": REPLY_SCHEMA,
        },
    }
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent"
    async with httpx.AsyncClient(timeout=30) as client:
        r = await client.post(url, params={"key": GEMINI_KEY}, json=body)
    if r.status_code != 200:
        raise HTTPException(502, f"AI service error {r.status_code}")
    data = r.json()
    try:
        return json.loads(data["candidates"][0]["content"]["parts"][0]["text"])
    except (KeyError, IndexError, json.JSONDecodeError):
        raise HTTPException(502, "AI reply was not readable")


async def to_english_keywords(text):
    """The guides are in English, so a Telugu/Hindi question is first turned into English search words."""
    body = {
        "contents": [{"role": "user", "parts": [{"text":
            "Translate this student's help-desk question into short English search keywords "
            "(a placement-prep website: login, password, credits, resume, interview, assessment, scores...). "
            "Reply with the keywords only.\n\n" + text}]}],
        "generationConfig": {"temperature": 0},
    }
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent"
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.post(url, params={"key": GEMINI_KEY}, json=body)
        return r.json()["candidates"][0]["content"]["parts"][0]["text"]
    except Exception:
        return ""  # search then just finds nothing; the AI will offer a ticket


def guide_only_reply(question, sections):
    """Fallback with no AI key: read out the best guide section (English only)."""
    if not sections:
        return {"reply": "Sorry, I could not find that in the placeora guides. Please try other words.", "action": "none"}
    s = sections[0]
    first = re.split(r"(?<=[.!?])\s", s["body"].replace("\n", " "))[:2]
    return {"reply": " ".join(first), "action": "none"}


# ---------------------------------------------------------------- 4. tickets (SQLite)
def db():
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    con.execute("""CREATE TABLE IF NOT EXISTS tickets (
        id INTEGER PRIMARY KEY AUTOINCREMENT, created REAL, lang TEXT,
        name TEXT, contact TEXT, category TEXT, summary TEXT, details TEXT, transcript TEXT)""")
    return con


def save_ticket(t, lang, messages):
    transcript = "\n".join(f"{m.role}: {m.text}" for m in messages)
    with db() as con:
        cur = con.execute(
            "INSERT INTO tickets (created, lang, name, contact, category, summary, details, transcript) VALUES (?,?,?,?,?,?,?,?)",
            (time.time(), lang, t.get("name", ""), t.get("contact", ""), t.get("category", "other"),
             t.get("summary", ""), t.get("details", ""), transcript),
        )
        return f"EZ-{1000 + cur.lastrowid}"


# ---------------------------------------------------------------- 5. API
app = FastAPI(title="Eazee Voice Desk")


class Msg(BaseModel):
    role: str = Field(pattern="^(user|eazee)$")
    text: str = Field(max_length=1500)


class ChatIn(BaseModel):
    messages: list[Msg] = Field(min_length=1, max_length=40)
    lang: str = Field(default="en", pattern="^(en|te|hi)$")


@app.post("/api/chat")
async def chat(inp: ChatIn):
    last_user = next((m.text for m in reversed(inp.messages) if m.role == "user"), "")
    # Search with the last few user turns, so "it still fails" keeps the earlier topic.
    recent = " ".join(m.text for m in inp.messages[-6:] if m.role == "user")
    query = recent + " " + last_user
    if GEMINI_KEY and not query.isascii():      # Telugu / Hindi script in the question
        query += " " + await to_english_keywords(recent)
    sections = find_sections(query)
    if GEMINI_KEY:
        out = await ask_gemini(inp.messages, inp.lang, sections)
    else:
        out = guide_only_reply(last_user, sections)
    ticket_id = None
    if out.get("action") == "create_ticket" and out.get("ticket", {}).get("summary"):
        ticket_id = save_ticket(out["ticket"], inp.lang, inp.messages + [Msg(role="eazee", text=out["reply"])])
    return {
        "reply": out.get("reply", ""),
        "action": out.get("action", "none"),
        "ticket_id": ticket_id,
        "ticket": out.get("ticket") if ticket_id else None,
        "sources": [s["title"] for s in sections[:2]],
        "mode": "ai" if GEMINI_KEY else "guide-only",
    }


@app.get("/api/tickets")
def tickets():
    with db() as con:
        rows = con.execute("SELECT * FROM tickets ORDER BY id DESC LIMIT 50").fetchall()
    return [{**dict(r), "number": f"EZ-{1000 + r['id']}"} for r in rows]


@app.get("/api/health")
def health():
    return {"ok": True, "sections": len(SECTIONS), "mode": "ai" if GEMINI_KEY else "guide-only", "model": GEMINI_MODEL}


app.mount("/static", StaticFiles(directory=ROOT / "web"), name="static")


@app.get("/")
def index():
    return FileResponse(ROOT / "web" / "index.html")


@app.get("/tickets")
def tickets_page():
    return FileResponse(ROOT / "web" / "tickets.html")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", "8040")))
