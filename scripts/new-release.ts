import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const [title, date] = process.argv.slice(2);

if (!title || !date || Number.isNaN(Date.parse(date))) {
	console.error('Usage: bun run new-release <title> <YYYY-MM-DD>');
	process.exit(1);
}

const yamlPath = fileURLToPath(new URL('../src/lib/data/content.yaml', import.meta.url));
const yaml = readFileSync(yamlPath, 'utf8');

const permalink = title
	.toLowerCase()
	.replace(/[^a-z0-9]+/g, '-')
	.replace(/^-|-$/g, '');

if (yaml.includes(`permalink: ${permalink}`)) {
	console.error(`Permalink "${permalink}" already exists`);
	process.exit(1);
}

const id = Math.max(0, ...[...yaml.matchAll(/^\s+- id: (\d+)$/gm)].map((match) => Number(match[1]))) + 1;

const entry = `  - id: ${id}
    title: ${JSON.stringify(title)}
    permalink: ${permalink}
    genre: ''
    releaseDate: ${date}
    label: null
    tempo: null
    key: null
    artUrl: ''
    type: ''
    artists:
      - Elluzion
    audioUrl: /tracks/${permalink}.mp3
    hiddenBeforeRelease: true
    streamLinks: []
    downloads: []
`;

writeFileSync(yamlPath, yaml.replace('releases:\n', `releases:\n${entry}`));

console.log(`Added "${title}" (${date}) as ${permalink}.`);
console.log('Next: fill genre/artUrl/streamLinks and drop the preview at static/tracks/' + `${permalink}.mp3`);
