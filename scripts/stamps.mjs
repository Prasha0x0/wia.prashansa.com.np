// Writes src/data/stamps.json: the newest commit of each project's repo and its day. The printed slides show it.
//   node scripts/stamps.mjs        needs the GitHub command line tool with a login
import { spawnSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const file = (name) => fileURLToPath(new URL(`../src/data/${name}`, import.meta.url));
const { projects } = JSON.parse(await readFile(file('projects.json'), 'utf8'));
const repos = projects.filter((project) => project.links.repo).map((project) => {
  const [owner, name] = new URL(project.links.repo).pathname.split('/').filter(Boolean);
  return { slug: project.slug, owner, name };
});
const query = `{${repos.map(({ owner, name }, i) => `r${i}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(name)}) { defaultBranchRef { target { ... on Commit { oid committedDate } } } }`).join(' ')}}`;
const { status, stdout, stderr } = spawnSync('gh', ['api', 'graphql', '-f', `query=${query}`], { encoding: 'utf8' });
if (status !== 0) {
  console.error(`The stamps stay as they are. gh said: ${stderr?.trim() || 'not found'}`);
  process.exit(1);
}
const { data } = JSON.parse(stdout);
const stamps = {};
repos.forEach(({ slug }, i) => {
  const commit = data[`r${i}`]?.defaultBranchRef?.target;
  if (!commit) throw new Error(`${slug}: its repo has no commit`);
  stamps[slug] = { commit: commit.oid.slice(0, 7), date: commit.committedDate.slice(0, 10) };
});
await writeFile(file('stamps.json'), `${JSON.stringify(stamps, null, 2)}\n`, 'utf8');
console.log(`Stamped ${Object.keys(stamps).length} projects`);
