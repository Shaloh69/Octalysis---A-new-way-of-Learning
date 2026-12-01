# scratch, untracked: B0 v5 (round five) -- the online engines read book
# chapter 15's 14 figures, scored exactly as the paused local run was.
#   python scripts/.b0-crop.tmp.py <figs dir>          (once: crops + exact labels)
#   python scripts/.b0-cloud.tmp.py <figs dir> <out.json> engine:model [engine:model ...]
# engines: anthropic (claude-opus-5-5), ollama-cloud, groq, cloudflare.
# Keys come from the root .env (gitignored) and are never printed:
#   ANTHROPIC_API_KEY, OLLAMA_API_KEY, GROQ_API_KEY,
#   CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN
# Model names for the three free engines change often: check each catalogue
# for a current VISION model before a run, and say which was used.
import base64, json, re, sys, time, urllib.error, urllib.request
from pathlib import Path

FIGS, OUT, SPECS = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3:]
env = {}
for line in Path(".env").read_text(encoding="utf8").splitlines():
    m = re.match(r"^([A-Z_]+)=(.*)$", line)
    if m:
        env[m.group(1)] = m.group(2).strip().strip("\"'")
meta = json.loads((FIGS / "figures.json").read_text(encoding="utf8"))

SCHEMA = {
    "type": "object",
    "properties": {
        "kind": {"type": "string", "enum": ["block diagram", "timing diagram", "table", "chart", "instruction format", "code listing", "graph", "other"]},
        "labels": {"type": "array", "items": {"type": "string"}},
        "summary": {"type": "string"},
    },
    "required": ["kind", "labels", "summary"],
    "additionalProperties": False,
}
PROMPT = (
    "This is a figure from a computer architecture textbook (Stallings, chapter 15, RISC). "
    "Its caption is: \"{caption}\".\n"
    "1. kind: what sort of figure it is.\n"
    "2. labels: every piece of text printed in the figure, exactly as printed, one per item. "
    "Do not add text that is not printed in it.\n"
    "3. summary: two to four sentences saying what the figure shows and what a student should take from it, "
    "using only what is visible. No praise, no filler.\n"
    "Answer only with JSON with the keys kind, labels and summary."
)


def http(url, body, headers, timeout=300):
    req = urllib.request.Request(url, data=json.dumps(body).encode(), headers={"Content-Type": "application/json", **headers})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read()), dict(r.headers)


def run_anthropic(model, img, prompt):
    import anthropic  # pip install anthropic
    client = anthropic.Anthropic(api_key=env["ANTHROPIC_API_KEY"])
    r = client.beta.messages.create(
        model=model, max_tokens=16000,
        betas=["server-side-fallback-2026-07-01"], fallbacks="default",
        output_config={"effort": "low", "format": {"type": "json_schema", "schema": SCHEMA}},
        messages=[{"role": "user", "content": [
            {"type": "image", "source": {"type": "base64", "media_type": "image/png", "data": img}},
            {"type": "text", "text": prompt},
        ]}],
    )
    if r.stop_reason == "refusal":
        raise RuntimeError(f"refusal: {getattr(r.stop_details, 'category', None)}")
    text = next(b.text for b in r.content if b.type == "text")
    return text, {"in": r.usage.input_tokens, "out": r.usage.output_tokens, "served_by": r.model}


def run_ollama_cloud(model, img, prompt):
    body = {"model": model, "stream": False, "format": SCHEMA, "options": {"temperature": 0.2},
            "messages": [{"role": "user", "content": prompt, "images": [img]}]}
    r, _ = http("https://ollama.com/api/chat", body, {"Authorization": f"Bearer {env['OLLAMA_API_KEY']}"})
    return r["message"]["content"], {"out": r.get("eval_count")}


def run_openai_compatible(url, token, model, img, prompt):
    body = {"model": model, "temperature": 0.2, "response_format": {"type": "json_object"},
            "messages": [{"role": "user", "content": [
                {"type": "text", "text": prompt},
                {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{img}"}},
            ]}]}
    r, headers = http(url, body, {"Authorization": f"Bearer {token}"})
    quota = {k: v for k, v in headers.items() if "ratelimit" in k.lower()}
    return r["choices"][0]["message"]["content"], {"out": (r.get("usage") or {}).get("completion_tokens"), "quota": quota}


def run(engine, model, img, prompt):
    if engine == "anthropic":
        return run_anthropic(model, img, prompt)
    if engine == "ollama-cloud":
        return run_ollama_cloud(model, img, prompt)
    if engine == "groq":
        return run_openai_compatible("https://api.groq.com/openai/v1/chat/completions", env["GROQ_API_KEY"], model, img, prompt)
    if engine == "cloudflare":
        url = f"https://api.cloudflare.com/client/v4/accounts/{env['CLOUDFLARE_ACCOUNT_ID']}/ai/v1/chat/completions"
        return run_openai_compatible(url, env["CLOUDFLARE_API_TOKEN"], model, img, prompt)
    raise ValueError(f"unknown engine {engine}")


TOK = re.compile(r"[A-Za-z0-9#=+/]+")
def toks(s):
    return {t.lower() for t in TOK.findall(s) if len(t) >= 2 or t.isdigit()}


results = json.loads(OUT.read_text(encoding="utf8")) if OUT.exists() else {}
for spec in SPECS:
    engine, model = spec.split(":", 1)
    rows = results.setdefault(spec, {})
    for n in sorted(meta, key=int):
        if n in rows and "error" not in rows[n]:
            continue
        f = meta[n]
        img = base64.b64encode((FIGS / f["file"]).read_bytes()).decode()
        caption = re.sub(r"\s+", " ", f["caption"].replace("­", "").replace("​", ""))
        t0 = time.time()
        try:
            text, usage = run(engine, model, img, PROMPT.format(caption=caption))
        except Exception as e:  # a refusal, a quota, a timeout: a result too
            detail = e.read().decode(errors="replace")[:200] if isinstance(e, urllib.error.HTTPError) else str(e)[:200]
            rows[n] = {"error": detail, "wall_s": round(time.time() - t0, 1)}
            OUT.write_text(json.dumps(results, indent=1, ensure_ascii=False), encoding="utf8")
            print(spec, n, "ERROR", detail[:100], flush=True)
            continue
        wall = time.time() - t0
        try:
            out = json.loads(text); ok = True
        except Exception:
            out = {"labels": [], "summary": text}; ok = False
        truth = toks(" ".join(f["labels"]))
        said = toks(" ".join(out.get("labels", [])))
        recall = len(truth & said) / max(1, len(truth))
        invented = sorted(said - truth - toks(caption))
        rows[n] = {"json_ok": ok, "kind": out.get("kind"), "labels": out.get("labels", []), "summary": out.get("summary", ""),
                   "recall": round(recall, 3), "invented": invented, "wall_s": round(wall, 1), "usage": usage}
        OUT.write_text(json.dumps(results, indent=1, ensure_ascii=False), encoding="utf8")
        print(f"{spec:40} 15.{n:<3} recall {recall:.2f}  invented {len(invented):2}  {wall:6.1f}s  json {ok}", flush=True)
