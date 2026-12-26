// Renders the profile cards as static SVGs so the README never depends on a third-party card service.
// Usage: GITHUB_TOKEN=... GH_LOGIN=errorxfatir node scripts/generate.mjs
import { mkdirSync, writeFileSync } from "node:fs";

const login = process.env.GH_LOGIN || "errorxfatir";
const token = process.env.GITHUB_TOKEN;
if (!token) throw new Error("GITHUB_TOKEN is required");

// An old CRT that something else is also logged into: black glass, dried blood, amber phosphor.
const C = { bg: "#050303", panel: "#0b0606", line: "#3d1416", blood: "#b3141b", hot: "#ff3b30", amber: "#e8a13a", bone: "#e8dfcc", dim: "#ad9d90" };
const PIE = [C.hot, C.amber, C.bone, "#8f1d1d", "#8a6a3a", "#5d5550"];
const FONT = "'Courier New', Courier, monospace";

const esc = (value) =>
  String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const headers = { Authorization: `Bearer ${token}`, "User-Agent": "reelmates-profile-cards" };

const api = async (path) => {
  const res = await fetch(`https://api.github.com${path}`, { headers: { ...headers, Accept: "application/vnd.github+json" } });
  if (!res.ok) throw new Error(`GET ${path} -> ${res.status} ${await res.text()}`);
  return res.json();
};

const gql = async (query, variables) => {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json();
  if (!res.ok || body.errors) throw new Error(`graphql -> ${res.status} ${JSON.stringify(body.errors ?? body)}`);
  return body.data;
};

const fmt = (n) => new Intl.NumberFormat("en", { notation: n >= 10000 ? "compact" : "standard" }).format(n);
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

const text = (x, y, value, { size = 13, fill = C.dim, anchor = "start", bold = false, cls = "" } = {}) =>
  `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${size}" fill="${fill}" text-anchor="${anchor}"${bold ? ' font-weight="700"' : ""}${cls ? ` class="${cls}"` : ""}>${esc(value)}</text>`;

