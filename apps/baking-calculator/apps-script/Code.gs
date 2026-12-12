// Baking calculator sheet export. Paste this file into Extensions > Apps Script
// in the Baking Calculator sheet and deploy it as a web app (see README.md).
//
// The app POSTs { version: 2, flours, recipes, bakes } as text/plain. This
// script rewrites the App Recipes, App Log and App Flours tabs and never
// touches any other tab.

var TAB_RECIPES = "App Recipes";
var TAB_LOG = "App Log";
var TAB_FLOURS = "App Flours";

var DATE_FORMAT = "yyyy-mm-dd hh:mm";
var PERCENT_FORMAT = "0.0#%";
var MONEY_FORMAT = "0.00";

var ROLES = ["flour", "water", "starter", "salt", "other"];
var KINDS = ["bread", "discard"];
var LOCAL_ISO = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?$/;

function doPost(e) {
	var body = e && e.postData ? e.postData.contents : "";
	var parsed = parsePayload(body);
	if (!parsed.ok) return jsonOutput(parsed);

	var lock = LockService.getScriptLock();
	if (!lock.tryLock(30000)) {
		return jsonOutput({ ok: false, error: "Another export is still running. Try again in a minute." });
	}
	try {
		var spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
		buildTabs(parsed.data).forEach(function (tab) {
			writeTab(spreadsheet, tab);
		});
		SpreadsheetApp.flush();
		return jsonOutput({
			ok: true,
			counts: {
				flours: parsed.data.flours.length,
				recipes: parsed.data.recipes.length,
				bakes: parsed.data.bakes.length,
			},
		});
	} catch (err) {
		return jsonOutput({ ok: false, error: String(err && err.message ? err.message : err) });
	} finally {
		lock.releaseLock();
	}
}

