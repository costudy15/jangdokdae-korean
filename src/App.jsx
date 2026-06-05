import React, { useState, useEffect } from "react";
import { supabase } from "./lib/supabase";

/* ════════════════ 장독대 국어 (배포용) ════════════════ */
const C = {
  bg: "#F2E9D6", paper: "#FBF5E8", card: "#FFFFFF",
  orange: "#DD5410", orangeDk: "#B8410B", red: "#B41E1A",
  ink: "#2B2520", inkSoft: "#5A5042", muted: "#9A8B72", line: "#E5D8BF", green: "#2F6F4F",
};

/* ── AI 호출: 키를 숨긴 서버 라우트로 ── */
async function callClaude(system, user) {
  const res = await fetch("/api/claude", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ system, user }),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return (data.text || "").replace(/```json|```/g, "").trim();
}

/* ── 응답에 앞뒤 군더더기가 있어도 JSON만 안전하게 뽑아낸다 ── */
function parseJSON(raw) {
  try { return JSON.parse(raw); } catch (e) {}
  const a = raw.indexOf("{"), b = raw.lastIndexOf("}");
  if (a !== -1 && b > a) return JSON.parse(raw.slice(a, b + 1));
  throw new Error("JSON 파싱 실패");
}

/* ── 데이터 헬퍼 ── */
async function fetchStudents() {
  const { data, error } = await supabase.rpc("list_students");
  if (error) { console.error(error); return []; }
  return data || [];
}
function mapNote(r) {
  return { id: r.id, area: r.area, topic: r.topic, q: r.question, options: r.options, answer: r.answer, picked: r.picked, explanation: r.explanation };
}

/* ── 옹기 로고 ── */
function Onggi({ size = 46 }) {
  return (
    <svg width={size} height={size * 1.08} viewBox="0 0 120 130" aria-hidden>
      <g fill={C.orange}>
        <path d="M37 9 L83 9 L79 26 L41 26 Z" />
        <path d="M41 25 C18 33 9 57 9 82 C9 111 33 125 60 125 C87 125 111 111 111 82 C111 57 102 33 79 25 Z" />
      </g>
      <path d="M41 25 C18 33 9 57 9 82 C9 111 33 125 60 125 C87 125 111 111 111 82 C111 57 102 33 79 25"
        fill="none" stroke="#FBF5E8" strokeWidth="2.5" opacity="0.25" />
    </svg>
  );
}

/* ════════════════ 메인 ════════════════ */
export default function App() {
  const [ready, setReady] = useState(false);
  const [view, setView] = useState("login");
  const [students, setStudents] = useState([]);
  const [me, setMe] = useState(null);
  const [notes, setNotes] = useState([]);

  async function reload() { setStudents(await fetchStudents()); }
  useEffect(() => { (async () => { await reload(); setReady(true); })(); }, []);

  async function login(s, password) {
    const { data: ok, error } = await supabase.rpc("login_student", { p_id: s.id, p_password: password });
    if (error || !ok) return false;
    setMe(s);
    const { data } = await supabase.from("wrong_notes").select("*").eq("student_id", s.id).order("created_at", { ascending: false });
    setNotes((data || []).map(mapNote));
    setView("home");
    return true;
  }
  function logout() { setMe(null); setNotes([]); setView("login"); }

  async function addNote(rec) {
    if (notes.some((n) => n.q === rec.q)) return;
    const { data, error } = await supabase.from("wrong_notes").insert({
      student_id: me.id, area: rec.area, topic: rec.topic, question: rec.q,
      options: rec.options, answer: rec.answer, picked: rec.picked, explanation: rec.explanation,
    }).select().single();
    if (!error && data) setNotes([mapNote(data), ...notes]);
  }
  async function removeNote(id) {
    await supabase.from("wrong_notes").delete().eq("id", id);
    setNotes(notes.filter((n) => n.id !== id));
  }

  return (
    <div style={s.root}>
      <style>{CSS}</style>
      {!ready ? (
        <div style={s.splash}><Onggi size={64} /><div style={{ marginTop: 14, color: C.muted }}>장독대를 여는 중…</div></div>
      ) : view === "login" ? (
        <Login students={students} reload={reload} onLogin={login} />
      ) : (
        <Shell me={me} notes={notes} view={view} setView={setView} logout={logout}>
          {view === "home" && <Home me={me} notes={notes} setView={setView} />}
          {view === "concept" && <Concept me={me} addNote={addNote} />}
          {view === "classic" && <Classic me={me} addNote={addNote} />}
          {view === "notes" && <Notes notes={notes} removeNote={removeNote} />}
        </Shell>
      )}
    </div>
  );
}

