// Renders the profile cards as static SVGs so the README never depends on a third-party card service.
// Usage: GITHUB_TOKEN=... GH_LOGIN=errorxfatir node scripts/generate.mjs
import { mkdirSync, writeFileSync } from "node:fs";

const login = process.env.GH_LOGIN || "errorxfatir";
const token = process.env.GITHUB_TOKEN;
if (!token) throw new Error("GITHUB_TOKEN is required");

const C = {
  bg: "#0d1117",
  card: "#101720",
  border: "#30363d",
  text: "#e6edf3",
  muted: "#8b949e",
  faint: "#7d8590",
  green: "#39d353",
  blue: "#58a6ff",
  gold: "#e3b341",
};

const langColors = {
  TypeScript: "#3178c6",
  JavaScript: "#f1e05a",
  HTML: "#e34c26",
  CSS: "#563d7c",
  SCSS: "#c6538c",
  Python: "#3572a5",
  Shell: "#89e051",
  Go: "#00add8",
  Rust: "#dea584",
  Java: "#b07219",
  Vue: "#41b883",
  Svelte: "#ff3e00",
  "C++": "#f34b7d",
  C: "#555555",
  SQL: "#e38c00",
  Dockerfile: "#384d54",
};

const esc = (value) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const api = async (path) => {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "reelmates-profile-cards",
    },
  });
  if (!res.ok) throw new Error(`GET ${path} -> ${res.status} ${await res.text()}`);
  return res.json();
};

const gql = async (query, variables) => {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "reelmates-profile-cards",
    },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json();
  if (!res.ok || body.errors) throw new Error(`graphql -> ${res.status} ${JSON.stringify(body.errors ?? body)}`);
  return body.data;
};

const fmt = (n) => new Intl.NumberFormat("en", { notation: n >= 10000 ? "compact" : "standard" }).format(n);

