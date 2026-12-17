// Eazee Voice Desk - browser side.
// Listening uses the browser's SpeechRecognition (Chrome/Edge); speaking uses speechSynthesis.
// The same approach as placeora's AI mock interview, plus Telugu and Hindi.

const LANGS = {
  en: { speech: 'en-IN', hello: "Hi, I'm Eazee, placeora's help desk. Tell me what's going wrong, and I'll help you fix it or raise a ticket for the team.",
        listen: 'Listening…', think: 'Thinking…', talk: 'Speaking…', idle: 'Tap the mic and tell me your problem', noVoice: 'This device has no English voice, so read Eazee\'s reply on screen.' },
  te: { speech: 'te-IN', hello: 'నమస్తే, నేను Eazee, placeora హెల్ప్ డెస్క్. మీ సమస్య ఏమిటో చెప్పండి, నేను దాన్ని పరిష్కరిస్తాను లేదా టీమ్ కోసం టికెట్ రైజ్ చేస్తాను.',
        listen: 'వింటున్నాను…', think: 'ఆలోచిస్తున్నాను…', talk: 'మాట్లాడుతున్నాను…', idle: 'మైక్ నొక్కి మీ సమస్య చెప్పండి', noVoice: 'ఈ డివైస్‌లో తెలుగు వాయిస్ లేదు, కాబట్టి Eazee సమాధానం స్క్రీన్‌పై చదవండి.' },
  hi: { speech: 'hi-IN', hello: 'नमस्ते, मैं Eazee हूँ, placeora का हेल्प डेस्क। बताइए क्या दिक्कत है, मैं उसे ठीक करने में मदद करूँगा या टीम के लिए टिकट बना दूँगा।',
        listen: 'सुन रहा हूँ…', think: 'सोच रहा हूँ…', talk: 'बोल रहा हूँ…', idle: 'माइक दबाइए और अपनी दिक्कत बताइए', noVoice: 'इस डिवाइस में हिंदी आवाज़ नहीं है, इसलिए Eazee का जवाब स्क्रीन पर पढ़ें।' },
};

const $ = (id) => document.getElementById(id);
const statusEl = $('status'), micBtn = $('mic'), log = $('log'), warn = $('warn');

let lang = 'en';
let messages = [];        // the whole conversation sent to the server
let busy = false;         // true while waiting for the server
let listening = false;
let lastWasVoice = false; // re-open the mic only if the student spoke last time

// ---------------------------------------------------------------- face + status
// The 3D mascot from placeora (window.EazeeMascot comes from mascot.js). It follows the mouse by itself.
const bot = window.EazeeMascot.mount($('eazee'), { size: 280, dark: true });

function setState(state) {             // idle | listening | thinking | talking
  bot.setMood(state);
  const t = LANGS[lang];
  statusEl.textContent = { idle: t.idle, listening: t.listen, thinking: t.think, talking: t.talk }[state];
  micBtn.classList.toggle('is-on', state === 'listening');
}

function addMsg(role, text, sources) {
  const div = document.createElement('div');
  div.className = 'msg ' + role;
  div.textContent = text;
  if (sources && sources.length) {
    const s = document.createElement('span');
    s.className = 'src';
    s.textContent = 'From guide: ' + sources[0];
    div.appendChild(s);
  }
  log.appendChild(div);
  log.scrollTop = log.scrollHeight;
}

function showWarn(text) { warn.textContent = text; warn.hidden = !text; }

// ---------------------------------------------------------------- speaking
let voices = [];
function loadVoices() { voices = window.speechSynthesis ? speechSynthesis.getVoices() : []; }
loadVoices();
if (window.speechSynthesis) speechSynthesis.onvoiceschanged = loadVoices;

function pickVoice() {
  const code = LANGS[lang].speech;            // e.g. te-IN
  const base = code.split('-')[0];            // e.g. te
  return voices.find(v => v.lang === code && /Google/.test(v.name))
      || voices.find(v => v.lang === code)
      || voices.find(v => v.lang.toLowerCase().startsWith(base));
}

// Chrome cuts off long utterances, so speak sentence by sentence.
function speak(text, onDone) {
  if (!window.speechSynthesis) { onDone(); return; }
  speechSynthesis.cancel();
  const voice = pickVoice();
  if (!voice) { showWarn(LANGS[lang].noVoice); onDone(); return; }
  showWarn('');
  const parts = text.split(/(?<=[.!?।])\s+/).filter(Boolean);
  setState('talking');
  let i = 0;
  const next = () => {
    if (i >= parts.length) { setState('idle'); onDone(); return; }
    const u = new SpeechSynthesisUtterance(parts[i++]);
    u.voice = voice; u.lang = voice.lang; u.rate = lang === 'en' ? 1 : 0.95;
    u.onend = next; u.onerror = next;
    speechSynthesis.speak(u);
  };
  next();
}

