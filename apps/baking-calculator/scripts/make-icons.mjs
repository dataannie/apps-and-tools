// Draws the app icons (a scored loaf) as PNGs with no dependencies. Run: node scripts/make-icons.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const OUT = new URL("../icons/", import.meta.url);
const BG = [164, 86, 28];
const LOAF = [250, 236, 210];
const SCORE = [196, 128, 70];
const SAMPLES = 4;

const ICONS = [
	{ file: "icon-192.png", size: 192, rounded: true },
	{ file: "icon-512.png", size: 512, rounded: true },
	{ file: "icon-maskable-512.png", size: 512, rounded: false },
	{ file: "apple-touch-icon.png", size: 180, rounded: false },
];

// Shapes work in unit coordinates, 0 to 1 across the icon.
function inRoundedSquare(x, y, r) {
	const dx = Math.max(r - x, 0, x - (1 - r));
	const dy = Math.max(r - y, 0, y - (1 - r));
	return dx * dx + dy * dy <= r * r;
}

const inLoaf = (x, y) => y <= 0.7 && ((x - 0.5) / 0.33) ** 2 + ((y - 0.56) / 0.25) ** 2 <= 1;

function nearSegment(x, y, [ax, ay, bx, by], width) {
	const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
	return Math.hypot(x - (ax + t * (bx - ax)), y - (ay + t * (by - ay))) <= width / 2;
}

const SCORES = [
	[0.33, 0.62, 0.43, 0.43],
	[0.45, 0.65, 0.55, 0.4],
	[0.57, 0.62, 0.67, 0.43],
];

function colorAt(x, y, rounded) {
	if (rounded && !inRoundedSquare(x, y, 0.22)) return null;
	if (!inLoaf(x, y)) return BG;
	return SCORES.some((s) => nearSegment(x, y, s, 0.04)) ? SCORE : LOAF;
}

function draw(size, rounded) {
	const pixels = Buffer.alloc(size * size * 4);
	for (let py = 0; py < size; py++) {
		for (let px = 0; px < size; px++) {
			let r = 0, g = 0, b = 0, hits = 0;
			for (let sy = 0; sy < SAMPLES; sy++) {
				for (let sx = 0; sx < SAMPLES; sx++) {
					const c = colorAt((px + (sx + 0.5) / SAMPLES) / size, (py + (sy + 0.5) / SAMPLES) / size, rounded);
					if (!c) continue;
					r += c[0];
					g += c[1];
					b += c[2];
					hits++;
				}
			}
			const i = (py * size + px) * 4;
			if (hits) pixels.set([r / hits, g / hits, b / hits, (255 * hits) / SAMPLES ** 2].map(Math.round), i);
		}
	}
	return pixels;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
	let c = n;
	for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
	return c >>> 0;
});
function crc32(buf) {
	let c = 0xffffffff;
	for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
	return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
	const out = Buffer.alloc(12 + data.length);
	out.writeUInt32BE(data.length, 0);
	out.write(type, 4, "ascii");
	data.copy(out, 8);
	out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
	return out;
}

function png(size, pixels) {
	const header = Buffer.alloc(13);
	header.writeUInt32BE(size, 0);
	header.writeUInt32BE(size, 4);
	header.set([8, 6, 0, 0, 0], 8);
	const rows = Buffer.alloc(size * (size * 4 + 1));
	for (let y = 0; y < size; y++) pixels.copy(rows, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
	return Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		chunk("IHDR", header),
		chunk("IDAT", deflateSync(rows)),
		chunk("IEND", Buffer.alloc(0)),
	]);
}

mkdirSync(OUT, { recursive: true });
for (const { file, size, rounded } of ICONS) {
	writeFileSync(new URL(file, OUT), png(size, draw(size, rounded)));
	console.log(`icons/${file} ${size}x${size}`);
}
