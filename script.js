const $ = (id) => document.getElementById(id);

const taskText = {
  promo: "Write a short WhatsApp offer message for my customers.",
  caption: "Write an Instagram caption with 3-5 relevant hashtags.",
  sign: "Write short, catchy text for my shop sign or poster.",
  reply: "Write a polite reply to this customer complaint.",
  pricing: "Give me simple pricing advice (cost, selling price, profit).",
};

// Conversation history sent to the backend (for follow-up questions)
let messages = [];
let lastResult = { urdu: "", english: "", tip: "" };

function setStatus(text, isError) {
  const s = $("status");
  s.textContent = text;
  s.className = "status" + (isError ? " error" : "");
}

function buildFirstPrompt() {
  return [
    "Shop type: " + $("shopType").value,
    "Shop name: " + ($("shopName").value.trim() || "(not given)"),
    "Task: " + taskText[$("task").value],
    "Details: " + ($("details").value.trim() || "(none, use sensible defaults)"),
  ].join("\n");
}

async function callAI() {
  const res = await fetch("/api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

function showResult(data) {
  lastResult = {
    urdu: data.urdu || "",
    english: data.english || "",
    tip: data.tip || "",
  };
  // textContent (not innerHTML) so AI output can never inject HTML
  $("urduText").textContent = lastResult.urdu;
  $("engText").textContent = lastResult.english;
  $("tipBox").textContent = lastResult.tip ? "💡 " + lastResult.tip : "";
  $("result").classList.remove("hidden");
  $("result").scrollIntoView({ behavior: "smooth" });
}

async function generate() {
  const btn = $("generateBtn");
  if (!$("details").value.trim() && $("task").value !== "sign") {
    setStatus("Please write a few details first / پہلے کچھ تفصیل لکھیں", true);
    return;
  }
  messages = [{ role: "user", text: buildFirstPrompt() }];
  btn.disabled = true;
  setStatus("Working... / تیار ہو رہا ہے...");
  try {
    const data = await callAI();
    messages.push({ role: "model", text: JSON.stringify(data) });
    showResult(data);
    setStatus("");
  } catch (e) {
    setStatus(e.message, true);
  } finally {
    btn.disabled = false;
  }
}

async function followUp() {
  const input = $("followInput");
  const text = input.value.trim();
  if (!text || messages.length === 0) return;
  const btn = $("followBtn");
  btn.disabled = true;
  messages.push({ role: "user", text });
  setStatus("Updating... / تبدیل ہو رہی ہے...");
  try {
    const data = await callAI();
    messages.push({ role: "model", text: JSON.stringify(data) });
    showResult(data);
    input.value = "";
    setStatus("");
  } catch (e) {
    messages.pop(); // remove the failed user turn
    setStatus(e.message, true);
  } finally {
    btn.disabled = false;
  }
}

// ---------- Copy / WhatsApp / Speak ----------
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    setStatus("Copied ✓ / کاپی ہو گیا");
  } catch (e) {
    setStatus("Copy failed, select the text manually", true);
  }
}

function shareWhatsApp(text) {
  window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank");
}

function speak(text, lang) {
  if (!("speechSynthesis" in window)) {
    setStatus("Voice is not supported on this browser", true);
    return;
  }
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  const voices = window.speechSynthesis.getVoices();
  const match = voices.find((v) => v.lang.toLowerCase().startsWith(lang.slice(0, 2)));
  if (match) {
    u.voice = match;
  } else if (lang.startsWith("ur")) {
    setStatus("No Urdu voice on this device. Read the Urdu text, or use English voice.", true);
    return;
  }
  window.speechSynthesis.speak(u);
}

document.querySelectorAll("[data-act]").forEach((b) => {
  b.addEventListener("click", () => {
    const a = b.dataset.act;
    if (a === "copy-ur") copyText(lastResult.urdu);
    if (a === "copy-en") copyText(lastResult.english);
    if (a === "wa-ur") shareWhatsApp(lastResult.urdu);
    if (a === "wa-en") shareWhatsApp(lastResult.english);
    if (a === "speak-ur") speak(lastResult.urdu, "ur-PK");
    if (a === "speak-en") speak(lastResult.english, "en-US");
  });
});

// ---------- Voice input (mic) ----------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;
let listening = false;

$("micBtn").addEventListener("click", () => {
  if (!SR) {
    setStatus("Mic input is not supported here. Use Chrome on Android/desktop.", true);
    return;
  }
  if (listening && recognition) {
    recognition.stop();
    return;
  }
  recognition = new SR();
  recognition.lang = $("micLang").value;
  recognition.interimResults = false;
  recognition.onstart = () => {
    listening = true;
    $("micBtn").textContent = "Stop mic";
  };
  recognition.onresult = (e) => {
    const said = e.results[0][0].transcript;
    const box = $("details");
    box.value = (box.value ? box.value + " " : "") + said;
  };
  recognition.onerror = () => setStatus("Could not hear you, try again", true);
  recognition.onend = () => {
    listening = false;
    $("micBtn").textContent = "Start mic";
  };
  recognition.start();
});

$("generateBtn").addEventListener("click", generate);
$("followBtn").addEventListener("click", followUp);
$("followInput").addEventListener("keydown", (e) => {
  if (e.key === "Enter") followUp();
});