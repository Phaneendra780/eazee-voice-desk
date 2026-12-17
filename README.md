# Eazee Voice Desk

A talking help desk for **placeora**, the placement-prep website I run for college students.
Students talk to **Eazee** (our bot) in **English, Telugu or Hindi**. Eazee answers from placeora's own help guides,
and if it can't fix the problem it **raises a support ticket** with the student's name, contact and a summary,
so the team can follow up. That ticket is the useful thing at the end of the conversation.

**Live link:** _add after deploy_   **Video:** _add link_

## Who it's for, and why I picked it
- placeora's students are mostly Tier 2/3 college students. Many are more comfortable *speaking* Telugu or Hindi than
  *typing* a support question in English, so they don't ask, and leave the tool when stuck (login codes, credits, missing scores).
- Our existing help bot is text-only and English-only. Talking, in their own language, is the natural way for them to ask.
- I picked an avatar (Option 2) because Eazee is already the friendly face students see in placeora's AI mock interview,
  so the help desk feels like the same helper, and the face shows clearly when it is listening, thinking or speaking.

## How it works
1. **Browser listens** (Web Speech API `SpeechRecognition`, `en-IN` / `te-IN` / `hi-IN`) and turns speech into text.
2. **Server finds the right guide sections** (`server.py` → `find_sections`): 16 placeora help guides cut into 88 sections,
   simple word matching. Telugu/Hindi questions are first turned into English keywords by Gemini, because the guides are English.
3. **Gemini writes the reply** using only those sections, in the student's language, as JSON:
   `reply` + `action` (`none` / `offer_ticket` / `create_ticket`) + ticket fields.
4. **Ticket** is saved to SQLite as `EZ-1001`, `EZ-1002`…, shown to the student, and listed at `/tickets` (support team view).
5. **Browser speaks** the reply (`speechSynthesis`, sentence by sentence) while Eazee's mouth moves; then the mic opens again.

## Trade-offs / what I deliberately left out
- **Browser speech, not a paid voice API:** free, no setup, works in Chrome/Edge. But voice quality depends on the device,
  and some phones have no Telugu voice (the reply is still shown on screen).
- **Word-matching search, not a vector database:** 88 sections is small enough; easy to explain and debug.
- **No login, no email notification, no admin replies to tickets.** The ticket list is open for the demo.
- **Reused the 3D Eazee from placeora's AI mock interview** (`mascot-src/`, three.js + React, unchanged) instead of building a new avatar:
  it already follows the mouse, blinks, and has moods (listening, thinking, talking, celebrate). `npm run build` in `mascot-src/` makes `web/mascot.js`.

## What broke (honest log)
- Typed messages re-opened the mic automatically. Fixed: the mic only re-opens if the student spoke last.
- Telugu/Hindi questions found **no** guide sections (search only understood English words). Fixed with the keyword translation step.
- Chrome stops long speech in the middle, so replies are spoken one sentence at a time.
- _Add what broke when the other person tried it._

## What the other person said / did
_Fill in after a friend tries it._

## Next week, if I had more time
- Show the student their ticket status, and let the team reply by voice/WhatsApp.
- Better Indian voices (Azure / Google Cloud TTS) so Telugu sounds natural on every phone.
- Use the student's own placeora account to answer "how many credits do I have?" directly.

## Tools and AI used
Python + FastAPI, SQLite, plain HTML/CSS/JS, three.js + React (only for the 3D mascot), Web Speech API, **Google Gemini** (`gemini-flash-lite-latest`, chosen for speed: about 1-2 s per reply instead of 7-11 s).
Built with **Claude Code** as my AI pair-programmer.

## Run it
```
python -m venv .venv && .venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env      # paste your free Gemini key from https://aistudio.google.com/apikey
python server.py            # open http://localhost:8040 in Chrome
```
Without a key it still runs in English "guide-only" mode (reads out the best guide section).