// ---------------------------------------------------------------- listening
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;

function listen() {
  if (!SR) { showWarn('Voice input needs Chrome or Edge. You can type instead.'); return; }
  if (busy || listening) return;
  speechSynthesis && speechSynthesis.cancel();
  rec = new SR();
  rec.lang = LANGS[lang].speech;
  rec.interimResults = true;
  rec.continuous = false;               // stops by itself after a pause
  let finalText = '';
  rec.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      if (e.results[i].isFinal) finalText += e.results[i][0].transcript;
      else interim += e.results[i][0].transcript;
    }
    statusEl.textContent = (finalText + interim) || LANGS[lang].listen;
  };
  rec.onerror = (e) => {
    if (e.error === 'not-allowed') showWarn('Microphone is blocked. Allow it in the address bar, or type instead.');
    else if (e.error === 'no-speech') showWarn('I did not hear anything. Tap the mic and try again.');
  };
  rec.onend = () => {
    listening = false;
    if (finalText.trim()) { lastWasVoice = true; send(finalText.trim()); }
    else setState('idle');
  };
  listening = true;
  setState('listening');
  rec.start();
}

micBtn.onclick = () => {
  if (listening) { rec && rec.stop(); return; }
  listen();
};

// ---------------------------------------------------------------- talking to the server
async function send(text) {
  if (busy) return;
  busy = true;
  addMsg('user', text);
  messages.push({ role: 'user', text });
  setState('thinking');
  bot.gesture('leanIn');
  try {
    const r = await fetch('/api/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages, lang }),
    });
    if (!r.ok) throw new Error('server ' + r.status);
    const data = await r.json();
    messages.push({ role: 'eazee', text: data.reply });
    addMsg('eazee', data.reply, data.sources);
    if (data.ticket_id) showTicket(data.ticket_id, data.ticket);
    else bot.gesture('present');
    busy = false;
    speak(data.reply, () => {
      if (data.ticket_id) bot.setMood('celebrate');   // little dance when the ticket is raised
      // Hands-free: open the mic again, unless the ticket is done.
      if ($('handsfree').checked && lastWasVoice && !data.ticket_id) listen();
    });
  } catch (err) {
    busy = false;
    setState('idle');
    addMsg('eazee', 'Sorry, I could not reach the help desk just now. Please try again in a moment.');
  }
}

function showTicket(id, t) {
  const card = $('ticketCard');
  card.innerHTML = '';
  const b = document.createElement('b'); b.textContent = 'Ticket ' + id + ' raised';
  const p1 = document.createElement('p'); p1.textContent = t.summary;
  const p2 = document.createElement('p'); p2.textContent = 'We will contact ' + t.name + ' at ' + t.contact + '.';
  card.append(b, p1, p2);
  card.hidden = false;
}

$('typeForm').onsubmit = (e) => {
  e.preventDefault();
  const v = $('typeInput').value.trim();
  if (v) { $('typeInput').value = ''; lastWasVoice = false; send(v); }
};

// ---------------------------------------------------------------- language + restart
document.querySelectorAll('.langs button').forEach(b => {
  b.onclick = () => {
    lang = b.dataset.lang;
    document.querySelectorAll('.langs button').forEach(x => x.classList.toggle('is-on', x === b));
    restart();
  };
});

function restart() {
  speechSynthesis && speechSynthesis.cancel();
  rec && rec.abort();
  messages = []; log.innerHTML = ''; $('ticketCard').hidden = true; showWarn('');
  const hello = LANGS[lang].hello;
  messages.push({ role: 'eazee', text: hello });
  addMsg('eazee', hello);
  setState('idle');
}
$('restart').onclick = restart;

restart();
// Browsers only allow speech after a click, so Eazee says hello on the first mic tap.
let greeted = false;
micBtn.addEventListener('click', (e) => {
  if (greeted) return;
  greeted = true;
  e.stopImmediatePropagation();          // don't also start listening while Eazee says hello
  bot.setMood('wave');
  setTimeout(() => speak(LANGS[lang].hello, () => listen()), 900);
}, { capture: true });
