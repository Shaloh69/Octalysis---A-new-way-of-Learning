import { readFileSync, writeFileSync } from "node:fs";

let f = "design/templates/console/profile/SPEC.md";
let s = readFileSync(f, "utf8");
s = s.replace("| `/chat` | author faces on messages, and the thread header |", "| `/chat` | author faces on messages (a thread's header has none) |");
s = s.replace(
  "and 380 on all three themes, then the claims below).",
  "and 380 on all three themes, then the claims below; 46 tests, green 9 Oct 2026).",
);
writeFileSync(f, s);

f = "apps/console/CLAUDE.md";
s = readFileSync(f, "utf8");
const crlf = s.includes("\r\n");
if (crlf) s = s.replace(/\r\n/g, "\n");
const row =
  "| `/profile` | **a teacher's or the admin's own page and picture** (PROFILES, 9 Oct 2026; `design/templates/console/profile/SPEC.md`, `docs/PROFILES-PLAN.md`). Linked from the shell's **account menu** (\"Your profile\"), never the nav. Three cards: **Picture** (choose, position by drag or arrow keys, zoom, use, remove; `AvatarCropper`, `avatar-image.ts` and `Avatar.tsx` are the web's, pinned identical by `apps/web/test/avatar-image.spec.ts`; the browser re-encodes to a 512 px WebP under 300 KB with no EXIF and the server checks the stored bytes), **Who you are** (name, role, Employee ID from `teacher_directory`, email; read-only) and **Your classes**. Says plainly who sees the picture (every student they teach, the other teachers and the admin, who can remove it). **The picture around the console** (same day): the shell's account block, the roster (table and list), `/students/:id` (header, and **Remove picture…** in Actions), `/chat` (author faces, **Remove picture** on a message), `/teachers` and `/teachers/:key` (**Remove picture…**). **Every Remove control is shown only when the server says `avatar.removable`** (`can_remove_avatar()`: any teacher for a student and the admin for anyone, until T2 narrows it); `components/RemovePictureDialog.tsx` asks a reason, the API audits it (`profile.avatar.removed`) and the student is told on their page |";
const at = s.indexOf("\n\n**Not built:** `/console/analytics`");
if (at < 0) throw new Error("anchor not found");
s = s.slice(0, at) + "\n" + row + s.slice(at);
writeFileSync(f, crlf ? s.replace(/\n/g, "\r\n") : s);
console.log("ok");
