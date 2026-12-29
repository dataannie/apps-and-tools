/* Sets the saved theme before the page draws, so it never flashes the wrong one */
try {
	const t = localStorage.getItem("share-expenses-theme");
	if (t === "light" || t === "dark") document.documentElement.dataset.theme = t;
} catch {}
