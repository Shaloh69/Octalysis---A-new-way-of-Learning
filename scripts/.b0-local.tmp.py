# B0 (scratch): three local models read book chapter 15's 14 figures.
# Scores against the PDF's own text layer (exact labels), not by eye alone.
#   python bench.py <figs dir> <out json> model [model ...]
import base64, json, re, subprocess, sys, time, urllib.error, urllib.request
from pathlib import Path

FIGS, OUT, MODELS = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3:]
OLLAMA = "http://127.0.0.1:11434"
meta = json.loads((FIGS / "figures.json").read_text(encoding="utf8"))

SCHEMA = {
    "type": "object",
    "properties": {
        "kind": {"type": "string", "enum": ["block diagram", "timing diagram", "table", "chart", "instruction format", "code listing", "graph", "other"]},
        "labels": {"type": "array", "items": {"type": "string"}},
        "summary": {"type": "string"},
    },
    "required": ["kind", "labels", "summary"],
}
PROMPT = (
    "This is a figure from a computer architecture textbook (Stallings, chapter 15, RISC). "
    "Its caption is: \"{caption}\".\n"
    "1. kind: what sort of figure it is.\n"
    "2. labels: every piece of text printed in the figure, exactly as printed, one per item. "
    "Do not add text that is not printed in it.\n"
    "3. summary: two to four sentences saying what the figure shows and what a student should take from it, "
    "using only what is visible. No praise, no filler.\n"
    "Answer in JSON."
)

def post(path, body, timeout=900):
    req = urllib.request.Request(OLLAMA + path, data=json.dumps(body).encode(), headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read())

TOK = re.compile(r"[A-Za-z0-9#=+/]+")
def toks(s):
    return {t.lower() for t in TOK.findall(s) if len(t) >= 2 or t.isdigit()}

results = json.loads(OUT.read_text(encoding="utf8")) if OUT.exists() else {}
for model in MODELS:
    rows = results.setdefault(model, {})
    for n in sorted(meta, key=int):
        if n in rows and "error" not in rows[n]:
            continue
        f = meta[n]
        img = base64.b64encode((FIGS / f["file"]).read_bytes()).decode()
        caption = re.sub(r"\s+", " ", f["caption"].replace("­", "").replace("​", ""))
        t0 = time.time()
        body = {
            "model": model, "stream": False, "think": False, "format": SCHEMA,
            "options": {"temperature": 0.2, "num_ctx": 8192},
            "messages": [{"role": "user", "content": PROMPT.format(caption=caption), "images": [img]}],
        }
        try:
            try:
                r = post("/api/chat", body)
            except urllib.error.HTTPError as e:
                if "think" not in e.read().decode(errors="replace").lower():
                    raise
                body.pop("think")  # a model without a thinking mode refuses the flag
                r = post("/api/chat", body)
        except Exception as e:  # a timeout or a refused load is a result too
            rows[n] = {"error": str(e)[:200], "wall_s": round(time.time() - t0, 1)}
            OUT.write_text(json.dumps(results, indent=1, ensure_ascii=False), encoding="utf8")
            print(model, n, "ERROR", str(e)[:100], flush=True)
            continue
        wall = time.time() - t0
        text = r.get("message", {}).get("content", "")
        try:
            out = json.loads(text); ok = True
        except Exception:
            out = {"labels": [], "summary": text}; ok = False
        truth = toks(" ".join(f["labels"]))
        allowed = truth | toks(caption)
        said = toks(" ".join(out.get("labels", [])))
        recall = len(truth & said) / max(1, len(truth))
        invented = sorted(said - allowed)
        rows[n] = {
            "json_ok": ok, "kind": out.get("kind"), "labels": out.get("labels", []), "summary": out.get("summary", ""),
            "recall": round(recall, 3), "invented": invented, "invented_n": len(invented), "truth_n": len(truth),
            "wall_s": round(wall, 1), "eval_tokens": r.get("eval_count"),
            "tok_s": round(r["eval_count"] / (r["eval_duration"] / 1e9), 1) if r.get("eval_duration") else None,
            "load_s": round(r.get("load_duration", 0) / 1e9, 1),
        }
        OUT.write_text(json.dumps(results, indent=1, ensure_ascii=False), encoding="utf8")
        print(f"{model:14} 15.{n:<3} recall {recall:.2f}  invented {len(invented):2}  {wall:6.1f}s  {rows[n]['tok_s']} tok/s  json {ok}", flush=True)
    ps = subprocess.run(["C:/Users/Shaloh/AppData/Local/Programs/Ollama/ollama.exe", "ps"], capture_output=True, text=True).stdout
    results.setdefault("_ps", {})[model] = ps
    OUT.write_text(json.dumps(results, indent=1, ensure_ascii=False), encoding="utf8")
    print(ps, flush=True)