/* ════════════════ 로그인 / 학생 관리 ════════════════ */
function Login({ students, reload, onLogin }) {
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: "", school: "", grade: "중1", pw: "" });
  const [pending, setPending] = useState(null);
  const [pwTry, setPwTry] = useState("");
  const [pwErr, setPwErr] = useState(false);
  const [busy, setBusy] = useState(false);

  async function add() {
    if (!form.name.trim() || !form.pw.trim()) return;
    setBusy(true);
    const { error } = await supabase.rpc("create_student", { p_name: form.name.trim(), p_school: form.school.trim(), p_grade: form.grade, p_password: form.pw });
    setBusy(false);
    if (error) { alert("등록 실패: " + error.message); return; }
    setForm({ name: "", school: "", grade: "중1", pw: "" }); setAdding(false); await reload();
  }
  async function del(id, e) {
    e.stopPropagation();
    if (!confirm("이 학생을 삭제할까요? 오답노트도 함께 사라집니다.")) return;
    await supabase.rpc("delete_student", { p_id: id }); await reload();
  }
  async function tryLogin() {
    setBusy(true);
    const ok = await onLogin(pending, pwTry);
    setBusy(false);
    if (!ok) setPwErr(true);
  }

  return (
    <div style={s.loginWrap}>
      <div style={s.brand} className="fade">
        <Onggi size={72} />
        <div style={s.brandWord}>장독대</div>
        <div style={s.brandSub}>국어논술학원</div>
        <div style={s.tagline}>
          <em style={s.tagDot}>장</em>쌤이랑 <em style={s.tagDot}>독</em>하게 공부해 <em style={s.tagDot}>대</em>학가자
        </div>
      </div>

      <div style={s.loginCard} className="fade2">
        <div style={s.rowBetween}>
          <span style={s.cardTitle}>학생 선택</span>
          <button style={s.addBtn} onClick={() => { setAdding(!adding); setPending(null); }}>{adding ? "닫기" : "+ 학생 등록"}</button>
        </div>

        {adding && (
          <div style={s.form}>
            <input style={s.input} placeholder="이름" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <input style={s.input} placeholder="학교" value={form.school} onChange={(e) => setForm({ ...form, school: e.target.value })} />
            <div style={s.gradeRow}>
              {["중1", "중2", "중3", "고1", "고2", "고3"].map((g) => (
                <button key={g} onClick={() => setForm({ ...form, grade: g })} style={{ ...s.gradeBtn, ...(form.grade === g ? s.gradeOn : {}) }}>{g}</button>
              ))}
            </div>
            <input style={s.input} type="password" placeholder="비밀번호" value={form.pw} onChange={(e) => setForm({ ...form, pw: e.target.value })} />
            <button style={s.primaryBtn} onClick={add} disabled={busy}>{busy ? "등록 중…" : "등록하기"}</button>
          </div>
        )}

        {students.length === 0 && !adding && <div style={s.emptyNote}>아직 등록된 학생이 없어요. ‘+ 학생 등록’을 눌러 시작하세요.</div>}

        <div style={s.studentList}>
          {students.map((st) => (
            <div key={st.id} style={s.studentCard} onClick={() => { setPending(st); setPwTry(""); setPwErr(false); }}>
              <div style={s.avatar}>{st.name[0]}</div>
              <div style={{ flex: 1 }}>
                <div style={s.stName}>{st.name}</div>
                <div style={s.stMeta}>{st.school || "—"} · {st.grade}</div>
              </div>
              <button style={s.delBtn} onClick={(e) => del(st.id, e)}>×</button>
            </div>
          ))}
        </div>
      </div>

      {pending && (
        <div style={s.modalBack} onClick={() => setPending(null)}>
          <div style={s.modal} onClick={(e) => e.stopPropagation()}>
            <div style={s.modalName}>{pending.name} 학생</div>
            <div style={s.modalSub}>비밀번호를 입력하세요</div>
            <input style={{ ...s.input, ...(pwErr ? { borderColor: C.red } : {}) }} type="password" autoFocus
              value={pwTry} onChange={(e) => { setPwTry(e.target.value); setPwErr(false); }}
              onKeyDown={(e) => e.key === "Enter" && tryLogin()} placeholder="비밀번호" />
            {pwErr && <div style={s.pwErr}>비밀번호가 일치하지 않습니다.</div>}
            <button style={s.primaryBtn} onClick={tryLogin} disabled={busy}>{busy ? "확인 중…" : "입장하기"}</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ════════════════ 공통 셸 ════════════════ */
function Shell({ me, notes, view, setView, logout, children }) {
  const tabs = [["home", "홈"], ["concept", "개념어"], ["classic", "고전문학"], ["notes", "오답노트"]];
  return (
    <div style={s.shell}>
      <header style={s.header}>
        <div style={s.headLeft} onClick={() => setView("home")}>
          <Onggi size={32} /><span style={s.headTitle}>장독대 국어</span>
        </div>
        <button style={s.logout} onClick={logout}>{me.name} · 나가기</button>
      </header>
      <nav style={s.tabs}>
        {tabs.map(([k, label]) => (
          <button key={k} onClick={() => setView(k)} style={{ ...s.tab, ...(view === k ? s.tabOn : {}) }}>
            {label}{k === "notes" && notes.length > 0 && <span style={s.badge}>{notes.length}</span>}
          </button>
        ))}
      </nav>
      <main key={view} style={s.main} className="fade">{children}</main>
    </div>
  );
}

/* ════════════════ 홈 ════════════════ */
function Home({ me, notes, setView }) {
  const menu = [
    ["concept", "개념어 학습", "수사법·문학 개념·문법을 AI가 학생 수준에 맞춰 설명", C.orange],
    ["classic", "고전문학 학습", "고려가요·고전시가·고전소설 해석과 문제 풀이", C.red],
    ["notes", "오답노트", `틀린 문제 ${notes.length}개를 모아 다시 복습`, C.green],
  ];
  return (
    <div>
      <div style={s.hello}>
        <div style={s.helloHi}>안녕하세요, <b>{me.name}</b> 님</div>
        <div style={s.helloMeta}>{me.school || "—"} · {me.grade}</div>
      </div>
      <div style={s.menuGrid}>
        {menu.map(([k, title, desc, col], i) => (
          <button key={k} onClick={() => setView(k)} style={{ ...s.menuCard, animationDelay: i * 0.06 + "s" }} className="rise">
            <div style={{ ...s.menuBar, background: col }} />
            <div style={s.menuTitle}>{title}</div>
            <div style={s.menuDesc}>{desc}</div>
            <div style={{ ...s.menuGo, color: col }}>시작하기 →</div>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ════════════════ 개념어 학습 ════════════════ */
const CONCEPTS = {
  "수사법·표현법": ["은유법", "직유법", "의인법", "반어법", "역설법", "설의법", "대조법", "도치법", "과장법", "점층법", "대구법", "중의법"],
  "문학 개념": ["객관적 상관물", "감정이입", "운율", "심상", "시적 화자", "어조", "상징", "복선", "시점", "선경후정", "수미상관"],
  "문법": ["음운 변동", "품사", "문장 성분", "사동·피동", "높임법", "시제", "문장의 짜임", "형태소", "사이시옷"],
};
function Concept({ me, addNote }) {
  const cats = Object.keys(CONCEPTS);
  const [cat, setCat] = useState(cats[0]);
  const [concept, setConcept] = useState(null);
  const [card, setCard] = useState(null);
  const [loading, setLoading] = useState(false);
  const [quiz, setQuiz] = useState(null);
  const [qLoading, setQLoading] = useState(false);
  const [err, setErr] = useState("");

  async function explain(t) {
    setConcept(t); setCard(null); setQuiz(null); setErr(""); setLoading(true);
    try {
      const sys = `너는 30년 경력 국어 교사다. 학생 수준은 "${me.grade}". 국어 개념어를 정확하고 쉽게, 그러나 깊이 있게 설명한다. 반드시 JSON으로만 답하라.\n{"definition":"한 문장 정의","examples":["구체적 예시1","예시2"],"confusable":[{"term":"헷갈리는 개념","difference":"핵심 차이"}],"summary":"외울 한 줄 정리"}`;
      setCard(parseJSON(await callClaude(sys, `개념어: "${t}"`)));
    } catch (e) { setErr("불러오지 못했어요. 다시 시도해 주세요."); } finally { setLoading(false); }
  }
  async function startQuiz() {
    setQuiz(null); setQLoading(true);
    try {
      const sys = `너는 국어 출제 전문가다. 학생 수준 "${me.grade}". 개념어 "${concept}"를 묻는 4지선다 3문항을 만든다. 매력적 오답 포함. JSON으로만.\n{"questions":[{"q":"문제","options":["①","②","③","④"],"answer":정답인덱스0~3,"explanation":"해설"}]}`;
      const r = parseJSON(await callClaude(sys, `개념어: "${concept}"`));
      setQuiz(r.questions);
    } catch (e) { setErr("문제를 만들지 못했어요."); } finally { setQLoading(false); }
  }

  return (
    <div>
      <SectionTitle accent={C.orange}>개념어 학습</SectionTitle>
      <div style={s.chipCats}>
        {cats.map((cName) => (
          <button key={cName} onClick={() => setCat(cName)} style={{ ...s.catChip, ...(cat === cName ? { color: C.orange, borderColor: C.orange, fontWeight: 800 } : {}) }}>{cName}</button>
        ))}
      </div>
      <div style={s.chips}>
        {CONCEPTS[cat].map((t) => (
          <button key={t} onClick={() => explain(t)} style={{ ...s.chip, ...(concept === t ? { background: C.orange, color: "#fff", borderColor: C.orange } : {}) }}>{t}</button>
        ))}
      </div>
      {err && <div style={s.err}>{err}</div>}
      {loading && <Loader text={`「${concept}」 분석 중…`} />}
      {card && !loading && (
        <div style={{ ...s.resultCard, borderTopColor: C.orange }}>
          <h2 style={s.conceptName}>{concept}</h2>
          <Field label="정의">{card.definition}</Field>
          <Field label="예시">
            {card.examples?.map((ex, i) => <div key={i} style={s.exItem}><span style={{ ...s.exNum, background: C.orange }}>{i + 1}</span>{ex}</div>)}
          </Field>
          {card.confusable?.length > 0 && (
            <Field label="헷갈리는 개념과의 차이">
              {card.confusable.map((c, i) => <div key={i} style={s.confItem}><b style={{ color: C.orange }}>{c.term}</b><span>{c.difference}</span></div>)}
            </Field>
          )}
          <div style={{ ...s.summary, background: C.orange + "12", borderLeftColor: C.orange }}><i style={{ color: C.orange }}>한 줄 정리</i>{card.summary}</div>
          {!quiz && <button style={{ ...s.outlineBtn, borderColor: C.orange, color: C.orange }} onClick={startQuiz}>{qLoading ? "문제 만드는 중…" : "문제 풀기 (3문항) →"}</button>}
          {quiz && <Quiz questions={quiz} area="개념어" topic={concept} accent={C.orange} addNote={addNote} onRetry={startQuiz} />}
        </div>
      )}
      {!card && !loading && <div style={s.placeholder}>위에서 개념어를 골라보세요.</div>}
    </div>
  );
}

/* ════════════════ 고전문학 학습 ════════════════ */
const CLASSIC = {
  "고려가요": ["청산별곡", "가시리", "서경별곡", "동동", "정석가", "정과정"],
  "고전시가": ["사미인곡", "관동별곡", "어부사시사", "도산십이곡", "면앙정가", "상춘곡"],
  "고전소설": ["춘향전", "홍길동전", "구운몽", "심청전", "양반전", "박씨전"],
};
function Classic({ me, addNote }) {
  const cats = Object.keys(CLASSIC);
  const [cat, setCat] = useState(cats[0]);
  const [work, setWork] = useState(null);
  const [custom, setCustom] = useState("");
  const [res, setRes] = useState(null);
  const [loading, setLoading] = useState(false);
  const [quiz, setQuiz] = useState(null);
  const [qLoading, setQLoading] = useState(false);
  const [err, setErr] = useState("");

  async function interpret(title) {
    setWork(title); setRes(null); setQuiz(null); setErr(""); setLoading(true);
    try {
      const sys = `너는 30년 경력 고전문학 전문가다. 학생 수준 "${me.grade}". 작품을 해석하되 각 항목은 핵심만 간결하게(1~2문장). 작가·연대·출처가 불확실하면 절대 지어내지 말고 caution에 명시. 다른 말 없이 JSON으로만 답하라.\n{"genre":"갈래","modern":"핵심 내용·현대어 풀이(2문장)","theme":"주제·정서(1문장)","technique":"표현상 특징(1~2문장)","background":"시대·문학사적 배경(1문장)","vocabulary":[{"word":"핵심 어휘","meaning":"뜻"}],"caution":"검증 필요/학설이 갈리는 지점(1문장)"}\nvocabulary는 최대 4개.`;
      setRes(parseJSON(await callClaude(sys, `갈래: ${cat}\n작품: "${title}"`)));
    } catch (e) { setErr("해석을 불러오지 못했어요."); } finally { setLoading(false); }
  }
  async function startQuiz() {
    setQuiz(null); setQLoading(true);
    try {
      const sys = `너는 국어 출제 전문가다. 학생 수준 "${me.grade}". 고전문학 작품 "${work}"의 갈래·주제·표현·핵심 어휘를 묻는 4지선다 3문항을 만든다. JSON으로만.\n{"questions":[{"q":"문제","options":["①","②","③","④"],"answer":정답인덱스0~3,"explanation":"해설"}]}`;
      const r = parseJSON(await callClaude(sys, `작품: "${work}"`));
      setQuiz(r.questions);
    } catch (e) { setErr("문제를 만들지 못했어요."); } finally { setQLoading(false); }
  }

  return (
    <div>
      <SectionTitle accent={C.red}>고전문학 학습</SectionTitle>
      <div style={s.chipCats}>
        {cats.map((cName) => (
          <button key={cName} onClick={() => setCat(cName)} style={{ ...s.catChip, ...(cat === cName ? { color: C.red, borderColor: C.red, fontWeight: 800 } : {}) }}>{cName}</button>
        ))}
      </div>
      <div style={s.chips}>
        {CLASSIC[cat].map((t) => (
          <button key={t} onClick={() => interpret(t)} style={{ ...s.chip, fontFamily: "'Gowun Batang',serif", ...(work === t ? { background: C.red, color: "#fff", borderColor: C.red } : {}) }}>{t}</button>
        ))}
      </div>
      <div style={s.customRow}>
        <input style={s.input} placeholder="다른 작품·구절 직접 입력" value={custom} onChange={(e) => setCustom(e.target.value)} onKeyDown={(e) => e.key === "Enter" && custom.trim() && interpret(custom.trim())} />
        <button style={{ ...s.primaryBtn, width: "auto", padding: "0 18px", background: C.red }} onClick={() => custom.trim() && interpret(custom.trim())}>해석</button>
      </div>
      {err && <div style={s.err}>{err}</div>}
      {loading && <Loader text={`「${work}」 해석 중…`} />}
      {res && !loading && (
        <div style={{ ...s.resultCard, borderTopColor: C.red }}>
          <div style={s.workHead}><h2 style={{ ...s.conceptName, fontFamily: "'Gowun Batang',serif" }}>{work}</h2>{res.genre && <span style={s.genreTag}>{res.genre}</span>}</div>
          <Field label="핵심 내용 · 현대어 풀이" serif>{res.modern}</Field>
          <Field label="주제 · 정서" serif>{res.theme}</Field>
          <Field label="표현상 특징" serif>{res.technique}</Field>
          <Field label="시대 · 문학사적 배경" serif>{res.background}</Field>
          {res.vocabulary?.length > 0 && (
            <Field label="핵심 어휘">
              {res.vocabulary.map((v, i) => <div key={i} style={s.vocab}><span style={s.vw}>{v.word}</span><span style={s.vm}>{v.meaning}</span></div>)}
            </Field>
          )}
          {res.caution && (
            <div style={s.caution}>
              <div style={s.cautionHead}>⚠ 비판적으로 검토하세요</div>
              <div style={s.cautionBody}>{res.caution}</div>
              <div style={s.cautionNote}>AI 해석은 출발점입니다. 작가·연대·출처는 교과서로 꼭 확인하고, 해석이 갈리는 지점은 함께 토론해 보세요.</div>
            </div>
          )}
          {!quiz && <button style={{ ...s.outlineBtn, borderColor: C.red, color: C.red }} onClick={startQuiz}>{qLoading ? "문제 만드는 중…" : "문제 풀기 (3문항) →"}</button>}
          {quiz && <Quiz questions={quiz} area="고전문학" topic={work} accent={C.red} addNote={addNote} onRetry={startQuiz} />}
        </div>
      )}
      {!res && !loading && <div style={s.placeholder}>작품을 고르거나 직접 입력해 보세요.</div>}
    </div>
  );
}

/* ════════════════ 퀴즈 (오답 자동 저장) ════════════════ */
function Quiz({ questions, area, topic, accent, addNote, onRetry }) {
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState(null);
  const [wrong, setWrong] = useState(0);
  const [done, setDone] = useState(false);
  const q = questions[idx];

  function choose(i) {
    if (picked !== null) return;
    setPicked(i);
    if (i !== q.answer) { setWrong((w) => w + 1); addNote({ area, topic, q: q.q, options: q.options, answer: q.answer, picked: i, explanation: q.explanation }); }
  }
  function next() { if (idx + 1 < questions.length) { setIdx(idx + 1); setPicked(null); } else setDone(true); }

  if (done) return (
    <div style={s.quizDone}>
      <div style={s.scoreBig}>{questions.length - wrong} <span style={{ color: C.muted, fontSize: 18 }}>/ {questions.length}</span></div>
      <div style={s.scoreMsg}>{wrong === 0 ? "완벽해요! 모두 맞혔습니다 🎉" : `틀린 ${wrong}문제는 오답노트에 저장됐어요.`}</div>
      <button style={{ ...s.outlineBtn, borderColor: accent, color: accent }} onClick={onRetry}>새 문제 다시 풀기 →</button>
    </div>
  );

  return (
    <div style={s.quizBox}>
      <div style={s.quizProg}>문제 {idx + 1} / {questions.length}</div>
      <div style={s.quizQ}>{q.q}</div>
      {q.options.map((op, i) => {
        let st2 = { ...s.opt };
        if (picked !== null) { if (i === q.answer) st2 = { ...st2, ...s.optRight }; else if (i === picked) st2 = { ...st2, ...s.optWrong }; }
        return <button key={i} style={st2} onClick={() => choose(i)}>{op}</button>;
      })}
      {picked !== null && (
        <div style={s.explain}>
          <b style={{ color: picked === q.answer ? C.green : C.red }}>{picked === q.answer ? "정답입니다 ✓" : "오답이에요"}</b>
          <p style={{ margin: "5px 0 0" }}>{q.explanation}</p>
          <button style={{ ...s.primaryBtn, background: accent, marginTop: 12 }} onClick={next}>{idx + 1 < questions.length ? "다음 문제 →" : "결과 보기 →"}</button>
        </div>
      )}
    </div>
  );
}

/* ════════════════ 오답노트 ════════════════ */
function Notes({ notes, removeNote }) {
  const [open, setOpen] = useState(null);
  if (notes.length === 0) return (
    <div><SectionTitle accent={C.green}>오답노트</SectionTitle><div style={s.placeholder}>아직 오답이 없어요. 문제를 풀면 틀린 문제가 자동으로 모입니다.</div></div>
  );
  return (
    <div>
      <SectionTitle accent={C.green}>오답노트 <span style={{ color: C.muted, fontSize: 15, fontWeight: 600 }}>{notes.length}문제</span></SectionTitle>
      {notes.map((n) => (
        <div key={n.id} style={s.noteCard}>
          <div style={s.noteTop} onClick={() => setOpen(open === n.id ? null : n.id)}>
            <span style={{ ...s.noteTag, background: n.area === "개념어" ? C.orange : C.red }}>{n.area}</span>
            <span style={s.noteTopic}>{n.topic}</span>
            <span style={s.noteArrow}>{open === n.id ? "▲" : "▼"}</span>
          </div>
          <div style={s.noteQ}>{n.q}</div>
          {open === n.id && (
            <div style={s.noteDetail}>
              {n.options.map((op, i) => (
                <div key={i} style={{ ...s.noteOpt, ...(i === n.answer ? s.noteRight : i === n.picked ? s.noteMine : {}) }}>
                  {op}{i === n.answer && " ✓ 정답"}{i === n.picked && i !== n.answer && " ✗ 내 답"}
                </div>
              ))}
              <div style={s.noteExp}>{n.explanation}</div>
              <button style={s.noteDel} onClick={() => removeNote(n.id)}>복습 완료 · 삭제</button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/* ── 공통 컴포넌트 ── */
function SectionTitle({ children, accent }) { return <h1 style={{ ...s.secTitle, borderColor: accent }}>{children}</h1>; }
function Field({ label, children, serif }) {
  return <div style={s.field}><div style={s.fieldLabel}>{label}</div><div style={{ ...s.fieldBody, ...(serif ? { fontFamily: "'Gowun Batang',serif", fontSize: 16.5, lineHeight: 1.85 } : {}) }}>{children}</div></div>;
}
function Loader({ text }) { return <div style={s.loader}><div style={s.spinner} /><span>{text}</span></div>; }

/* ════════════════ 스타일 ════════════════ */
const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Black+Han+Sans&family=Gowun+Batang:wght@400;700&family=IBM+Plex+Sans+KR:wght@400;500;600;700&family=Nanum+Myeongjo:wght@800&display=swap');
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes fade{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@keyframes rise{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}
.fade{animation:fade .4s ease both}
.fade2{animation:fade .5s .12s ease both}
.rise{animation:rise .5s ease both}
*{box-sizing:border-box}
body{margin:0}
input:focus{outline:none}
`;
const s = {
  root: { fontFamily: "'IBM Plex Sans KR',sans-serif", background: C.bg, minHeight: "100vh", color: C.ink },
  splash: { display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: "70vh" },
  loginWrap: { maxWidth: 440, margin: "0 auto", padding: "40px 20px 60px" },
  brand: { textAlign: "center", marginBottom: 28 },
  brandWord: { fontFamily: "'Black Han Sans',sans-serif", fontSize: 46, color: C.orange, letterSpacing: 2, marginTop: 6, lineHeight: 1 },
  brandSub: { fontFamily: "'Gowun Batang',serif", fontWeight: 700, fontSize: 17, color: C.ink, letterSpacing: 6, marginTop: 4 },
  tagline: { marginTop: 12, color: C.inkSoft, fontSize: 13.5 },
  tagDot: { fontStyle: "normal", fontWeight: 800, color: "#fff", background: C.red, borderRadius: "50%", padding: "1px 6px", margin: "0 1px" },
  loginCard: { background: C.paper, border: `1px solid ${C.line}`, borderRadius: 18, padding: 22, boxShadow: "0 14px 40px rgba(43,37,32,.08)" },
  rowBetween: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 },
  cardTitle: { fontFamily: "'Gowun Batang',serif", fontWeight: 700, fontSize: 19 },
  addBtn: { border: `1.5px solid ${C.orange}`, background: "transparent", color: C.orange, borderRadius: 9, padding: "7px 13px", fontWeight: 700, fontSize: 13, cursor: "pointer", fontFamily: "inherit" },
  form: { display: "flex", flexDirection: "column", gap: 9, marginBottom: 16, padding: 16, background: "#fff", borderRadius: 12, border: `1px solid ${C.line}` },
  input: { border: `1.5px solid ${C.line}`, borderRadius: 9, padding: "11px 13px", fontSize: 15, fontFamily: "inherit", background: "#fff", color: C.ink, width: "100%" },
  gradeRow: { display: "flex", gap: 6 },
  gradeBtn: { flex: 1, border: `1.5px solid ${C.line}`, background: "#fff", borderRadius: 8, padding: "8px 0", fontSize: 13, fontWeight: 600, cursor: "pointer", color: C.inkSoft, fontFamily: "inherit" },
  gradeOn: { background: C.ink, color: "#fff", borderColor: C.ink },
  primaryBtn: { border: "none", borderRadius: 10, padding: "12px", background: C.orange, color: "#fff", fontWeight: 700, fontSize: 15, cursor: "pointer", fontFamily: "inherit", width: "100%" },
  emptyNote: { color: C.muted, fontSize: 14, textAlign: "center", padding: "20px 0", lineHeight: 1.6 },
  studentList: { display: "flex", flexDirection: "column", gap: 9 },
  studentCard: { display: "flex", alignItems: "center", gap: 13, background: "#fff", border: `1px solid ${C.line}`, borderRadius: 12, padding: "12px 14px", cursor: "pointer" },
  avatar: { width: 42, height: 42, borderRadius: "50%", background: C.orange + "1a", color: C.orange, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 18, fontFamily: "'Black Han Sans',sans-serif" },
  stName: { fontWeight: 700, fontSize: 16 },
  stMeta: { color: C.muted, fontSize: 13 },
  delBtn: { border: "none", background: "transparent", color: C.muted, fontSize: 22, cursor: "pointer", lineHeight: 1, padding: "0 4px" },
  modalBack: { position: "fixed", inset: 0, background: "rgba(43,37,32,.4)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, zIndex: 100 },
  modal: { background: C.paper, borderRadius: 16, padding: 24, width: "100%", maxWidth: 340 },
  modalName: { fontFamily: "'Gowun Batang',serif", fontWeight: 700, fontSize: 21 },
  modalSub: { color: C.muted, fontSize: 14, margin: "4px 0 16px" },
  pwErr: { color: C.red, fontSize: 13, marginTop: 8 },
  shell: { maxWidth: 460, margin: "0 auto", minHeight: "100vh", background: C.bg },
  header: { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 18px", background: C.paper, borderBottom: `1px solid ${C.line}` },
  headLeft: { display: "flex", alignItems: "center", gap: 9, cursor: "pointer" },
  headTitle: { fontFamily: "'Black Han Sans',sans-serif", fontSize: 21, color: C.orange, letterSpacing: 1 },
  logout: { border: `1px solid ${C.line}`, background: "#fff", borderRadius: 8, padding: "6px 11px", fontSize: 12.5, color: C.inkSoft, cursor: "pointer", fontFamily: "inherit", fontWeight: 600 },
  tabs: { display: "flex", background: C.paper, borderBottom: `1px solid ${C.line}`, position: "sticky", top: 0, zIndex: 10 },
  tab: { flex: 1, border: "none", background: "none", padding: "13px 4px", fontSize: 14, fontWeight: 700, color: C.muted, cursor: "pointer", fontFamily: "inherit", borderBottom: "3px solid transparent", position: "relative" },
  tabOn: { color: C.ink, borderBottomColor: C.orange },
  badge: { background: C.green, color: "#fff", borderRadius: 999, fontSize: 10.5, padding: "1px 6px", marginLeft: 4, verticalAlign: "middle" },
  main: { padding: "22px 18px 60px" },
  hello: { marginBottom: 22 },
  helloHi: { fontFamily: "'Gowun Batang',serif", fontSize: 25 },
  helloMeta: { color: C.muted, fontSize: 14, marginTop: 3 },
  menuGrid: { display: "flex", flexDirection: "column", gap: 14 },
  menuCard: { textAlign: "left", background: C.card, border: `1px solid ${C.line}`, borderRadius: 16, padding: "20px 20px 18px", cursor: "pointer", position: "relative", overflow: "hidden", boxShadow: "0 8px 24px rgba(43,37,32,.05)", fontFamily: "inherit" },
  menuBar: { position: "absolute", left: 0, top: 0, bottom: 0, width: 5 },
  menuTitle: { fontFamily: "'Gowun Batang',serif", fontWeight: 700, fontSize: 20, marginBottom: 6 },
  menuDesc: { color: C.inkSoft, fontSize: 13.5, lineHeight: 1.55 },
  menuGo: { fontWeight: 700, fontSize: 14, marginTop: 14 },
  secTitle: { fontFamily: "'Black Han Sans',sans-serif", fontSize: 27, marginBottom: 18, paddingLeft: 12, borderLeft: "5px solid", lineHeight: 1.1 },
  chipCats: { display: "flex", gap: 7, marginBottom: 13, flexWrap: "wrap" },
  catChip: { background: "#fff", border: `1.5px solid ${C.line}`, borderRadius: 9, padding: "7px 13px", fontSize: 13.5, fontWeight: 600, color: C.inkSoft, cursor: "pointer", fontFamily: "inherit" },
  chips: { display: "flex", flexWrap: "wrap", gap: 7, marginBottom: 18 },
  chip: { background: "#fff", border: `1.5px solid ${C.line}`, borderRadius: 999, padding: "8px 14px", fontSize: 14, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", color: C.ink },
  customRow: { display: "flex", gap: 8, marginBottom: 18 },
  resultCard: { background: C.card, borderRadius: 16, borderTop: "5px solid", padding: "24px 22px", boxShadow: "0 10px 30px rgba(43,37,32,.07)" },
  conceptName: { fontFamily: "'Black Han Sans',sans-serif", fontSize: 30, margin: "0 0 18px" },
  workHead: { display: "flex", alignItems: "center", gap: 10, marginBottom: 16, flexWrap: "wrap" },
  genreTag: { background: C.red + "15", color: C.red, fontSize: 12, fontWeight: 700, borderRadius: 6, padding: "3px 9px" },
  field: { marginBottom: 18 },
  fieldLabel: { fontSize: 12, fontWeight: 700, color: C.muted, letterSpacing: 1, marginBottom: 6 },
  fieldBody: { fontSize: 15.5, lineHeight: 1.7 },
  exItem: { display: "flex", gap: 9, alignItems: "flex-start", fontSize: 15, lineHeight: 1.6, marginBottom: 7 },
  exNum: { color: "#fff", borderRadius: 6, minWidth: 20, height: 20, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, flexShrink: 0, marginTop: 2 },
  confItem: { display: "flex", flexDirection: "column", gap: 2, padding: "9px 0", borderBottom: `1px dashed ${C.line}`, fontSize: 14.5 },
  summary: { borderLeft: "4px solid", borderRadius: "0 9px 9px 0", padding: "14px 16px", fontSize: 15, fontWeight: 500, marginTop: 4 },
  vocab: { display: "flex", gap: 12, padding: "8px 0", borderBottom: `1px dotted ${C.line}`, fontSize: 15 },
  vw: { fontWeight: 700, minWidth: 76, flexShrink: 0, fontFamily: "'Gowun Batang',serif" },
  vm: { color: C.inkSoft },
  caution: { background: "#FCF4E6", border: "1px solid #E6C97A", borderRadius: 10, padding: "16px 18px", marginTop: 6 },
  cautionHead: { fontFamily: "'Gowun Batang',serif", fontWeight: 700, color: "#9A6A12", fontSize: 15, marginBottom: 7 },
  cautionBody: { fontSize: 14, lineHeight: 1.7, color: "#5A4A28" },
  cautionNote: { fontSize: 12.5, lineHeight: 1.65, color: "#8A7A55", borderTop: "1px dashed #E0CB94", paddingTop: 9, marginTop: 9 },
  outlineBtn: { width: "100%", marginTop: 22, background: "#fff", border: "1.5px solid", borderRadius: 12, padding: "13px", fontSize: 15, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" },
  quizBox: { marginTop: 22, borderTop: `1px dashed ${C.line}`, paddingTop: 20 },
  quizProg: { fontSize: 12.5, fontWeight: 700, color: C.muted, marginBottom: 8 },
  quizQ: { fontSize: 16, fontWeight: 600, lineHeight: 1.6, marginBottom: 13 },
  opt: { display: "block", width: "100%", textAlign: "left", border: `1.5px solid ${C.line}`, background: "#fff", borderRadius: 10, padding: "12px 15px", fontSize: 15, marginBottom: 8, cursor: "pointer", fontFamily: "inherit", lineHeight: 1.5, color: C.ink },
  optRight: { background: "#E8F3EC", borderColor: C.green, color: "#1E4D3A" },
  optWrong: { background: "#FBEAE8", borderColor: C.red, color: "#8A201C" },
  explain: { background: C.paper, borderRadius: 10, padding: "14px 16px", fontSize: 14.5, lineHeight: 1.6, marginTop: 4 },
  quizDone: { textAlign: "center", marginTop: 22, borderTop: `1px dashed ${C.line}`, paddingTop: 22 },
  scoreBig: { fontFamily: "'Black Han Sans',sans-serif", fontSize: 48, color: C.ink },
  scoreMsg: { color: C.inkSoft, fontSize: 15, margin: "6px 0 16px" },
  noteCard: { background: C.card, border: `1px solid ${C.line}`, borderRadius: 13, padding: "15px 17px", marginBottom: 11, boxShadow: "0 4px 14px rgba(43,37,32,.04)" },
  noteTop: { display: "flex", alignItems: "center", gap: 9, cursor: "pointer", marginBottom: 9 },
  noteTag: { color: "#fff", fontSize: 11, fontWeight: 700, borderRadius: 6, padding: "2px 8px" },
  noteTopic: { fontWeight: 700, fontSize: 14.5, flex: 1 },
  noteArrow: { color: C.muted, fontSize: 11 },
  noteQ: { fontSize: 15, lineHeight: 1.55, color: C.ink },
  noteDetail: { marginTop: 13 },
  noteOpt: { border: `1.5px solid ${C.line}`, borderRadius: 9, padding: "10px 13px", fontSize: 14.5, marginBottom: 7, color: C.inkSoft },
  noteRight: { background: "#E8F3EC", borderColor: C.green, color: "#1E4D3A", fontWeight: 600 },
  noteMine: { background: "#FBEAE8", borderColor: C.red, color: "#8A201C" },
  noteExp: { background: C.paper, borderRadius: 9, padding: "12px 14px", fontSize: 14, lineHeight: 1.65, marginTop: 4 },
  noteDel: { width: "100%", marginTop: 11, border: `1.5px solid ${C.green}`, background: "#fff", color: C.green, borderRadius: 9, padding: "10px", fontWeight: 700, fontSize: 13.5, cursor: "pointer", fontFamily: "inherit" },
  placeholder: { textAlign: "center", color: C.muted, padding: "44px 0", fontSize: 14.5 },
  err: { background: "#FBEAE8", color: C.red, padding: "12px 15px", borderRadius: 10, marginBottom: 14, fontSize: 14 },
  loader: { display: "flex", gap: 11, alignItems: "center", justifyContent: "center", padding: "40px 0", color: C.inkSoft, fontSize: 14.5 },
  spinner: { width: 20, height: 20, border: `3px solid ${C.line}`, borderTopColor: C.orange, borderRadius: "50%", animation: "spin .8s linear infinite" },
};
