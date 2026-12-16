// Reads public GitHub data for the profile cards and saves it to profile/data/github.json.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(await readFile(path.join(here, 'config.json'), 'utf8'));
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.log('No GITHUB_TOKEN set: skipping fetch. The cards will use sample data.');
  process.exit(0);
}

async function gql(query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors ?? json));
  return json.data;
}

const userQuery = `query($login: String!, $from: DateTime, $to: DateTime) {
  user(login: $login) {
    createdAt
    followers { totalCount }
    pullRequests { totalCount }
    issues { totalCount }
    contributionsCollection(from: $from, to: $to) {
      totalCommitContributions
      restrictedContributionsCount
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount contributionLevel } }
      }
    }
  }
}`;

const reposQuery = `query($login: String!, $after: String) {
  user(login: $login) {
    repositories(ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC, first: 100, after: $after) {
      totalCount
      pageInfo { hasNextPage endCursor }
      nodes {
        stargazerCount
        languages(first: 20, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name color } } }
      }
    }
  }
}`;

const login = config.username;
const to = new Date();
const from = new Date(to); from.setFullYear(to.getFullYear() - 1);
const u = (await gql(userQuery, { login, from: from.toISOString(), to: to.toISOString() })).user;

// All-time numbers: sum each year since the account was created.
// contributionCalendar totals include private work when "Private contributions" is on in the profile.
let commits = 0, contributions = 0;
for (let y = new Date(u.createdAt).getUTCFullYear(); y <= to.getUTCFullYear(); y++) {
  const f = new Date(Date.UTC(y, 0, 1)), t = y === to.getUTCFullYear() ? to : new Date(Date.UTC(y, 11, 31, 23, 59, 59));
  const d = await gql(`query($login:String!,$from:DateTime,$to:DateTime){user(login:$login){contributionsCollection(from:$from,to:$to){totalCommitContributions contributionCalendar{totalContributions}}}}`, { login, from: f.toISOString(), to: t.toISOString() });
  commits += d.user.contributionsCollection.totalCommitContributions;
  contributions += d.user.contributionsCollection.contributionCalendar.totalContributions;
}

let stars = 0, repoCount = 0, after = null;
const langs = {};
do {
  const r = (await gql(reposQuery, { login, after })).user.repositories;
  repoCount = r.totalCount;
  for (const n of r.nodes) {
    stars += n.stargazerCount;
    for (const e of n.languages.edges) {
      langs[e.node.name] ??= { size: 0, color: e.node.color };
      langs[e.node.name].size += e.size;
    }
  }
  after = r.pageInfo.hasNextPage ? r.pageInfo.endCursor : null;
} while (after);

const days = u.contributionsCollection.contributionCalendar.weeks.flatMap(w => w.contributionDays)
  .map(d => ({ date: d.date, count: d.contributionCount }));

const data = {
  fetchedAt: to.toISOString(),
  stats: { contributions, commits, prs: u.pullRequests.totalCount, issues: u.issues.totalCount, stars, repos: repoCount, followers: u.followers.totalCount },
  totalContributions: u.contributionsCollection.contributionCalendar.totalContributions,
  days,
  languages: Object.entries(langs).map(([name, v]) => ({ name, size: v.size, color: v.color })).sort((a, b) => b.size - a.size),
};

await mkdir(path.join(here, 'data'), { recursive: true });
await writeFile(path.join(here, 'data', 'github.json'), JSON.stringify(data, null, 2));
console.log(`Saved profile/data/github.json (${days.length} days, ${data.languages.length} languages).`);