function jsonOutput(obj) {
	return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function writeTab(spreadsheet, tab) {
	var sheet = spreadsheet.getSheetByName(tab.name) || spreadsheet.insertSheet(tab.name);
	sheet.clear();
	var values = [tab.header].concat(tab.rows);
	var width = tab.header.length;
	sheet.getRange(1, 1, values.length, width).setValues(values);
	sheet.getRange(1, 1, 1, width).setFontWeight("bold");
	sheet.setFrozenRows(1);
	if (tab.rows.length === 0) return;
	tab.formats.forEach(function (format, col) {
		if (format) sheet.getRange(2, col + 1, tab.rows.length, 1).setNumberFormat(format);
	});
}

// ---- Pure helpers below: no Apps Script services. Tested by test/rows.test.mjs.

// Returns { ok: true, data } or { ok: false, error }.
function parsePayload(text) {
	var data;
	try {
		data = JSON.parse(text);
	} catch (err) {
		return { ok: false, error: "Body is not valid JSON." };
	}
	var error = payloadError(data);
	return error ? { ok: false, error: error } : { ok: true, data: data };
}

function payloadError(data) {
	if (!isObject(data)) return "Body must be a JSON object.";
	if (data.version === 1) {
		return "This is a version 1 export from an older copy of the app. Open the app again so it updates, then export again.";
	}
	if (data.version !== 2) return "Unsupported version " + JSON.stringify(data.version) + ". Expected 2.";
	var lists = ["flours", "recipes", "bakes"];
	for (var i = 0; i < lists.length; i++) {
		if (!Array.isArray(data[lists[i]])) return "Missing " + lists[i] + " array.";
	}
	return firstError(data.flours, "flours", flourError) ||
		firstError(data.recipes, "recipes", recipeError) ||
		firstError(data.bakes, "bakes", bakeError);
}

function firstError(items, label, check) {
	for (var i = 0; i < items.length; i++) {
		var path = label + "[" + i + "]";
		if (!isObject(items[i])) return path + " must be an object.";
		var error = check(items[i], path);
		if (error) return error;
	}
	return null;
}

function flourError(f, path) {
	return need(f, path, "id", isText) || need(f, path, "name", isText) ||
		need(f, path, "proteinPct", isNumber) || need(f, path, "pricePer100g", isNumber);
}

function recipeError(r, path) {
	var error = need(r, path, "id", isText) || need(r, path, "name", isText) ||
		optional(r, path, "sourceUrl", isText) || need(r, path, "kind", isKind) ||
		need(r, path, "ingredients", Array.isArray);
	if (error) return error;
	return firstError(r.ingredients, path + ".ingredients", function (ing, p) {
		if (ROLES.indexOf(ing.role) < 0) return p + ".role must be one of " + ROLES.join(", ") + ".";
		return need(ing, p, "name", isText) || need(ing, p, "grams", isNumber) || optional(ing, p, "note", isText);
	});
}

function bakeError(b, path) {
	var error = need(b, path, "id", isText) || need(b, path, "recipeName", isText) ||
		optional(b, path, "title", isText) || need(b, path, "startedAt", isLocalIso) || optional(b, path, "bakedAt", isLocalIso) ||
		need(b, path, "flourGrams", isNumber) || optional(b, path, "hydrationPct", isNumber) ||
		optional(b, path, "rating", isRating);
	if (error || b.blend == null) return error;
	if (!isObject(b.blend) || !Array.isArray(b.blend.parts)) return path + ".blend.parts must be an array.";
	return firstError(b.blend.parts, path + ".blend.parts", function (part, p) {
		return need(part, p, "flourId", isText) || need(part, p, "grams", isNumber);
	});
}

function need(obj, path, key, check) {
	return check(obj[key]) ? null : path + "." + key + " is missing or invalid.";
}

function optional(obj, path, key, check) {
	return obj[key] == null ? null : need(obj, path, key, check);
}

function isObject(v) {
	return v !== null && typeof v === "object" && !Array.isArray(v);
}
function isText(v) {
	return typeof v === "string";
}
function isNumber(v) {
	return typeof v === "number" && isFinite(v);
}
function isKind(v) {
	return KINDS.indexOf(v) >= 0;
}
function isRating(v) {
	return v === 1 || v === 2 || v === 3 || v === 4 || v === 5;
}
function isLocalIso(v) {
	return typeof v === "string" && LOCAL_ISO.test(v);
}

// Turns a valid payload into the three tabs to write, in write order.
// Each tab is { name, header, rows, formats }, with one number format (or
// null) per column, applied to the data rows.
function buildTabs(data) {
	return [recipesTab(data.recipes), logTab(data.bakes, data.flours), floursTab(data.flours)];
}

function recipesTab(recipes) {
	var rows = [];
	recipes.forEach(function (r) {
		var ingredients = r.ingredients.length ? r.ingredients : [null];
		ingredients.forEach(function (ing) {
			rows.push([
				r.id,
				r.name,
				r.kind,
				r.sourceUrl || "",
				ing ? ing.name : "",
				ing ? ing.grams : "",
				ing ? ing.role : "",
				ing && ing.note ? ing.note : "",
			]);
		});
	});
	return {
		name: TAB_RECIPES,
		header: ["Recipe ID", "Recipe", "Kind", "Source URL", "Ingredient", "Grams", "Role", "Note"],
		rows: rows,
		formats: [null, null, null, null, null, null, null, null],
	};
}

function logTab(bakes, flours) {
	var flourNames = {};
	flours.forEach(function (f) {
		flourNames[f.id] = f.name;
	});
	var rows = bakes.map(function (b) {
		return [
			sheetDate(b.startedAt),
			b.bakedAt ? sheetDate(b.bakedAt) : "",
			b.recipeName,
			b.title || "",
			b.flourGrams,
			b.starterCondition || "",
			b.hydrationPct == null ? "" : fraction(b.hydrationPct),
			b.blend ? blendSummary(b.blend, flourNames) : "",
			b.proofNotes || "",
			b.makingNotes || "",
			b.bakingNotes || "",
			b.resultNotes || "",
			b.rating || "",
		];
	});
	return {
		name: TAB_LOG,
		header: [
			"Start", "Bake", "Recipe", "Title", "Flour Weight", "Starter Condition", "Hydration %",
			"Variations", "Proof Notes", "Making Notes", "Baking", "Result Notes", "Rating",
		],
		rows: rows,
		formats: [DATE_FORMAT, DATE_FORMAT, null, null, null, null, PERCENT_FORMAT, null, null, null, null, null, null],
	};
}

function floursTab(flours) {
	return {
		name: TAB_FLOURS,
		header: ["Flour ID", "Flour", "Protein %", "Price per 100 g"],
		rows: flours.map(function (f) {
			return [f.id, f.name, fraction(f.proteinPct), f.pricePer100g];
		}),
		formats: [null, null, PERCENT_FORMAT, MONEY_FORMAT],
	};
}

// "175 g White Flour + 175 g Wholemeal + 50 g Rye; target 12% protein; VWG 2.52 g". The weights are as typed,
// and the VWG is inside their total, as in the sheet. Flours at 0 g are left out.
function blendSummary(blend, flourNames) {
	var mix = blend.parts.filter(function (part) {
		return part.grams > 0;
	}).map(function (part) {
		return trimNumber(part.grams) + " g " + (flourNames[part.flourId] || part.flourId);
	}).join(" + ");
	var bits = mix ? [mix] : [];
	if (isNumber(blend.targetProteinPct)) bits.push("target " + trimNumber(blend.targetProteinPct) + "% protein");
	if (isNumber(blend.vwgGrams) && blend.vwgGrams > 0) bits.push("VWG " + String(Math.round(blend.vwgGrams * 100) / 100) + " g");
	return bits.join("; ");
}

// 11.6 becomes 0.116, not 0.11599999999999999, so the cell holds a clean value.
function fraction(pct) {
	return Number((pct / 100).toFixed(10));
}

function trimNumber(n) {
	return String(Math.round(n * 10) / 10);
}

// A local ISO string with no zone ("2024-11-22T08:45") as a sheet date serial
// (days since 1899-12-30). A serial has no time zone, so the sheet shows the
// same wall-clock time the app recorded whatever zone the script runs in.
function sheetDate(iso) {
	var m = LOCAL_ISO.exec(iso);
	var ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
	return ms / 86400000 + 25569;
}