async function avatarDataUri() {
  const res = await fetch(`https://github.com/${login}.png?size=460`);
  if (!res.ok) throw new Error(`avatar -> ${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  return `data:image/png;base64,${bytes.toString("base64")}`;
}

function card(width, height, inner) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${C.bg}"/>
      <stop offset="1" stop-color="${C.card}"/>
    </linearGradient>
    <clipPath id="avatarClip"><circle cx="112" cy="150" r="76"/></clipPath>
  </defs>
  <rect width="${width}" height="${height}" rx="18" fill="url(#bg)"/>
  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="18" fill="none" stroke="${C.border}"/>
${inner}
</svg>
`;
}

function statsCard({ user, avatar, repos, stars, commitsYear, languages }) {
  const joined = new Date(user.created_at).toLocaleDateString("en", { month: "short", year: "numeric" });
  const bio = (user.bio || "").length > 64 ? `${user.bio.slice(0, 61)}…` : user.bio || "";
  const place = [user.location, `on GitHub since ${joined}`].filter(Boolean).join(" · ");
  const total = languages.reduce((sum, l) => sum + l.bytes, 0) || 1;
  const top = languages.slice(0, 5);

  let x = 220;
  const bar = [];
  for (const language of top) {
    const width = Math.max(6, Math.round((language.bytes / total) * 720));
    bar.push(`<rect x="${x}" y="358" width="${width}" height="12" rx="6" fill="${language.color}"/>`);
    x += width;
  }

  const legend = top
    .map((language, index) => {
      const lx = 220 + (index % 3) * 250;
      const ly = 398 + Math.floor(index / 3) * 24;
      const pct = ((language.bytes / total) * 100).toFixed(1);
      return `<g>
    <circle cx="${lx}" cy="${ly - 4}" r="5" fill="${language.color}"/>
    <text x="${lx + 14}" y="${ly}" font-family="Segoe UI, Helvetica Neue, Arial, sans-serif" font-size="13" fill="${C.text}">${esc(language.name)}</text>
    <text x="${lx + 130}" y="${ly}" font-family="Segoe UI, Helvetica Neue, Arial, sans-serif" font-size="13" fill="${C.faint}">${pct}%</text>
  </g>`;
    })
    .join("\n");

  const stats = [
    { label: "Public repositories", value: fmt(repos) },
    { label: "Followers", value: fmt(user.followers) },
    { label: "Commits this year", value: fmt(commitsYear) },
    { label: "Stars earned", value: fmt(stars) },
  ]
    .map(
      (stat, index) => `<g>
    <text x="${220 + index * 200}" y="268" font-family="Segoe UI, Helvetica Neue, Arial, sans-serif" font-size="30" font-weight="700" fill="${C.text}">${stat.value}</text>
    <text x="${220 + index * 200}" y="292" font-family="Segoe UI, Helvetica Neue, Arial, sans-serif" font-size="13" fill="${C.faint}">${stat.label}</text>
  </g>`,
    )
    .join("\n");

  const inner = `  <circle cx="112" cy="150" r="80" fill="${C.bg}" stroke="${C.border}"/>
  <image href="${avatar}" x="36" y="74" width="152" height="152" clip-path="url(#avatarClip)"/>
  <circle cx="112" cy="150" r="76" fill="none" stroke="${C.green}" stroke-width="2" opacity="0.6"/>

  <text x="220" y="106" font-family="Segoe UI, Helvetica Neue, Arial, sans-serif" font-size="34" font-weight="700" fill="${C.text}">${esc(user.name || login)}</text>
  <text x="220" y="132" font-family="Segoe UI, Helvetica Neue, Arial, sans-serif" font-size="15" fill="${C.blue}">@${esc(login)}</text>
  <text x="220" y="162" font-family="Segoe UI, Helvetica Neue, Arial, sans-serif" font-size="15" fill="${C.muted}">${esc(bio)}</text>
  <text x="220" y="188" font-family="Segoe UI, Helvetica Neue, Arial, sans-serif" font-size="13" fill="${C.faint}">${esc(place)}</text>

  <line x1="36" y1="222" x2="964" y2="222" stroke="${C.border}"/>
${stats}
  <line x1="36" y1="322" x2="964" y2="322" stroke="${C.border}"/>
  <text x="220" y="348" font-family="Segoe UI, Helvetica Neue, Arial, sans-serif" font-size="13" fill="${C.faint}">Most used languages</text>
${bar.join("\n")}
${legend}`;

  return card(1000, 428, inner);
}

function calendarCard({ contributions }) {
  const weeks = contributions.weeks.slice(-53);
  const total = weeks.reduce((sum, week) => sum + week.days.reduce((s, d) => s + d.count, 0), 0);
  const max = Math.max(1, ...weeks.flatMap((week) => week.days.map((day) => day.count)));
  const level = (count) => {
    if (count === 0) return "#161b22";
    const ratio = count / max;
    if (ratio > 0.66) return "#39d353";
    if (ratio > 0.33) return "#26a641";
    if (ratio > 0.12) return "#006d32";
    return "#0e4429";
  };

  const startX = 58;
  const startY = 92;
  const step = 15;

  const cells = [];
  const monthLabels = [];
  let lastMonth = -1;
  weeks.forEach((week, wi) => {
    week.days.forEach((day) => {
      cells.push(
        `<rect x="${startX + wi * step}" y="${startY + day.weekday * step}" width="12" height="12" rx="2.5" fill="${level(day.count)}"><title>${day.date}: ${day.count} contribution${day.count === 1 ? "" : "s"}</title></rect>`,
      );
    });
    const date = new Date(`${week.days[0].date}T00:00:00Z`);
    if (date.getUTCMonth() !== lastMonth) {
      lastMonth = date.getUTCMonth();
      monthLabels.push(
        `<text x="${startX + wi * step}" y="80" font-family="Segoe UI, Helvetica Neue, Arial, sans-serif" font-size="11" fill="${C.faint}">${date.toLocaleDateString("en", { month: "short", timeZone: "UTC" })}</text>`,
      );
    }
  });

  const weekdayLabels = [
    [1, "Mon"],
    [3, "Wed"],
    [5, "Fri"],
  ]
    .map(
      ([day, label]) =>
        `<text x="20" y="${startY + day * step + 10}" font-family="Segoe UI, Helvetica Neue, Arial, sans-serif" font-size="11" fill="${C.faint}">${label}</text>`,
    )
    .join("\n");

  const current = contributions.currentStreak;
  const longest = contributions.longestStreak;

  const inner = `  <text x="36" y="42" font-family="Segoe UI, Helvetica Neue, Arial, sans-serif" font-size="14" font-weight="600" fill="${C.text}">Contribution calendar</text>
  <text x="964" y="42" text-anchor="end" font-family="Segoe UI, Helvetica Neue, Arial, sans-serif" font-size="13" fill="${C.faint}">${fmt(total)} contributions in the last year</text>
  <line x1="36" y1="56" x2="964" y2="56" stroke="${C.border}"/>
${monthLabels.join("\n")}
${weekdayLabels}
${cells.join("\n")}
  <text x="36" y="212" font-family="Segoe UI, Helvetica Neue, Arial, sans-serif" font-size="13" fill="${C.faint}">Current streak <tspan fill="${C.text}" font-weight="600">${current} ${current === 1 ? "day" : "days"}</tspan> · Longest streak <tspan fill="${C.text}" font-weight="600">${longest} ${longest === 1 ? "day" : "days"}</tspan></text>`;

  return card(1000, 232, inner);
}

function repoCard(repo) {
  const wrap = (text, width) => {
    const words = (text || "").split(/\s+/);
    const lines = [];
    let line = "";
    for (const word of words) {
      if ((line + " " + word).trim().length > width) {
        lines.push(line.trim());
        line = word;
      } else {
        line += ` ${word}`;
      }
    }
    if (line.trim()) lines.push(line.trim());
    return lines.slice(0, 2);
  };

  const body = wrap(repo.description || "", 86)
    .map(
      (line, index) =>
        `<text x="36" y="${112 + index * 22}" font-family="Segoe UI, Helvetica Neue, Arial, sans-serif" font-size="14" fill="${C.muted}">${esc(line)}</text>`,
    )
    .join("\n");

  const updated = new Date(repo.pushed_at).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" });
  const languageColor = langColors[repo.language] || C.green;

  const inner = `  <rect x="0.5" y="0.5" width="999" height="183" rx="18" fill="none" stroke="${C.border}"/>
  <circle cx="942" cy="62" r="26" fill="none" stroke="${C.gold}" stroke-width="1.5" opacity="0.8"/>
  <circle cx="942" cy="52" r="4" fill="${C.gold}"/>
  <circle cx="952" cy="58" r="4" fill="${C.gold}"/>
  <circle cx="952" cy="68" r="4" fill="${C.gold}"/>
  <circle cx="942" cy="74" r="4" fill="${C.gold}"/>
  <circle cx="932" cy="68" r="4" fill="${C.gold}"/>
  <circle cx="932" cy="58" r="4" fill="${C.gold}"/>
  <text x="36" y="72" font-family="Segoe UI, Helvetica Neue, Arial, sans-serif" font-size="26" font-weight="700" fill="${C.blue}">${esc(repo.name)}</text>
${body}
  <g transform="translate(36, 162)">
    <circle cx="5" cy="-4" r="5" fill="${languageColor}"/>
    <text x="16" y="0" font-family="Segoe UI, Helvetica Neue, Arial, sans-serif" font-size="13" fill="${C.faint}">${esc(repo.language || "Code")}</text>
    <text x="130" y="0" font-family="Segoe UI, Helvetica Neue, Arial, sans-serif" font-size="13" fill="${C.gold}">&#9733; ${repo.stargazers_count}</text>
    <text x="210" y="0" font-family="Segoe UI, Helvetica Neue, Arial, sans-serif" font-size="13" fill="${C.faint}">&#9906; ${repo.forks_count}</text>
    <text x="300" y="0" font-family="Segoe UI, Helvetica Neue, Arial, sans-serif" font-size="13" fill="${C.faint}">Updated ${updated}</text>
  </g>`;

  return card(1000, 184, inner);
}

async function main() {
  const [user, repos, contributionsData, avatar] = await Promise.all([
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
    avatarDataUri(),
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
    .map(([name, bytes]) => ({ name, bytes, color: langColors[name] || C.faint }))
    .sort((a, b) => b.bytes - a.bytes);

  const collection = contributionsData.user.contributionsCollection;
  const weeks = collection.contributionCalendar.weeks.map((week) => ({
    days: week.contributionDays.map((day) => ({
      date: day.date,
      count: day.contributionCount,
      weekday: day.weekday,
    })),
  }));

  const streak = (weeksIn) => {
    const days = weeksIn.flatMap((week) => week.days);
    let longest = 0;
    let run = 0;
    for (const day of days) {
      run = day.count > 0 ? run + 1 : 0;
      longest = Math.max(longest, run);
    }
    let current = 0;
    for (let i = days.length - 1; i >= 0; i -= 1) {
      if (days[i].count > 0) current += 1;
      else if (i === days.length - 1) continue;
      else break;
    }
    return { longest, current };
  };

  const { current, longest } = streak(weeks);

  mkdirSync("assets", { recursive: true });
  writeFileSync(
    "assets/stats.svg",
    statsCard({
      user,
      avatar,
      repos: user.public_repos,
      stars,
      commitsYear: collection.totalCommitContributions,
      languages,
    }),
  );
  writeFileSync(
    "assets/calendar.svg",
    calendarCard({ contributions: { weeks, currentStreak: current, longestStreak: longest } }),
  );

  const featured = publicRepos.find((repo) => repo.name === "reelmates") || publicRepos[0];
  if (featured) writeFileSync("assets/reelmates.svg", repoCard(featured));

  console.log(`stats.svg + calendar.svg written (${languages.length} languages, ${weeks.length} weeks)`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
