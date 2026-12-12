import { bakeIngredients, bakePlan } from "../calc.js";
import { deleteBake, get, getAll, getPhoto, put, remove, savePhoto } from "../db.js";
import { blobImage, debounce, field, fmtAmount, fmtDate, fmtGrams, fmtPctShort, h, newId, nowLocalIso, setTitle, slug, toast } from "../ui.js";

const NOTES = [
	["starterCondition", "Starter condition"],
	["proofNotes", "Proof"],
	["makingNotes", "Making"],
	["bakingNotes", "Baking"],
	["resultNotes", "Result"],
];

// Fields that describe how a bake turned out. Bake again clears them and keeps the rest.
const OUTCOME_FIELDS = ["bakedAt", "rating", "starterCondition", "resultNotes"];

const toInputValue = (iso) => (iso.length === 10 ? `${iso}T00:00` : iso.slice(0, 16));

export default async function bakeView(id) {
	const [bake, flours, recipes] = await Promise.all([get("bakes", id), getAll("flours"), getAll("recipes")]);
	if (!bake) throw new Error("That bake is not here any more.");
	recipes.sort((a, b) => a.name.localeCompare(b.name));

	const status = h("span", { class: "status", role: "status" });
	async function save() {
		await put("bakes", bake);
		status.textContent = "Saved";
	}
	const saveSoon = debounce(save, 400);
	function setField(key, value) {
		if (value == null || value === "") delete bake[key];
		else bake[key] = value;
		status.textContent = "Saving…";
		saveSoon();
	}

	// Title and the recipe it is based on
	const subtitle = h("p", { class: "subtitle" });
	const recipeLink = h("span", { class: "hint" });
	function drawName() {
		const recipe = recipes.find((r) => r.id === bake.recipeId);
		recipeLink.replaceChildren(recipe ? h("a", { href: `#/recipe/${encodeURIComponent(recipe.id)}` }, `Open ${recipe.name}`) : "No saved recipe");
		subtitle.replaceChildren(...(bake.title ? [`based on ${bake.recipeName}`, h("br")] : []), fmtDate(bake.startedAt));
		titleInput.placeholder = bake.recipeName;
		setTitle(bake.title ?? bake.recipeName);
	}
	const titleInput = h("input", {
		type: "text",
		value: bake.title ?? "",
		autocomplete: "off",
		oninput: () => {
			setField("title", titleInput.value.trim());
			drawName();
		},
	});
	// A bake from the old log can name a recipe that has no tab. It keeps that name as its own option.
	const loggedName = bake.recipeId ? null : bake.recipeName;
	const basedOn = h(
		"select",
		{
			onchange: () => {
				const recipe = recipes.find((r) => r.id === basedOn.value);
				bake.recipeId = recipe?.id ?? null;
				setField("recipeName", recipe?.name ?? loggedName);
				drawName();
				drawDough();
			},
		},
		loggedName && h("option", { value: "" }, `${loggedName} (no recipe)`),
		recipes.map((r) => h("option", { value: r.id, selected: r.id === bake.recipeId }, r.name)),
	);

	// When
	const started = h("input", {
		type: "datetime-local",
		value: toInputValue(bake.startedAt),
		onchange: () => started.value && setField("startedAt", started.value),
	});
	const baked = h("input", {
		type: "datetime-local",
		value: bake.bakedAt ? toInputValue(bake.bakedAt) : "",
		onchange: () => setField("bakedAt", baked.value),
	});
	const bakedNow = () => {
		baked.value = nowLocalIso();
		setField("bakedAt", baked.value);
	};
	const whenCard = h(
		"section",
		{ class: "card" },
		h("div", { class: "card-head" }, recipeLink, status),
		field("Title", titleInput),
		field("Based on", basedOn),
		field("Started", started),
		h("div", { class: "with-button" }, field("Baked", baked), h("button", { type: "button", onclick: bakedNow }, "Now")),
	);

	// Dough, read-only: what went in the bowl. A blend bake lists each flour as weighed, with its share of the blend,
	// then the VWG and a muted protein and hydration line. The rest of the recipe follows, scaled as the Recipe screen
	// scaled it.
	const doughLines = h("ul", { class: "lines" });
	function drawDough() {
		const line = (name, grams, share) =>
			h("li", {}, h("span", { class: "line-name" }, name, share != null && [" ", h("span", { class: "hint" }, fmtPctShort(share))]), h("span", { class: "amount" }, fmtGrams(grams, 0.01)));
		const plan = bake.blend && bakePlan(bake.blend, flours);
		const summary = [
			plan ? `Protein ${fmtPctShort(bake.blend.targetProteinPct)}` : `Flour ${fmtGrams(bake.flourGrams)}`,
			bake.hydrationPct != null && `Hydration ${fmtPctShort(bake.hydrationPct)}`,
		]
			.filter(Boolean)
			.join(" · ");
		const recipe = recipes.find((r) => r.id === bake.recipeId);
		const rest = recipe ? bakeIngredients(recipe, bake, flours).filter((i) => !i.mix) : [];
		doughLines.replaceChildren(
			...(plan ? plan.parts.map((p) => line(p.name, p.grams, p.sharePct)) : []),
			plan && plan.vwgGrams > 0 && line("Vital wheat gluten", plan.vwgGrams),
			h("li", { class: "split hint" }, summary),
			...rest.map((i) => h("li", {}, h("span", { class: "line-name" }, i.name), h("span", { class: "amount" }, fmtAmount(i)))),
		);
	}
	const doughCard = h("section", { class: "card" }, h("h2", {}, "Dough"), doughLines);
	drawDough();

	// Rating
	const starButtons = [1, 2, 3, 4, 5].map((n) =>
		h("button", { type: "button", class: "star", "aria-label": `${n} of 5`, onclick: () => setRating(n) }, "★"),
	);
	function drawRating() {
		starButtons.forEach((b, i) => {
			b.setAttribute("aria-pressed", String(bake.rating === i + 1));
			b.classList.toggle("on", i < (bake.rating ?? 0));
		});
	}
	async function setRating(n) {
		if (bake.rating === n) delete bake.rating;
		else bake.rating = n;
		drawRating();
		await save();
	}
	drawRating();

	// Notes
	const notesCard = h(
		"section",
		{ class: "card" },
		h("h2", {}, "Notes"),
		NOTES.map(([key, label]) => {
			const area = h("textarea", {
				rows: key === "starterCondition" ? 1 : 3,
				value: bake[key] ?? "",
				oninput: () => setField(key, area.value.trim() ? area.value : null),
				onchange: save,
			});
			return field(label, area);
		}),
	);

	// Photos
	const photoGrid = h("div", { class: "photos" });
	async function drawPhotos() {
		const records = await Promise.all(bake.photoIds.map(getPhoto));
		photoGrid.replaceChildren(
			...records.map(
				(rec, i) =>
					rec &&
					h(
						"div",
						{ class: "photo" },
						h("button", { type: "button", class: "photo-open", "aria-label": "Open photo", onclick: () => openPhoto(rec.blob) }, blobImage(rec.thumb, { alt: "" })),
						h("button", { type: "button", class: "icon photo-remove", "aria-label": "Remove photo", onclick: () => removePhoto(bake.photoIds[i]) }, "×"),
					),
			),
		);
	}
	const fileInput = h("input", { type: "file", accept: "image/*", multiple: true, id: "photo-input", class: "visually-hidden", onchange: addPhotos });
	async function addPhotos() {
		for (const file of fileInput.files) {
			try {
				const id = await savePhoto(await resizeImage(file));
				bake.photoIds = [...bake.photoIds, id];
			} catch {
				toast(`Could not read ${file.name}.`);
			}
		}
		fileInput.value = "";
		await save();
		await drawPhotos();
	}
	async function removePhoto(photoId) {
		if (!confirm("Remove this photo?")) return;
		bake.photoIds = bake.photoIds.filter((p) => p !== photoId);
		await save();
		await remove("photos", photoId);
		await drawPhotos();
	}
	await drawPhotos();

	// Actions
	async function bakeAgain() {
		const copy = structuredClone(bake);
		for (const key of OUTCOME_FIELDS) delete copy[key];
		Object.assign(copy, { id: newId(bake.recipeId ?? slug(bake.recipeName)), startedAt: nowLocalIso(), photoIds: [] });
		await put("bakes", copy);
		location.hash = `#/bake/${encodeURIComponent(copy.id)}`;
		toast("New bake started from this one.");
	}
	async function deleteThis() {
		if (!confirm("Delete this bake and its photos?")) return;
		await deleteBake(bake);
		location.hash = "#/bakes";
	}

	drawName();
	return {
		title: bake.title ?? bake.recipeName,
		body: h(
			"div",
			{},
			subtitle,
			doughCard,
			whenCard,
			h("section", { class: "card" }, h("h2", {}, "Rating"), h("div", { class: "stars-input", role: "group", "aria-label": "Rating" }, starButtons)),
			notesCard,
			h("section", { class: "card" }, h("h2", {}, "Photos"), photoGrid, fileInput, h("label", { for: "photo-input", class: "button" }, "Add photos")),
			h(
				"div",
				{ class: "actions" },
				h("button", { type: "button", class: "primary wide", onclick: bakeAgain }, "Bake again"),
				h("button", { type: "button", class: "quiet danger", onclick: deleteThis }, "Delete bake"),
			),
		),
	};
}

function openPhoto(blob) {
	const overlay = h("div", { class: "lightbox", role: "dialog", "aria-label": "Photo, tap to close", onclick: () => overlay.remove() }, blobImage(blob, { alt: "" }));
	window.addEventListener("hashchange", () => overlay.remove(), { once: true });
	document.body.append(overlay);
}

// Photos are stored as a 1600 px JPEG plus a small thumbnail for the bake log.
async function resizeImage(file) {
	const bitmap = await createImageBitmap(file);
	try {
		return { blob: await toJpeg(bitmap, 1600, 0.85), thumb: await toJpeg(bitmap, 240, 0.8) };
	} finally {
		bitmap.close();
	}
}

function toJpeg(bitmap, maxSide, quality) {
	const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
	const canvas = h("canvas", { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
	canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
	return new Promise((resolve, reject) =>
		canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not encode the photo."))), "image/jpeg", quality),
	);
}
