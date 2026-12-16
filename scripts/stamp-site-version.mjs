// Sites assigns a number when the archive is saved, after the game is built.
import {writeFileSync} from 'node:fs';

const latest = Number(process.argv[2]);
if (!Number.isSafeInteger(latest) || latest < 0) {
  throw new Error('Pass the latest_version_number from Sites as the argument.');
}
writeFileSync(new URL('../app/site-version.json', import.meta.url), JSON.stringify({version: latest + 1}) + '\n');
