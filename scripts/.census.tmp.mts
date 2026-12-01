// scratch: what the real chapters contain, so the editor's schema fits it (8 Oct 2026)
import { readFileSync, readdirSync } from "node:fs";
import { parseBlocks, type Block } from "../apps/console/src/lib/reader-markdown";

const dir = "D:/Projects-Shem/Websites/2026-2027/Octalysis/content/stages";
const kinds: Record<string, number> = {};
const feats: Record<string, number> = {};
const attrs: Record<string, number> = {};
let blocks = 0;
const bump = (o: Record<string, number>, k: string) => (o[k] = (o[k] ?? 0) + 1);
const walk = (bs: Block[], kind: string) => {
  for (const b of bs) {
    bump(feats, `${kind}:${b.t}${b.t === "h" ? b.level : ""}`);
    if (b.t === "quote") walk(b.c, kind + ">q");
  }
};
for (const f of readdirSync(dir).filter((n) => /^\d\d(\.draft)?\.md$/.test(n))) {
  const text = readFileSync(`${dir}/${f}`, "utf8").replace(/\r\n/g, "\n").replace(/^---\n[\s\S]*?\n---\n/, "");
  const re = /<!-- block: ([^>]*?)-->/g;
  const heads = [...text.matchAll(re)];
  const parts = text.split(/<!-- block: [^>]*-->/).slice(1);
  parts.forEach((body, i) => {
    blocks++;
    const head = heads[i]![1]!.trim();
    const kind = head.split(/\s+/)[0]!;
    bump(kinds, kind);
    for (const m of head.matchAll(/(\w+)="[^"]*"/g)) bump(attrs, `${kind}.${m[1]}`);
    if (kind === "code") return;
    walk(parseBlocks(body.trim()), kind);
  });
}
console.log({ blocks, kinds, attrs });
console.log(feats);
