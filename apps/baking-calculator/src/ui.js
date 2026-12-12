import { amountStep, amountUnit, round, roundIngredient } from "./calc.js";

// h("button", { class: "primary", onclick }, "Start bake"). Children are appended as text, never parsed as HTML.
export function h(tag, props, ...children) {
	const el = document.createElement(tag);
	for (const [key, value] of Object.entries(props ?? {})) {
		if (value == null || value === false) continue;
		if (key.startsWith("on")) el.addEventListener(key.slice(2), value);
		else if (key === "value" || key === "checked") el[key] = value;
		else el.setAttribute(key, value === true ? "" : value);
	}
	el.append(...children.flat(Infinity).filter((c) => c != null && c !== false));
	return el;
}

// Text field with the decimal keypad. Accepts "12,5" as well as "12.5".
export function numberInput(props) {
	return h("input", { type: "text", inputmode: "decimal", autocomplete: "off", enterkeyhint: "done", ...props });
}

// The screen title in the top bar and the browser tab.
export function setTitle(text) {
	document.title = `${text} · Baking`;
	document.getElementById("title").textContent = text;
}

export function field(label, input, unit) {
	return h(
		"label",
		{ class: "field" },
		h("span", { class: "field-label" }, label),
		h("span", { class: "field-control" }, input, unit && h("span", { class: "unit" }, unit)),
	);
}

export function parseNumber(text) {
	const n = Number.parseFloat(String(text).replace(",", ".").trim());
	return Number.isFinite(n) ? n : null;
}

export const fmtGrams = (grams, step = 1) => `${round(grams, step).toFixed(Math.max(0, -Math.floor(Math.log10(step))))} g`;
// Grams keep their precision ("12.0 g"). Spoons, ml and counts drop a trailing ".0" ("2 eggs", "1.5 tsp").
export function fmtAmount(ingredient) {
	const unit = amountUnit(ingredient);
	if (unit === "g") return fmtGrams(ingredient.grams, amountStep(ingredient));
	return `${roundIngredient(ingredient)}${unit ? ` ${unit}` : ""}`;
}
export const fmtPct = (pct) => `${round(pct, 0.1).toFixed(1)}%`;
// For compact lines: "75%", "43.8%".
export const fmtPctShort = (pct) => `${round(pct, 0.1)}%`;
export const fmtMoney = (amount) => `$${amount.toFixed(2)}`;

export function fmtMinutes(minutes) {
	const hours = Math.floor(minutes / 60);
	const rest = Math.round(minutes % 60);
	return [hours && `${hours} h`, rest && `${rest} min`].filter(Boolean).join(" ") || "0 min";
}

// Times are local ISO strings with no zone. The old log has dates only, stored as midnight, so midnight shows no time.
export function fmtDate(iso) {
	const date = iso.slice(0, 10);
	const time = iso.slice(11, 16);
	const opts = { weekday: "short", day: "numeric", month: "short", year: "numeric" };
	if (time && time !== "00:00") Object.assign(opts, { hour: "numeric", minute: "2-digit" });
	return new Date(`${date}T${time || "00:00"}`).toLocaleString(undefined, opts);
}

export function nowLocalIso() {
	const d = new Date();
	const pad = (n) => String(n).padStart(2, "0");
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const newId = (prefix) => `${prefix}-${Date.now().toString(36)}`;

export function slug(text) {
	return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "item";
}

export function debounce(fn, ms) {
	let timer;
	return (...args) => {
		clearTimeout(timer);
		timer = setTimeout(() => fn(...args), ms);
	};
}

// An <img> for a stored blob. The object URL is released once the image has decoded.
export function blobImage(blob, props) {
	const url = URL.createObjectURL(blob);
	return h("img", { src: url, onload: () => URL.revokeObjectURL(url), ...props });
}

let toastTimer;
export function toast(message) {
	const el = document.getElementById("toast");
	el.textContent = message;
	el.classList.add("show");
	clearTimeout(toastTimer);
	toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

export function stars(rating) {
	return rating ? "★".repeat(rating) + "☆".repeat(5 - rating) : "";
}
