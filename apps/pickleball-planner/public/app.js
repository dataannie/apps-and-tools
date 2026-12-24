const $ = id => document.getElementById(id);

try {
	const res = await fetch('/api/status');
	if (!res.ok) throw new Error(`Status ${res.status}`);
	const { test } = await res.json();
	$('test').hidden = !test;
	$('status').textContent = 'The app and its database are connected.';
} catch {
	$('status').textContent = "Can't connect. Check your connection and reload.";
}