const panel = (x, y, w, h, title) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${C.panel}" stroke="${C.line}"/>
<rect x="${x}" y="${y}" width="${w}" height="24" fill="${C.line}"/>
${text(x + 10, y + 16, title, { fill: C.bone })}
${text(x + w - 10, y + 16, "[x]", { fill: C.hot, anchor: "end" })}`;

// Everything is visible without animation; motion only adds to it.
const STYLE = `.cur{animation:blink 1s steps(1) infinite}@keyframes blink{50%{opacity:0}}
.crt{animation:flick 6s steps(1) infinite}@keyframes flick{92%{opacity:.55}93%{opacity:1}96%{opacity:.7}97%{opacity:1}}
.g{opacity:0;animation:glitch 5s steps(1) infinite}@keyframes glitch{90%{opacity:.8;transform:translate(-5px,1px)}93%{opacity:.8;transform:translate(6px,-1px)}96%{opacity:0}}
.bar{transform-box:fill-box;transform-origin:bottom;animation:up 1.2s ease-out}@keyframes up{from{transform:scaleY(0)}}
.row{transform-box:fill-box;transform-origin:left;animation:right 1.2s ease-out}@keyframes right{from{transform:scaleX(0)}}
.trace{stroke-dasharray:90 910;animation:run 4s linear infinite}@keyframes run{from{stroke-dashoffset:1000}to{stroke-dashoffset:0}}
.scan{animation:scan 7s linear infinite}@keyframes scan{from{transform:translateY(-60px)}to{transform:translateY(640px)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;

function card(height, command, inner) {
  const title = `root@${login}:~$ ${command}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="${height}" viewBox="0 0 1000 ${height}" role="img">
<style>${STYLE}</style>
<defs>
<pattern id="lines" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="1.5" fill="#000" opacity=".3"/></pattern>
<radialGradient id="glass" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></radialGradient>
<clipPath id="screen"><rect width="1000" height="${height}" rx="14"/></clipPath>
</defs>
<g clip-path="url(#screen)">
<rect width="1000" height="${height}" fill="${C.bg}"/>
<g class="crt">
${text(24, 34, title, { size: 17, fill: C.hot, cls: "g" })}
${text(24, 34, title, { size: 17, fill: C.amber, bold: true })}
<rect class="cur" x="${32 + title.length * 10.2}" y="20" width="10" height="17" fill="${C.amber}"/>
${inner}
</g>
<rect class="scan" width="1000" height="50" fill="${C.hot}" opacity=".05"/>
<rect width="1000" height="${height}" fill="url(#lines)"/>
<rect width="1000" height="${height}" fill="url(#glass)"/>
</g>
<rect x="1" y="1" width="998" height="${height - 2}" rx="14" fill="none" stroke="${C.blood}" stroke-width="2"/>
</svg>
`;
}

function statsCard({ user, repos, stars, commitsYear, languages, days, recent }) {
  const counters = [
    ["PUBLIC REPOS", repos],
    ["FOLLOWERS", user.followers],
    ["COMMITS THIS YEAR", commitsYear],
    ["STARS", stars],
  ]
    .map(([label, value], i) => {
      const x = 24 + i * 242;
      return `<rect x="${x}" y="54" width="226" height="78" fill="${C.panel}" stroke="${C.line}"/>
${text(x + 14, 96, fmt(value), { size: 34, fill: C.bone, bold: true })}
${text(x + 14, 119, label, { size: 12, fill: C.amber })}`;
    })
    .join("\n");

  // Pie chart: top five languages, everything else folded into one slice.
  const total = languages.reduce((s, l) => s + l.bytes, 0) || 1;
  const slices = languages.slice(0, 5);
  const rest = languages.slice(5).reduce((s, l) => s + l.bytes, 0);
  if (rest) slices.push({ name: "Other", bytes: rest });
  const ARC = (2 * Math.PI * 42) / 100; // length of one percent of the circle
  let offset = 0;
  const pie = slices
    .map((l, i) => {
      const share = (l.bytes / total) * 100;
      const slice = `<circle cx="130" cy="272" r="42" fill="none" stroke="${PIE[i]}" stroke-width="84" stroke-dasharray="${share * ARC} ${(100 - share) * ARC}" stroke-dashoffset="${-offset * ARC}" transform="rotate(-90 130 272)"/>`;
      offset += share;
      return `${slice}
<rect x="240" y="${205 + i * 26}" width="11" height="11" fill="${PIE[i]}"/>
${text(260, 215 + i * 26, clip(l.name, 16), { fill: C.bone })}
${text(466, 215 + i * 26, `${share.toFixed(1)}%`, { anchor: "end" })}`;
    })
    .join("\n");

  // Line graph: contributions per month.
  const byMonth = new Map();
  for (const d of days) byMonth.set(d.date.slice(0, 7), (byMonth.get(d.date.slice(0, 7)) || 0) + d.count);
  const months = [...byMonth.entries()].slice(-12);
  const top = Math.max(1, ...months.map(([, n]) => n));
  const step = 420 / Math.max(1, months.length - 1);
  const points = months.map(([, n], i) => [530 + i * step, 330 - (n / top) * 120]);
  const path = points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
  const graph = `${[210, 250, 290, 330].map((y) => `<line x1="530" x2="950" y1="${y}" y2="${y}" stroke="${C.line}" stroke-dasharray="3 5"/>`).join("")}
<path d="${path}L950 330L530 330Z" fill="${C.blood}" opacity=".25"/>
<path d="${path}" fill="none" stroke="${C.blood}" stroke-width="2.5"/>
<path class="trace" d="${path}" pathLength="1000" fill="none" stroke="${C.amber}" stroke-width="3"/>
${points.map(([x, y]) => `<rect x="${x - 3}" y="${y - 3}" width="6" height="6" fill="${C.hot}"/>`).join("")}
${months.map(([m], i) => text(530 + i * step, 350, new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en", { month: "short", timeZone: "UTC" }), { size: 11, anchor: "middle" })).join("")}
${text(950, 200, `peak ${fmt(top)}`, { size: 11, fill: C.amber, anchor: "end" })}`;

  // Bar chart: which weekday gets the most work.
  const week = [0, 0, 0, 0, 0, 0, 0];
  for (const d of days) week[d.weekday] += d.count;
  const most = Math.max(1, ...week);
  const bars = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"]
    .map((label, i) => {
      const h = Math.max(2, (week[i] / most) * 120);
      const x = 54 + i * 62;
      return `<rect class="bar" x="${x}" y="${550 - h}" width="38" height="${h}" fill="${week[i] === most ? C.hot : C.blood}"/>
${text(x + 19, 544 - h, fmt(week[i]), { size: 11, fill: C.bone, anchor: "middle" })}
${text(x + 19, 570, label, { size: 11, anchor: "middle" })}`;
    })
    .join("\n");

  // Every repo pushed recently shows up here, so new ones appear on their own.
  const biggest = Math.max(1, ...recent.map((r) => r.size));
  const list = recent
    .map((r, i) => {
      const y = 435 + i * 27;
      return `${text(522, y, `> ${clip(r.name, 22)}`, { fill: C.bone })}
<rect x="730" y="${y - 10}" width="140" height="11" fill="${C.line}"/>
<rect class="row" x="730" y="${y - 10}" width="${Math.max(4, (r.size / biggest) * 140)}" height="11" fill="${C.amber}"/>
${text(962, y, clip(r.language || "-", 10), { size: 12, anchor: "end" })}`;
    })
    .join("\n");

  return card(
    600,
    "./scan --user me",
    `${counters}
${panel(24, 148, 468, 222, "languages.pie")}
${pie}
${panel(508, 148, 468, 222, "contributions.graph")}
${graph}
${panel(24, 386, 468, 198, "weekday.bars")}
${bars}
${panel(508, 386, 468, 198, "recent_repos (bar = size)")}
${list}`,
  );
}

function calendarCard({ contributions }) {
  const weeks = contributions.weeks.slice(-53);
  const counts = weeks.flatMap((w) => w.days.map((d) => d.count));
  const total = counts.reduce((s, n) => s + n, 0);
  const max = Math.max(1, ...counts);
  const level = (n) => {
    if (n === 0) return "#170d0d";
    const r = n / max;
    return r > 0.66 ? C.amber : r > 0.33 ? C.hot : r > 0.12 ? C.blood : "#5e0c11";
  };

  const cells = [];
  const labels = [];
  let lastMonth = -1;
  let lastX = -100;
  weeks.forEach((week, wi) => {
    const x = 70 + wi * 17;
    for (const d of week.days) {
      cells.push(`<rect x="${x}" y="${92 + d.weekday * 17}" width="13" height="13" fill="${level(d.count)}"/>`);
    }
    const date = new Date(`${week.days[0].date}T00:00:00Z`);
    if (date.getUTCMonth() !== lastMonth) {
      lastMonth = date.getUTCMonth();
      if (x - lastX > 34) {
        labels.push(text(x, 80, date.toLocaleDateString("en", { month: "short", timeZone: "UTC" }), { size: 11 }));
        lastX = x;
      }
    }
  });

  const day = (n) => `${n} ${n === 1 ? "day" : "days"}`;
  return card(
    252,
    "tail -f activity.log",
    `${labels.join("")}
${[[1, "Mon"], [3, "Wed"], [5, "Fri"]].map(([d, l]) => text(28, 103 + d * 17, l, { size: 11 })).join("")}
${cells.join("")}
${text(24, 232, `> current streak: ${day(contributions.currentStreak)}   longest: ${day(contributions.longestStreak)}`, { fill: C.bone })}
${text(976, 232, `${fmt(total)} contributions in the last year`, { fill: C.amber, anchor: "end" })}`,
  );
}

// Half-width card, drawn on a 500px canvas so the text stays readable two to a row.
function repoCard(repo) {
  const lines = [""];
  for (const word of (repo.description || "No description yet.").split(/\s+/)) {
    const last = lines[lines.length - 1];
    if (last && `${last} ${word}`.length > 46) lines.push(word);
    else lines[lines.length - 1] = last ? `${last} ${word}` : word;
  }
  const updated = new Date(repo.pushed_at).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" });
  const inner = `${text(24, 84, clip(repo.name.toUpperCase(), 28), { size: 25, fill: C.bone, bold: true })}
${lines.slice(0, 3).map((l, i) => text(24, 120 + i * 24, l, { size: 16, fill: C.bone })).join("")}
<line x1="24" x2="476" y1="192" y2="192" stroke="${C.line}" stroke-dasharray="4 4"/>
${text(24, 222, repo.language || "Code", { size: 16, fill: C.amber })}
${text(476, 222, updated, { size: 15, anchor: "end" })}`;

  const svg = card(244, "cat README", inner);
  return svg.replace('width="1000" height="244" viewBox="0 0 1000 244"', 'width="500" height="244" viewBox="0 0 500 244"')
    .replace(/width="1000"/g, 'width="500"')
    .replace('width="998"', 'width="498"');
}

async function main() {
  const [user, repos, contributionsData] = await Promise.all([
    api(`/users/${login}`),
    api(`/users/${login}/repos?per_page=100&type=owner&sort=pushed`),
    gql(
      `query ($login: String!) {
        user(login: $login) {
          contributionsCollection {
            totalCommitContributions
            contributionCalendar {
              weeks {
                contributionDays { date contributionCount weekday }
              }
            }
          }
        }
      }`,
      { login },
    ),
  ]);

  const publicRepos = repos.filter((repo) => !repo.private);
  const stars = publicRepos.reduce((sum, repo) => sum + repo.stargazers_count, 0);

  const languageBytes = new Map();
  await Promise.all(
    publicRepos.map(async (repo) => {
      try {
        const languages = await api(`/repos/${login}/${repo.name}/languages`);
        for (const [name, bytes] of Object.entries(languages)) {
          languageBytes.set(name, (languageBytes.get(name) || 0) + bytes);
        }
      } catch {
        // A repository can disappear or be empty; skip it rather than failing the card.
      }
    }),
  );

  const languages = [...languageBytes.entries()]
    .map(([name, bytes]) => ({ name, bytes }))
    .sort((a, b) => b.bytes - a.bytes);

  const collection = contributionsData.user.contributionsCollection;
  const weeks = collection.contributionCalendar.weeks.map((week) => ({
    days: week.contributionDays.map((day) => ({ date: day.date, count: day.contributionCount, weekday: day.weekday })),
  }));
  const days = weeks.flatMap((week) => week.days);

  let longest = 0;
  let run = 0;
  for (const day of days) {
    run = day.count > 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  let current = 0;
  for (let i = days.length - 1; i >= 0; i -= 1) {
    if (days[i].count > 0) current += 1;
    else if (i !== days.length - 1) break;
  }

  // The profile repository itself is left out of the recent list.
  const recent = publicRepos.filter((repo) => repo.name.toLowerCase() !== login.toLowerCase()).slice(0, 6);

  mkdirSync("assets", { recursive: true });
  writeFileSync(
    "assets/stats.svg",
    statsCard({ user, repos: user.public_repos, stars, commitsYear: collection.totalCommitContributions, languages, days, recent }),
  );
  writeFileSync("assets/calendar.svg", calendarCard({ contributions: { weeks, currentStreak: current, longestStreak: longest } }));

  // One card per project. To add another, add its repo name and a one-line description here.
  const projects = {
    reelmates: "A private cinema club for friends: shared calendar, TMDB search, watch history and a 3D movie diary.",
    "orbit-campusflow": "Student portal and admin dashboard, built for the CITE 26 web dev hackathon.",
    "walle-object-detection-robot": "A WALL-E robot that does object detection.",
    "one-bullet-left": "A game with enemy waves and bullets that bounce.",
  };
  for (const [name, description] of Object.entries(projects)) {
    const repo = publicRepos.find((r) => r.name.toLowerCase() === name);
    if (repo) writeFileSync(`assets/${name}.svg`, repoCard({ ...repo, description }));
  }

  console.log(`stats.svg + calendar.svg written (${languages.length} languages, ${weeks.length} weeks)`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
