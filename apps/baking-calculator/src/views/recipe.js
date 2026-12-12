import {
	blendFlours,
	breadDough,
	hydration,
	noteText,
	recipeFlourGrams,
	round,
	scaleIngredients,
	shortFlourName,
	startingValues,
	usesBlend,
	vitaminCRange,
} from "../calc.js";
import { get, getAll, put } from "../db.js";
import { field, fmtAmount, fmtGrams, fmtMinutes, fmtMoney, fmtPct, h, newId, nowLocalIso, numberInput, parseNumber, toast } from "../ui.js";
import { markOpened } from "./recipes.js";

// What you last typed for each recipe, so the Recipe screen opens with it after you leave or close the app. UI state
// like the recipe sort: it stays on this phone and is not in backups. Bread: { parts, targetProteinPct,
// targetHydrationPct }. Discard: { flourGrams }.
const DRAFTS_KEY = "bc.recipeDrafts";
const drafts = () => JSON.parse(localStorage.getItem(DRAFTS_KEY) ?? "{}");
const saveDraft = (recipeId, values) => localStorage.setItem(DRAFTS_KEY, JSON.stringify({ ...drafts(), [recipeId]: values }));

const KINDS = [
	["bread", "Bread"],
	["discard", "Discard"],
];

export default async function recipeView(id) {
	const [recipe, flours, bakes] = await Promise.all([get("recipes", id), getAll("flours"), getAll("bakes")]);
	if (!recipe) throw new Error("That recipe is not here any more.");
	markOpened(recipe.id);
	const s = recipe.starterWaterFraction;
	const baseFlour = recipeFlourGrams(recipe.ingredients);
	const hasWater = recipe.ingredients.some((i) => i.role === "water");
	const lastBake = bakes.filter((b) => b.recipeId === recipe.id).sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
	const usable = blendFlours(flours);
	const bread = usesBlend(recipe, flours);
	const state = startingValues(recipe, { draft: drafts()[recipe.id], lastBake }, flours);
	// Every edit saves the draft before it redraws.
	function edited() {
		saveDraft(recipe.id, state);
		update();
	}

	function dough() {
		if (!bread) return { ingredients: scaleIngredients(recipe.ingredients, state.flourGrams), flourGrams: state.flourGrams, split: [] };
		const d = breadDough(recipe, state, flours);
		return { ...d, flourGrams: d.plan.totalGrams, hydrationPct: hydration(d.ingredients, s).pct };
	}

	// Blend: one row per flour, then target protein and hydration
	const flourById = new Map(flours.map((f) => [f.id, f]));
	const blendRows = h("div", { class: "blend-rows" });
	const blendStats = h("p", { class: "hint" });
	const addFlour = h("select", {
		class: "add-flour",
		"aria-label": "Add a flour",
		onchange: () => {
			state.parts = [...state.parts, { flourId: addFlour.value, grams: 0 }];
			drawBlendRows();
			edited();
			blendRows.querySelector(".blend-row:last-child input").focus();
		},
	});
	function drawBlendRows() {
		blendRows.replaceChildren(
			...state.parts.map((part, i) => {
				const name = shortFlourName(flourById.get(part.flourId));
				const grams = numberInput({
					class: "grams",
					"aria-label": `${name} grams`,
					value: String(round(part.grams, 0.1)),
					oninput: () => {
						part.grams = parseNumber(grams.value) ?? 0;
						edited();
					},
				});
				const remove = () => {
					state.parts = state.parts.filter((_, j) => j !== i);
					drawBlendRows();
					edited();
				};
				return h(
					"div",
					{ class: "blend-row" },
					h("span", { class: "blend-name" }, name),
					grams,
					h("span", { class: "unit" }, "g"),
					h("button", { type: "button", class: "icon quiet", "aria-label": `Remove ${name}`, hidden: state.parts.length === 1, onclick: remove }, "×"),
				);
			}),
		);
		const unused = usable.filter((f) => !state.parts.some((p) => p.flourId === f.id));
		addFlour.replaceChildren(h("option", { value: "", selected: true, disabled: true }, "+ flour"), ...unused.map((f) => h("option", { value: f.id }, shortFlourName(f))));
		addFlour.hidden = unused.length === 0;
	}
	const target = (key, label, resetTo) => {
		const shown = (value) => String(round(value, 0.1));
		const reset =
			resetTo != null &&
			h(
				"button",
				{
					type: "button",
					class: "input-reset",
					"aria-label": `Reset ${label.toLowerCase()} to the recipe's ${shown(resetTo)}%`,
					onclick: () => {
						state[key] = resetTo;
						input.value = shown(resetTo);
						syncReset();
						edited();
					},
				},
				"↺",
			);
		const syncReset = () => {
			if (reset) reset.hidden = input.value === shown(resetTo);
		};
		const input = numberInput({
			"aria-label": `Target ${label.toLowerCase()}`,
			value: shown(state[key]),
			oninput: () => {
				state[key] = parseNumber(input.value) ?? 0;
				syncReset();
				edited();
			},
		});
		syncReset();
		return field(label, reset ? h("span", { class: "with-reset" }, input, reset) : input, "%");
	};
	const recipeHydration = hydration(recipe.ingredients, recipe.starterWaterFraction).pct;
	const blendCard =
		bread &&
		h(
			"section",
			{ class: "card" },
			h("h2", {}, "Flour"),
			blendRows,
			addFlour,
			h("div", { class: "two targets" }, target("targetProteinPct", "Protein"), hasWater && target("targetHydrationPct", "Hydration", recipeHydration)),
			blendStats,
		);

	// Scale a discard recipe by flour weight
	const flourInput = numberInput({
		id: "flour",
		class: "big-number",
		value: String(round(state.flourGrams ?? 0, 0.1)),
		oninput: () => {
			state.flourGrams = parseNumber(flourInput.value) ?? baseFlour;
			edited();
		},
	});
	const factorText = h("span", { class: "hint" });
	const resetButton = h("button", { type: "button", class: "small", onclick: () => setFlour(baseFlour) }, `Use ${fmtGrams(baseFlour)}`);
	function setFlour(grams) {
		state.flourGrams = grams;
		flourInput.value = String(round(grams, 0.1));
		edited();
	}
	const scaleCard =
		!bread &&
		(baseFlour > 0
			? h(
					"section",
					{ class: "card" },
					h("label", { for: "flour", class: "card-title" }, "Flour weight"),
					h("div", { class: "big-field" }, flourInput, h("span", { class: "unit" }, "g")),
					h("div", { class: "scale-row" }, factorText, resetButton),
					recipe.kind === "bread" && h("p", { class: "hint" }, "Add flours on the Flours tab to plan a blend."),
				)
			: h("p", { class: "hint card" }, "This recipe has no flour line, so it does not scale."));

	// Ingredients
	const lines = h("ul", { class: "lines" });
	const vitaminC = h("p", { class: "hint" });
	const ingredientsCard = h("section", { class: "card" }, h("h2", {}, "Ingredients"), lines, bread && vitaminC);

	// Method
	const totalMinutes = recipe.steps.reduce((t, st) => t + (st.minutes ?? 0), 0);
	const stepsCard =
		recipe.steps.length > 0 &&
		h(
			"section",
			{ class: "card" },
			h("h2", {}, "Method"),
			h(
				"ol",
				{ class: "steps" },
				recipe.steps.map((st) => h("li", {}, h("span", {}, st.text), st.minutes && h("span", { class: "chip" }, fmtMinutes(st.minutes)))),
			),
			totalMinutes > 0 && h("p", { class: "hint" }, `About ${fmtMinutes(totalMinutes)} in all.`),
		);

	function update() {
		const d = dough();
		const lastMix = d.ingredients.findLastIndex((i) => i.mix);
		const split = d.split.length > 0 && h("li", { class: "split hint" }, splitText(d.split));
		lines.replaceChildren(
			...d.ingredients.flatMap((ing, i) => [
				h(
					"li",
					{},
					h("span", { class: "line-name" }, ing.name, noteText(ing) && h("small", {}, noteText(ing))),
					h("span", { class: "amount" }, fmtAmount(ing), ing.mix && h("small", { class: "running", "aria-label": "Bowl total" }, `Σ ${round(ing.runningTotal, 0.01).toFixed(2)}`)),
				),
				i === lastMix && split,
			]).filter(Boolean),
		);
		if (bread) {
			const vc = vitaminCRange(d.flourGrams);
			vitaminC.textContent = `Vitamin C, if you use it: ${round(vc.minGrams * 1000)} to ${round(vc.maxGrams * 1000)} mg.`;
			blendStats.textContent = `${fmtGrams(d.flourGrams)} · mix ${fmtPct(d.plan.blendPct)} · ${fmtMoney(d.plan.cost)} · ${fmtMoney(d.plan.pricePer100g)}/100 g`;
		} else if (baseFlour > 0) {
			factorText.textContent = `×${round(state.flourGrams / baseFlour, 0.01).toFixed(2)} of the ${fmtGrams(baseFlour)} recipe`;
			resetButton.hidden = round(state.flourGrams, 0.1) === round(baseFlour, 0.1);
		}
	}

	// Actions
	async function startBake() {
		const d = dough();
		const bake = {
			id: newId(recipe.id),
			recipeId: recipe.id,
			recipeName: recipe.name,
			startedAt: nowLocalIso(),
			flourGrams: round(d.flourGrams, 0.1),
			photoIds: [],
		};
		if (bread) {
			bake.hydrationPct = round(d.hydrationPct, 0.01);
			// The VWG keeps its full precision, so the bake entry can give back the weighed grams to 0.01 g.
			bake.blend = { targetProteinPct: state.targetProteinPct, parts: structuredClone(state.parts), vwgGrams: d.plan.vwgGrams };
		}
		await put("bakes", bake);
		location.hash = `#/bake/${encodeURIComponent(bake.id)}`;
	}

	function shareText(d) {
		const out = [`${recipe.name}, ${fmtGrams(d.flourGrams)} flour`, ""];
		out.push(...d.ingredients.map((i) => `${i.name}: ${fmtAmount(i)}`));
		if (d.split.length) out.push(splitText(d.split));
		if (bread) out.push("", `Hydration ${fmtPct(d.hydrationPct)}, protein ${fmtPct(state.targetProteinPct)}`);
		if (recipe.steps.length) {
			out.push("", ...recipe.steps.map((st, i) => `${i + 1}. ${st.text}${st.minutes ? ` (${fmtMinutes(st.minutes)})` : ""}`));
		}
		if (recipe.sourceUrl) out.push("", recipe.sourceUrl);
		return out.join("\n");
	}

	async function share(data, fallback) {
		if (navigator.share && (!navigator.canShare || navigator.canShare(data))) {
			try {
				await navigator.share(data);
				return;
			} catch (err) {
				if (err.name === "AbortError") return;
			}
		}
		await fallback();
	}

	const shareAsText = () =>
		share({ title: recipe.name, text: shareText(dough()) }, async () => {
			await navigator.clipboard.writeText(shareText(dough()));
			toast("Recipe copied to the clipboard.");
		});

	async function shareAsCard() {
		const blob = await drawCard(recipe.name, dough());
		const file = new File([blob], `${recipe.id}.png`, { type: "image/png" });
		await share({ title: recipe.name, files: [file] }, () => {
			const a = h("a", { href: URL.createObjectURL(file), download: file.name });
			a.click();
			URL.revokeObjectURL(a.href);
		});
	}

	async function setKind(kind) {
		if (kind === recipe.kind) return;
		await put("recipes", { ...recipe, kind });
		dispatchEvent(new HashChangeEvent("hashchange"));
	}
	const kindToggle = h(
		"div",
		{ class: "segmented kind-toggle", role: "group", "aria-label": "Recipe kind" },
		KINDS.map(([kind, label]) => h("button", { type: "button", "aria-pressed": String(recipe.kind === kind), onclick: () => setKind(kind) }, label)),
	);

	if (bread) drawBlendRows();
	update();

	return {
		title: recipe.name,
		body: h(
			"div",
			{},
			blendCard,
			scaleCard,
			ingredientsCard,
			stepsCard,
			h(
				"div",
				{ class: "actions" },
				h("button", { type: "button", class: "primary wide", onclick: startBake }, "Start bake"),
				h("div", { class: "pair" }, h("button", { type: "button", onclick: shareAsText }, "Share text"), h("button", { type: "button", onclick: shareAsCard }, "Share card")),
			),
			recipe.sourceUrl && h("p", { class: "hint source" }, h("a", { href: recipe.sourceUrl, target: "_blank", rel: "noopener" }, "Original recipe")),
			kindToggle,
		),
	};
}

