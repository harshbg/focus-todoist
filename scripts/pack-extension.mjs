/*
 * Packs extension/ into dist/deep-work-blocker.zip, served next to the app so
 * Settings can offer it for download (docs/focus/BLOCKER.md). A plain zip
 * written by hand (stored, no compression): the files are small, and this
 * keeps the build free of a zip dependency.
 */
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SOURCE = 'extension';
const SHIPPED = /\.(js|json|html|css|png)$/;
/* `--store`: the zip for the Chrome Web Store, which wants manifest.json at
   the zip's root rather than in a folder (docs/focus/BLOCKER.md). */
const STORE = process.argv.includes('--store');
const OUT = process.argv.slice(2).find((arg) => !arg.startsWith('--'))
  ?? (STORE ? 'dist/deep-work-blocker-store.zip' : 'dist/deep-work-blocker.zip');

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

// Inside a folder, so unzipping gives one folder to choose under "Load unpacked".
const FOLDER = STORE ? '' : 'deep-work-blocker/';
const files = readdirSync(SOURCE).filter((name) => SHIPPED.test(name) && !name.endsWith('.d.ts') && statSync(join(SOURCE, name)).isFile()).sort();
const locals = [];
const centrals = [];
let offset = 0;
for (const name of files) {
  const data = readFileSync(join(SOURCE, name));
  const path = Buffer.from(`${FOLDER}${name}`);
  const crc = crc32(data);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0, 6); local.writeUInt16LE(0, 8);
  local.writeUInt16LE(0, 10); local.writeUInt16LE(0x21, 12); local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(path.length, 26); local.writeUInt16LE(0, 28);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(0, 8);
  central.writeUInt16LE(0, 10); central.writeUInt16LE(0, 12); central.writeUInt16LE(0x21, 14); central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(data.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(path.length, 28);
  central.writeUInt32LE(offset, 42);
  locals.push(local, path, data);
  centrals.push(central, path);
  offset += local.length + path.length + data.length;
}
const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(centralSize, 12); end.writeUInt32LE(offset, 16);
mkdirSync(OUT.replace(/\/[^/]+$/, ''), { recursive: true });
writeFileSync(OUT, Buffer.concat([...locals, ...centrals, end]));
console.log(`Packed ${files.length} files into ${OUT}`);
