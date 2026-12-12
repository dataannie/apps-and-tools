import { round } from "../calc.js";
import { getAll, put, remove } from "../db.js";
import { field, h, numberInput, parseNumber, slug, toast } from "../ui.js";

export default async function floursView() {
	const [flours, recipes] = await Promise.all([getAll("flours"), getAll("recipes")]);
	flours.sort((a, b) => a.name.localeCompare(b.name));
	const list = h("div");

	function card(flour) {
		const save = (change) => {
			Object.assign(flour, change);
			put("flours", flour);
		};
		const name = h("input", { type: "text", value: flour.name, "aria-label": "Name", onchange: () => name.value.trim() && save({ name: name.value.trim() }) });
		const protein = numberInput({
			value: String(flour.proteinPct),
			onchange: () => parseNumber(protein.value) != null && save({ proteinPct: parseNumber(protein.value) }),
		});
		const price = numberInput({
			value: flour.pricePer100g.toFixed(2),
			onchange: () => parseNumber(price.value) != null && save({ pricePer100g: round(parseNumber(price.value), 0.001) }),
		});
		async function del() {
			const users = recipes.filter((r) => r.blend?.parts.some((p) => p.flourId === flour.id));
			if (users.length) {
				toast(`${flour.name} is in the blend for ${users.map((r) => r.name).join(", ")}. Remove it there first.`);
				return;
			}
			if (!confirm(`Delete ${flour.name}?`)) return;
			await remove("flours", flour.id);
			flours.splice(flours.indexOf(flour), 1);
			draw();
		}
		return h(
			"section",
			{ class: "card" },
			field("Name", name),
			h("div", { class: "two" }, field("Protein", protein, "%"), field("$ per 100 g", price)),
			h("button", { type: "button", class: "small quiet", onclick: del }, "Delete flour"),
		);
	}

	function draw() {
		list.replaceChildren(...(flours.length ? flours.map(card) : [h("p", { class: "empty" }, "No flours yet. Add one below, or restore your data in Settings.")]));
	}

	const newName = h("input", { type: "text", placeholder: "Name, e.g. Rye flour", "aria-label": "New flour name" });
	const newProtein = numberInput({ placeholder: "12", "aria-label": "New flour protein" });
	const newPrice = numberInput({ placeholder: "0.30", "aria-label": "New flour price per 100 g" });
	async function add(event) {
		event.preventDefault();
		const name = newName.value.trim();
		const proteinPct = parseNumber(newProtein.value);
		if (!name || proteinPct == null) {
			toast("A new flour needs a name and a protein %.");
			return;
		}
		const ids = new Set(flours.map((f) => f.id));
		let id = slug(name);
		for (let n = 2; ids.has(id); n++) id = `${slug(name)}-${n}`;
		const flour = { id, name, proteinPct, pricePer100g: parseNumber(newPrice.value) ?? 0 };
		await put("flours", flour);
		flours.push(flour);
		flours.sort((a, b) => a.name.localeCompare(b.name));
		event.target.reset();
		draw();
	}

	draw();
	return {
		title: "Flours",
		body: h(
			"div",
			{},
			list,
			h(
				"form",
				{ class: "card", onsubmit: add },
				h("h2", {}, "Add a flour"),
				field("Name", newName),
				h("div", { class: "two" }, field("Protein", newProtein, "%"), field("$ per 100 g", newPrice)),
				h("button", { type: "submit", class: "primary wide" }, "Add flour"),
			),
		),
	};
}
