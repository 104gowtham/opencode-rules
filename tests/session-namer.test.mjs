import { buildTitle, keywords, isGeneric, project, userTexts } from "file:///C:/Users/Hp/.config/opencode/plugins/session-namer.js";

let pass = 0;
let fail = 0;
const eq = (label, got, want) => {
  const a = JSON.stringify(got);
  const b = JSON.stringify(want);
  const ok = a === b;
  ok ? pass++ : fail++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${label}${ok ? "" : `\n        got:  ${a}\n        want: ${b}`}`);
};
const ok = (label, cond) => {
  cond ? pass++ : fail++;
  console.log(`${cond ? "ok  " : "FAIL"}  ${label}`);
};
const stampOf = (d) =>
  `Casual · ${d.toLocaleString("en-US", { month: "short" })} ${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

const HOME = "C:\\Users\\Hp";
const PROJ = "C:\\Users\\Hp\\Desktop\\projects\\m2-mcq";
const D = new Date(2026, 9, 30, 8, 5);
const AT = D.getTime();

// --- the reported problem ------------------------------------------------
eq("bare greeting -> timestamped placeholder", buildTitle({ texts: ["hey"], dir: HOME, createdAt: AT }), stampOf(D));
ok(
  "two bare greetings are distinguishable",
  buildTitle({ texts: ["hey"], dir: HOME, createdAt: AT }) !==
    buildTitle({ texts: ["hey"], dir: HOME, createdAt: AT + 60_000 }),
);
for (const t of [
  "Greeting",
  "Greeting ",
  "Friendly greeting",
  "Quick hello",
  "Quick check-in",
  "Casual check-in chat",
  "Small talk",
  "New session",
  "Untitled",
  "",
  null,
]) {
  ok(`generic: ${JSON.stringify(t)}`, isGeneric(t));
}
ok("real title is not generic", !isGeneric("Tearing down M2-mcq and WR-mcq"));
ok("keyword title is not generic", !isGeneric("Work auto naming sessions"));

// --- real content --------------------------------------------------------
eq(
  "greeting then task -> uses the task",
  buildTitle({
    texts: ["hey", "buddy we gotta work on your auto naming for sessions, its kinda all over the place"],
    dir: HOME,
    createdAt: AT,
  }),
  "Work auto naming sessions",
);
eq(
  "project gets a prefix",
  buildTitle({ texts: ["tear down the m2-mcq Pages project and the repo"], dir: PROJ, createdAt: AT }),
  "m2-mcq · Tear Pages project repo",
);
eq(
  "project name is not repeated",
  buildTitle({ texts: ["m2-mcq is dead, delete it"], dir: PROJ, createdAt: AT }),
  "m2-mcq · Dead delete",
);
eq(
  "greeting-only first message is skipped entirely",
  buildTitle({ texts: ["hey buddy", "world"], dir: HOME, createdAt: AT }),
  "World",
);
eq("fenced code ignored", keywords("```js\nconst x = 1\n```\nfix the login bug"), "fix login bug");
eq("dcp refs stripped", keywords("@148@ rename the session titles"), "rename session titles");
eq("markdown noise removed", keywords("## Session naming\n\n- fix **titles**"), "Session naming fix titles");
ok("caps at 58 chars", (keywords("implement a completely deterministic session title generator for opencode today") || "").length <= 58);
ok("no trailing space when clamped", !(keywords("aaaaaaaaaaaa bbbbbbbbbbbb cccccccccccc dddddddddddd eeeeeeeeeeee") || "").endsWith(" "));
eq("greeting-only -> null", keywords("hey bro"), null);
eq("numbers survive", keywords("fix 404 on /api/v2"), "fix 404 /api/v2");
eq("underscores and dots survive", keywords("m2_formatted.xlsx is broken"), "m2_formatted.xlsx broken");
eq(
  "instruction words are dropped",
  keywords("answer in one short line: in wuthering waves, which element counters havoc"),
  "wuthering waves element counters havoc",
);
eq("trailing colon is trimmed", keywords("in one line: which element"), "element");
eq("mid-word dot survives", keywords("open package.json please"), "open package.json");

// --- helpers -------------------------------------------------------------
eq("project from Windows path", project(PROJ), "m2-mcq");
eq("project from forward-slash path", project("C:/Users/Hp/Desktop/projects/jigsaw"), "jigsaw");
eq("home dir is not a project", project(HOME), "");
eq("undefined dir is safe", project(undefined), "");
eq(
  "userTexts filters by role",
  userTexts([{ type: "user", text: "a" }, { type: "assistant", text: "b" }, { role: "user", text: "c" }]),
  ["a", "c"],
);
eq(
  "userTexts digs into parts",
  userTexts([{ type: "user", content: [{ type: "text", text: "hello" }, { type: "text", text: "world" }] }]),
  ["hello", "world"],
);
eq("userTexts survives junk", userTexts([null, 1, "x"]), []);

console.log(`\n${pass}/${pass + fail} passed`);
if (fail) process.exit(1);
