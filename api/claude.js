// ════════════════════════════════════════════════════════════
//  /api/claude  ·  Vercel 서버리스 함수
//  ANTHROPIC_API_KEY 를 서버에만 두고 브라우저에 노출하지 않는다.
// ════════════════════════════════════════════════════════════

// 서버리스 함수 최대 실행 시간(초) — 긴 응답에도 타임아웃으로 끊기지 않게
export const config = { maxDuration: 30 };

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "POST만 허용됩니다." });
  }

  // (선택) 같은 도메인에서 온 요청만 허용 — 외부에서 키 도용 방지용 최소 가드
  const host = req.headers.host || "";
  const origin = req.headers.origin || "";
  if (origin && !origin.includes(host)) {
    return res.status(403).json({ error: "허용되지 않은 출처입니다." });
  }

  try {
    const { system, user } = req.body || {};
    if (!user) return res.status(400).json({ error: "user 내용이 없습니다." });

    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        // 해석 품질이 더 풍부한 모델. 더 빠르고 저렴하게 쓰려면 'claude-haiku-4-5-20251001' 로 교체하세요.
        model: "claude-sonnet-4-6",
        max_tokens: 2000,
        system: system || "",
        messages: [{ role: "user", content: user }],
      }),
    });

    const data = await r.json();
    if (data.error) {
      return res.status(500).json({ error: data.error.message || "API 오류" });
    }
    const text = (data.content || [])
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("");
    return res.status(200).json({ text });
  } catch (e) {
    return res.status(500).json({ error: String(e) });
  }
}
