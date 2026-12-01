// scratch: today's changelog entry (8 Oct 2026) and the roadmap's Profiles line.
import { readFileSync, writeFileSync } from "node:fs";

const hf = "content/changelog/highlights.json";
const j = JSON.parse(readFileSync(hf, "utf8"));
const e = j.updates.find((u) => u.date === "2026-10-08");
e.teachers.push(
  "Profile pictures, first half: the database and the server are done and on the live project. A picture is cropped to a square and re-encoded to a small WebP in the student's browser (a phone photo's location data is dropped), stored in a private bucket, and shown to classmates and teachers. A teacher can remove a student's picture, the admin anyone's, each with a reason in the audit log, and the student is told. The roster, a student's record and the teachers list already carry the picture; their pages for it, and your own profile page, are next.",
  "The student chat is Messenger-shaped on a phone: the rooms are a list, and opening a room fills the screen with the room's name, the messages and the composer, with the top bar, tabs and mission panel out of the way. The console's chat is unchanged.",
  "Students get a ? button in the top bar that runs a nine-step tour of the app, and runs by itself once, on their first visit to the map.",
);
e.studentTitle = e.studentTitle ?? "Your profile, a Messenger-style chat, and a tour";
e.students = [
  "You can add a profile picture. Choose one, drag it into place, zoom, and use it: your classmates and your teachers see it, and your teacher can remove it. Until you add one, your system draws a planet for you from your student ID. Your name, student number and classes are on the same page, which you reach from your picture in the top bar.",
  "Chat looks and works like Messenger on a phone: the rooms are a list, and opening one fills the screen with the messages, with the bar, tabs and mission panel out of the way. The arrow (or your phone's Back) returns to the rooms. Messages are bubbles with a face beside each speaker.",
  "There is a ? in the top bar. It walks you through the app in nine short steps, and it starts by itself the first time you open the map. Press it whenever you want it again.",
];
writeFileSync(hf, JSON.stringify(j, null, 2) + "\n");

const rf = "content/changelog/roadmap.json";
const r = JSON.parse(readFileSync(rf, "utf8"));
const p = r.next.find((n) => n.id === "Profiles");
p.state = "in progress";
p.what = "A profile page with an uploaded picture for students, teachers and the admin. Done: the database, the server, the student's page and picture. Next: the teacher's and admin's /profile, and the picture on the roster, a student's record, the chat and the teachers pages.";
writeFileSync(rf, JSON.stringify(r, null, 2) + "\n");
console.log("ok", p.state);
