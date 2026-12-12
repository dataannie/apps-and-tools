import { count, exportData, importData } from "../db.js";
import { fmtDate, h, nowLocalIso, toast } from "../ui.js";

const URL_KEY = "bc.exportUrl";
const LAST_EXPORT_KEY = "bc.lastExport";

const countsText = (c) => `${c.recipes} recipes, ${c.bakes} bakes and ${c.flours} flours`;

// The Apps Script web app answers { ok: true, counts } or { ok: false, error }, after a redirect, always with HTTP 200.
async function exportToSheet(url) {
	let res;
	try {
		res = await fetch(url, {
			method: "POST",
			headers: { "Content-Type": "text/plain;charset=utf-8" },
			body: JSON.stringify(await exportData()),
		});
	} catch {
		throw new Error("Could not reach the script. Export needs a connection.");
	}
	const reply = await res.json().catch(() => null);
	if (reply?.ok) return reply.counts;
	throw new Error(
		reply?.error ?? `The script did not reply with a result (HTTP ${res.status}). Check that it is deployed with access for Anyone.`,
	);
}

export default async function settingsView() {
	const [recipes, bakes, flours, photos] = await Promise.all(["recipes", "bakes", "flours", "photos"].map(count));
	let hasData = recipes + bakes + flours > 0;
	const onPhone = (c) => `${c.recipes} recipes, ${c.bakes} bakes, ${c.flours} flours, ${photos} photos.`;
	const onPhoneText = h("p", {}, onPhone({ recipes, bakes, flours }));

	// Export
	const urlInput = h("input", {
		type: "url",
		value: localStorage.getItem(URL_KEY) ?? "",
		placeholder: "https://script.google.com/macros/s/…/exec",
		"aria-label": "Apps Script URL",
		autocomplete: "off",
		onchange: () => localStorage.setItem(URL_KEY, urlInput.value.trim()),
	});
	const lastExport = localStorage.getItem(LAST_EXPORT_KEY);
	const exportStatus = h("p", { class: "hint", role: "status" }, lastExport ? `Last export ${fmtDate(lastExport)}.` : "Not exported yet.");
	const exportButton = h("button", { type: "button", class: "primary wide", onclick: runExport }, "Export to sheet");
	async function runExport() {
		const url = urlInput.value.trim();
		localStorage.setItem(URL_KEY, url);
		if (!url) {
			exportStatus.textContent = "Paste the Apps Script URL first.";
			return;
		}
		exportButton.disabled = true;
		exportStatus.textContent = "Exporting…";
		try {
			const counts = await exportToSheet(url);
			localStorage.setItem(LAST_EXPORT_KEY, nowLocalIso());
			exportStatus.textContent = `Exported ${countsText(counts)}.`;
			exportStatus.className = "hint";
		} catch (err) {
			exportStatus.textContent = `Export failed. ${err.message}`;
			exportStatus.className = "warn";
		} finally {
			exportButton.disabled = false;
		}
	}

	// Backup and restore
	async function backup() {
		const name = `baking-backup-${nowLocalIso().slice(0, 10)}.json`;
		const file = new File([JSON.stringify(await exportData(), null, "\t")], name, { type: "application/json" });
		if (navigator.canShare?.({ files: [file] })) {
			try {
				await navigator.share({ files: [file], title: name });
			} catch (err) {
				if (err.name !== "AbortError") toast(err.message);
			}
			return;
		}
		const a = h("a", { href: URL.createObjectURL(file), download: name });
		a.click();
		URL.revokeObjectURL(a.href);
	}
	const restoreStatus = h("p", { class: "hint", role: "status" });
	const restoreInput = h("input", { type: "file", accept: "application/json,.json", id: "restore-input", class: "visually-hidden", onchange: restore });
	async function restore() {
		const [file] = restoreInput.files;
		restoreInput.value = "";
		if (!file || (hasData && !confirm("Replace all recipes, bakes and flours with this backup? Photos stay."))) return;
		try {
			const restored = await importData(await file.text());
			hasData = restored.recipes + restored.bakes + restored.flours > 0;
			onPhoneText.textContent = onPhone(restored);
			restoreStatus.textContent = `Restored ${countsText(restored)}.`;
			restoreStatus.className = "hint";
		} catch (err) {
			restoreStatus.textContent = `Restore failed. ${err.message}`;
			restoreStatus.className = "warn";
		}
	}

	// Storage
	const installed = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
	const persisted = (await navigator.storage?.persisted?.()) ?? false;
	const version = (await globalThis.caches?.keys().catch(() => []))?.find((k) => k.startsWith("baking-calculator-")) ?? "not cached yet";

	return {
		title: "Settings",
		body: h(
			"div",
			{},
			h(
				"section",
				{ class: "card" },
				h("h2", {}, "Export to Google Sheet"),
				h("p", { class: "hint" }, "Rewrites the App Recipes and App Log tabs. Your other tabs stay as they are."),
				h("label", { class: "field" }, h("span", { class: "field-label" }, "Apps Script URL"), urlInput),
				exportButton,
				exportStatus,
			),
			h(
				"section",
				{ class: "card" },
				h("h2", {}, "Backup and restore"),
				h("p", { class: "hint" }, "A JSON file of your recipes, bakes and flours. Photos are not included."),
				h("div", { class: "pair" }, h("button", { type: "button", onclick: backup }, "Save backup"), h("label", { for: "restore-input", class: "button" }, "Restore")),
				restoreInput,
				restoreStatus,
			),
			h(
				"section",
				{ class: "card" },
				h("h2", {}, "On this phone"),
				onPhoneText,
				h("p", { class: persisted ? "hint" : "warn" }, persisted ? "Storage is persistent." : "Storage is not marked persistent yet."),
				!installed &&
					h(
						"p",
						{ class: "warn" },
						"Install the app before you rely on it. On iPhone, tap Share in Safari, then Add to Home Screen. iOS can clear data for sites that are not installed.",
					),
				h("p", { class: "hint" }, `App version: ${version}.`),
			),
		),
	};
}
