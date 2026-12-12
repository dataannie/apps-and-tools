import {
	blendPlan,
	findVwg,
	noteText,
	hydration,
	recipeFlourGrams,
	round,
	scaleIngredients,
	vitaminCRange,
	withTargetHydration,
} from "../calc.js";
import { get, getAll, put } from "../db.js";
import { debounce, field, fmtAmount, fmtGrams, fmtMinutes, fmtMoney, fmtPct, h, newId, nowLocalIso, numberInput, parseNumber, toast } from "../ui.js";

export default async function recipeView(id) {
	const [recipe, flours] = await Promise.all([get("recipes", id), getAll("flours")]);
	if (!recipe) throw new Error("That recipe is not here any more.");
	const s = recipe.starterWaterFraction;
	const baseFlour = recipeFlourGrams(recipe.ingredients);
	const hasWater = recipe.ingredients.some((i) => i.role === "water");
	const blendFlours = flours.filter((f) => f !== findVwg(flours));
	const scaleKey = `bc.scale.${recipe.id}`;
	const saved = JSON.parse(localStorage.getItem(scaleKey) ?? "{}");
	const state = { flour: saved.flour ?? baseFlour, target: saved.target ?? null, blend: recipe.blend ?? null };
	const saveBlend = debounce(() => put("recipes", { ...recipe, blend: state.blend ?? undefined }), 300);

	function dough() {
		const scaled = scaleIngredients(recipe.ingredients, state.flour);
		const ingredients = state.target ? withTargetHydration(scaled, s, state.target) : scaled;
		const flourGrams = recipeFlourGrams(ingredients);
		const plan = state.blend ? blendPlan(state.blend, flours, flourGrams) : null;
		return { ingredients, flourGrams, hydration: hydration(ingredients, s), plan };
	}

	// Scale
	const flourInput = numberInput({
		id: "flour",
		class: "big-number",
		value: String(round(state.flour, 0.1)),
		oninput: () => {
			state.flour = parseNumber(flourInput.value) ?? baseFlour;
			update();
		},
	});
	const factorText = h("span", { class: "hint" });
	const resetButton = h("button", { type: "button", class: "small", onclick: () => setFlour(baseFlour) }, `Use ${fmtGrams(baseFlour)}`);
	function setFlour(grams) {
		state.flour = grams;
		flourInput.value = String(round(grams, 0.1));
		update();
	}
	const scaleCard =
		baseFlour > 0
			? h(
					"section",
					{ class: "card" },
					h("label", { for: "flour", class: "card-title" }, "Flour weight"),
					h("div", { class: "big-field" }, flourInput, h("span", { class: "unit" }, "g")),
					h("div", { class: "scale-row" }, factorText, resetButton),
				)
			: h("p", { class: "hint card" }, "This recipe has no flour line, so it does not scale.");

	// Ingredients
	const lines = h("ul", { class: "lines" });
	const vitaminC = h("p", { class: "hint" });
	const ingredientsCard = h("section", { class: "card" }, h("h2", {}, "Ingredients"), lines, baseFlour > 0 && vitaminC);

	// Hydration
	const hydValue = h("output", { class: "stat" });
	const hydTotals = h("p", { class: "hint" });
	const targetHint = h("p", { class: "hint" });
	const targetInput = numberInput({
		placeholder: "Recipe",
		value: state.target ?? "",
		oninput: () => {
			state.target = parseNumber(targetInput.value);
			update();
		},
	});
	const hydrationCard = h(
		"section",
		{ class: "card" },
		h("h2", {}, "Hydration"),
		h("div", { class: "stat-row" }, h("span", {}, "True hydration"), hydValue),
		hydTotals,
		hasWater && field("Target hydration", targetInput, "%"),
		hasWater && targetHint,
	);

	// Protein blend
	const blendCard = h("section", { class: "card" });
	let partOutputs = [];
	const blendSummary = h("dl", { class: "summary" });
	const blendWarning = h("p", { class: "warn" });

	function setBlend(blend, redraw) {
		state.blend = blend;
		saveBlend();
		if (redraw) renderBlend();
		update();
	}
	const setPart = (i, change, redraw) =>
		setBlend({ ...state.blend, parts: state.blend.parts.map((p, j) => (j === i ? { ...p, ...change } : p)) }, redraw);

	function partRow(part, i) {
		const select = h(
			"select",
			{ "aria-label": `Flour ${i + 1}`, onchange: () => setPart(i, { flourId: select.value }) },
			blendFlours.map((f) => h("option", { value: f.id, selected: f.id === part.flourId }, `${f.name} (${fmtPct(f.proteinPct)})`)),
		);
		const share = numberInput({
			"aria-label": `Share of flour ${i + 1}`,
			value: String(round(part.share * 100, 0.1)),
			oninput: () => setPart(i, { share: (parseNumber(share.value) ?? 0) / 100 }),
		});
		const remove = () => {
			const parts = state.blend.parts.filter((_, j) => j !== i);
			setBlend(parts.length ? { ...state.blend, parts } : null, true);
		};
		return h(
			"div",
			{ class: "part" },
			select,
			h(
				"div",
				{ class: "part-bottom" },
				h("span", { class: "field-control share" }, share, h("span", { class: "unit" }, "%")),
				partOutputs[i],
				h("button", { type: "button", class: "icon quiet", "aria-label": "Remove flour", onclick: remove }, "×"),
			),
		);
	}

	function renderBlend() {
		const title = h("h2", {}, "Protein blend");
		if (!blendFlours.length) {
			blendCard.replaceChildren(title, h("p", { class: "hint" }, "Add flours on the Flours tab to plan a blend."));
			return;
		}
		if (!state.blend) {
			const first = blendFlours[0];
			const add = () => setBlend({ targetProteinPct: first.proteinPct, parts: [{ flourId: first.id, share: 1 }] }, true);
			blendCard.replaceChildren(
				title,
				h("p", { class: "hint" }, "Mix flours and top up with vital wheat gluten to hit a target protein."),
				h("button", { type: "button", onclick: add }, "Add a protein blend"),
			);
			return;
		}
		partOutputs = state.blend.parts.map(() => h("output", { class: "amount" }));
		const target = numberInput({
			value: String(state.blend.targetProteinPct),
			oninput: () => setBlend({ ...state.blend, targetProteinPct: parseNumber(target.value) ?? 0 }),
		});
		const addPart = () => setBlend({ ...state.blend, parts: [...state.blend.parts, { flourId: blendFlours[0].id, share: 0 }] }, true);
		blendCard.replaceChildren(
			title,
			field("Target protein", target, "%"),
			...state.blend.parts.map(partRow),
			blendWarning,
			h("button", { type: "button", onclick: addPart }, "Add a flour"),
			blendSummary,
			h("button", { type: "button", class: "small quiet", onclick: () => setBlend(null, true) }, "Remove blend"),
		);
	}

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
		factorText.textContent = `×${round(state.flour / baseFlour, 0.01).toFixed(2)} of the ${fmtGrams(baseFlour)} recipe`;
		resetButton.hidden = round(state.flour, 0.1) === round(baseFlour, 0.1);
		lines.replaceChildren(
			...d.ingredients.map((ing) =>
				h(
					"li",
					{ class: state.target && ing.role === "water" ? "changed" : null },
					h("span", { class: "line-name" }, ing.name, noteText(ing) && h("small", {}, noteText(ing))),
					h("span", { class: "amount" }, fmtAmount(ing)),
				),
			),
		);
		const vc = vitaminCRange(d.flourGrams);
		vitaminC.textContent = `Vitamin C, if you use it: ${round(vc.minGrams * 1000)} to ${round(vc.maxGrams * 1000)} mg.`;
		hydValue.textContent = fmtPct(d.hydration.pct);
		hydTotals.textContent = `${fmtGrams(d.hydration.totalFlour)} flour and ${fmtGrams(d.hydration.totalWater)} water in all, counting the starter.`;
		targetHint.textContent = state.target
			? `Water is set for ${fmtPct(state.target)}.`
			: "Leave blank to keep the recipe's water.";
		if (d.plan) {
			d.plan.parts.forEach((p, i) => (partOutputs[i].textContent = fmtGrams(p.grams)));
			blendSummary.replaceChildren(
				...[
					["Blend protein", fmtPct(d.plan.blendPct)],
					["Vital wheat gluten", fmtGrams(d.plan.vwgGrams, 0.1)],
					["Flour cost", fmtMoney(d.plan.cost)],
					["Cost per 100 g", fmtMoney(d.plan.pricePer100g)],
				].flatMap(([k, v]) => [h("dt", {}, k), h("dd", {}, v)]),
			);
			const sharesPct = round(d.plan.sharesTotal * 100, 0.1);
			blendWarning.textContent = sharesPct === 100 ? "" : `The shares add up to ${sharesPct}%. The flours are split as if they added up to 100%.`;
		}
		localStorage.setItem(scaleKey, JSON.stringify({ flour: state.flour, target: state.target }));
	}

	// Actions
	async function startBake() {
		const d = dough();
		const bake = {
			id: newId(recipe.id),
			recipeId: recipe.id,
			recipeName: recipe.name,
			startedAt: nowLocalIso(),
			flourGrams: round(state.flour, 0.1),
			hydrationPct: round(d.hydration.pct, 0.01),
			photoIds: [],
		};
		if (d.plan) bake.blend = { ...structuredClone(state.blend), vwgGrams: round(d.plan.vwgGrams, 0.01) };
		await put("bakes", bake);
		location.hash = `#/bake/${encodeURIComponent(bake.id)}`;
	}

	function shareText(d) {
		const out = [`${recipe.name}, ${fmtGrams(d.flourGrams)} flour`, ""];
		out.push(...d.ingredients.map((i) => `${i.name}: ${fmtAmount(i)}`));
		out.push("", `Hydration ${fmtPct(d.hydration.pct)}`);
		if (d.plan) {
			const parts = d.plan.parts.map((p) => `${p.name} ${fmtGrams(p.grams)}`).join(", ");
			out.push(`Flour: ${parts}, vital wheat gluten ${fmtGrams(d.plan.vwgGrams, 0.1)} (${fmtPct(state.blend.targetProteinPct)} protein)`);
		}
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

	renderBlend();
	update();

	return {
		title: recipe.name,
		body: h(
			"div",
			{},
			scaleCard,
			ingredientsCard,
			hydrationCard,
			blendCard,
			stepsCard,
			h(
				"div",
				{ class: "actions" },
				h("button", { type: "button", class: "primary wide", onclick: startBake }, "Start bake"),
				h("div", { class: "pair" }, h("button", { type: "button", onclick: shareAsText }, "Share text"), h("button", { type: "button", onclick: shareAsCard }, "Share card")),
			),
			recipe.sourceUrl && h("p", { class: "hint source" }, h("a", { href: recipe.sourceUrl, target: "_blank", rel: "noopener" }, "Original recipe")),
		),
	};
}

