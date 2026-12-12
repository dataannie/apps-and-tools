import { round, shortFlourName } from "../calc.js";
import { getAll, getPhoto } from "../db.js";
import { blobImage, fmtDate, fmtGrams, fmtPctShort, h, stars } from "../ui.js";

const SORTS = {
	date: (a, b) => b.startedAt.localeCompare(a.startedAt),
	rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.startedAt.localeCompare(a.startedAt),
};
const SORT_KEY = "bc.bakeSort";

export default async function bakesView() {
	const [bakes, flours] = await Promise.all([getAll("bakes"), getAll("flours")]);
	if (!bakes.length) return { title: "Bake log", body: h("p", { class: "empty" }, "No bakes yet. Open a recipe and tap Start bake.") };
	const thumbs = new Map(
		await Promise.all(bakes.filter((b) => b.photoIds.length).map(async (b) => [b.id, (await getPhoto(b.photoIds[0]))?.thumb])),
	);
	const list = h("ul", { class: "list" });
	let sort = localStorage.getItem(SORT_KEY) in SORTS ? localStorage.getItem(SORT_KEY) : "date";

	const sortButtons = Object.keys(SORTS).map((key) =>
		h("button", { type: "button", "data-sort": key, onclick: () => setSort(key) }, key === "date" ? "Newest" : "Best rated"),
	);
	function setSort(key) {
		sort = key;
		localStorage.setItem(SORT_KEY, key);
		draw();
	}

	function row(bake) {
		const thumb = thumbs.get(bake.id);
		return h(
			"li",
			{},
			h(
				"a",
				{ class: "row", href: `#/bake/${encodeURIComponent(bake.id)}` },
				thumb && blobImage(thumb, { class: "thumb", alt: "" }),
				h(
					"span",
					{ class: "row-main" },
					h("span", { class: "row-title" }, bake.title ?? bake.recipeName),
					bake.title && h("span", { class: "row-meta" }, `based on ${bake.recipeName}`),
					h("span", { class: "row-meta" }, fmtDate(bake.startedAt)),
					h("span", { class: "row-meta" }, doughLine(bake, flours)),
					bake.rating && h("span", { class: "row-meta stars", "aria-label": `${bake.rating} of 5` }, stars(bake.rating)),
				),
				h("span", { class: "chevron", "aria-hidden": "true" }, "›"),
			),
		);
	}

	function draw() {
		for (const b of sortButtons) b.setAttribute("aria-pressed", String(b.dataset.sort === sort));
		const sorted = [...bakes].sort(SORTS[sort]);
		list.replaceChildren(...sorted.map(row));
	}

	draw();
	return { title: "Bake log", body: h("div", {}, h("div", { class: "segmented", role: "group", "aria-label": "Sort" }, sortButtons), list) };
}

// "White 175 · Wholemeal 175 · Rye 50 · 12% protein · 75%": the typed weights, leaving out 0 g flours. A bake with
// no blend shows its flour weight instead: "450 g · 75%".
function doughLine(bake, flours) {
	const flourWord = (flourId) => {
		const flour = flours.find((f) => f.id === flourId);
		return flour ? shortFlourName(flour).replace(/ flour$/i, "") : flourId;
	};
	const mix = bake.blend
		? [...bake.blend.parts.filter((p) => p.grams > 0).map((p) => `${flourWord(p.flourId)} ${round(p.grams, 0.1)}`), `${fmtPctShort(bake.blend.targetProteinPct)} protein`]
		: [fmtGrams(bake.flourGrams)];
	return [...mix, bake.hydrationPct != null && fmtPctShort(bake.hydrationPct)].filter(Boolean).join(" · ");
}
