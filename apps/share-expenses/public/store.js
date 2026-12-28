/* The groups this phone has joined, and the token for each */
const KEY = 'share-expenses';

const read = () => {
	try {
		return JSON.parse(localStorage.getItem(KEY)) ?? {};
	} catch {
		return {};
	}
};

export const groups = () => Object.entries(read()).map(([id, g]) => ({ id, ...g }));
export const tokenFor = id => read()[id]?.token ?? '';
export const remember = (id, token, name, emoji) => {
	const all = read();
	all[id] = { token: token ?? all[id]?.token ?? '', name: name ?? all[id]?.name ?? '', emoji: emoji ?? all[id]?.emoji ?? '' };
	localStorage.setItem(KEY, JSON.stringify(all));
};
export const forget = id => {
	const all = read();
	delete all[id];
	localStorage.setItem(KEY, JSON.stringify(all));
};