// A recipe card PNG for sharing as an image.
function drawCard(name, d) {
	const width = 1080;
	const pad = 80;
	const rowH = 76;
	const rows = d.ingredients.map((i) => [i.name, fmtAmount(i)]);
	if (d.plan) {
		rows.push(["", ""], ...d.plan.parts.map((p) => [p.name, fmtGrams(p.grams)]), ["Vital wheat gluten", fmtGrams(d.plan.vwgGrams, 0.1)]);
	}
	const height = pad * 2 + 200 + rows.length * rowH + 60;
	const canvas = h("canvas", { width, height });
	const ctx = canvas.getContext("2d");
	const font = (size, weight = 400) => `${weight} ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
	ctx.fillStyle = "#faf6ef";
	ctx.fillRect(0, 0, width, height);
	ctx.fillStyle = "#a4561c";
	ctx.fillRect(0, 0, width, 16);

	let size = 72;
	ctx.font = font(size, 700);
	while (ctx.measureText(name).width > width - pad * 2 && size > 36) ctx.font = font((size -= 4), 700);
	ctx.fillStyle = "#2a1d13";
	ctx.textBaseline = "alphabetic";
	ctx.fillText(name, pad, pad + 70);
	ctx.font = font(40);
	ctx.fillStyle = "#7a6a5c";
	ctx.fillText(`${fmtGrams(d.flourGrams)} flour · ${fmtPct(d.hydration.pct)} hydration`, pad, pad + 140);

	let y = pad + 200;
	for (const [label, amount] of rows) {
		if (label) {
			ctx.font = font(46, 700);
			const room = width - pad * 2 - ctx.measureText(amount).width - 32;
			ctx.textAlign = "right";
			ctx.fillStyle = "#2a1d13";
			ctx.fillText(amount, width - pad, y + 52);
			let labelSize = 46;
			ctx.font = font(labelSize);
			while (ctx.measureText(label).width > room && labelSize > 28) ctx.font = font((labelSize -= 2));
			ctx.textAlign = "left";
			ctx.fillText(label, pad, y + 52);
			ctx.fillStyle = "#e6dccd";
			ctx.fillRect(pad, y + rowH - 2, width - pad * 2, 2);
		}
		y += rowH;
	}
	ctx.textAlign = "left";
	return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}