// How the recipe's own flour lines divide the flour, such as the levain and the main dough.
const splitText = (split) => `Split: ${split.map((i) => `${i.name} ${fmtGrams(i.grams)}`).join(" · ")}`;

// A recipe card PNG for sharing as an image.
function drawCard(name, d) {
	const width = 1080;
	const pad = 80;
	const rowH = 76;
	const rows = d.ingredients.map((i) => [i.name, fmtAmount(i)]);
	const height = pad * 2 + 200 + rows.length * rowH + 60;
	const canvas = h("canvas", { width, height });
	const ctx = canvas.getContext("2d");
	const font = (size, weight = 400) => `${weight} ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
	ctx.fillStyle = "#fbf6f4";
	ctx.fillRect(0, 0, width, height);
	ctx.fillStyle = "#a8325a";
	ctx.fillRect(0, 0, width, 16);

	let size = 72;
	ctx.font = font(size, 700);
	while (ctx.measureText(name).width > width - pad * 2 && size > 36) ctx.font = font((size -= 4), 700);
	ctx.fillStyle = "#2e2226";
	ctx.textBaseline = "alphabetic";
	ctx.fillText(name, pad, pad + 70);
	ctx.font = font(40);
	ctx.fillStyle = "#6d5b61";
	ctx.fillText([`${fmtGrams(d.flourGrams)} flour`, d.plan && `${fmtPct(d.hydrationPct)} hydration`].filter(Boolean).join(" · "), pad, pad + 140);

	let y = pad + 200;
	for (const [label, amount] of rows) {
		if (label) {
			ctx.font = font(46, 700);
			const room = width - pad * 2 - ctx.measureText(amount).width - 32;
			ctx.textAlign = "right";
			ctx.fillStyle = "#2e2226";
			ctx.fillText(amount, width - pad, y + 52);
			let labelSize = 46;
			ctx.font = font(labelSize);
			while (ctx.measureText(label).width > room && labelSize > 28) ctx.font = font((labelSize -= 2));
			ctx.textAlign = "left";
			ctx.fillText(label, pad, y + 52);
			ctx.fillStyle = "#f0e4e3";
			ctx.fillRect(pad, y + rowH - 2, width - pad * 2, 2);
		}
		y += rowH;
	}
	ctx.textAlign = "left";
	return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}
