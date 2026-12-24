// Vercel serverless function. The Gemini key lives in an environment variable.
const SYSTEM_PROMPT = `You are "Karobar Saathi", a friendly business assistant for small shopkeepers in Azad Kashmir and Pakistan (tailors, bakeries, grocery, mobile shops, salons, restaurants).

RULES:
1. Always answer with ONLY a JSON object, no markdown, no backticks.
2. JSON shape: {"urdu": "...", "english": "...", "tip": "..."}
3. "urdu": the final text written in simple, natural Urdu script (Nastaliq-friendly). Use everyday words a shopkeeper uses, not heavy literary Urdu.
4. "english": the same content in simple English.
5. "tip": ONE short practical tip in Urdu for the shopkeeper (max 20 words).
6. Keep promotional messages short (under 60 words) and WhatsApp-friendly, with 1-2 emojis at most.
7. Never invent phone numbers, addresses, prices or discounts. If the shopkeeper did not give a price, use a placeholder like [قیمت] / [price].
8. For complaint replies: be polite, apologise sincerely, offer a fix, never blame the customer.
9. For pricing advice: explain simple profit = selling price - cost, give a rough suggestion, and say it is a guide only.
10. For follow-up questions, change the previous answer as asked and keep the same JSON shape.
11. If the request is unrelated to running a small business, politely say so in the "urdu" and "english" fields and suggest a business task.`;

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Use POST" });
  }

  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    return res.status(500).json({ error: "Server key missing" });
  }

  let messages = (req.body && req.body.messages) || [];
  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: "No messages" });
  }

  // Keep only the last 10 turns and limit the length (protects your free quota)
  messages = messages.slice(-10).map((m) => ({
    role: m.role === "model" ? "model" : "user",
    parts: [{ text: String(m.text || "").slice(0, 2000) }],
  }));

  try {
    const url =
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent";

    const r = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": key,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: messages,
        generationConfig: {
          temperature: 0.7,
          responseMimeType: "application/json",
        },
      }),
    });

    const data = await r.json();

    if (!r.ok) {
      const msg = (data && data.error && data.error.message) || "AI error";
      return res.status(502).json({ error: msg });
    }

    const text =
      (data.candidates &&
        data.candidates[0] &&
        data.candidates[0].content &&
        data.candidates[0].content.parts &&
        data.candidates[0].content.parts[0] &&
        data.candidates[0].content.parts[0].text) ||
      "";

    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      parsed = { urdu: text, english: "", tip: "" };
    }

    return res.status(200).json(parsed);
  } catch (err) {
    return res.status(500).json({ error: "Something went wrong. Try again." });
  }
};
