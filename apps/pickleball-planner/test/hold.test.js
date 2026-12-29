import test from 'node:test';
import assert from 'node:assert/strict';

// The little of a browser that holding a code needs
globalThis.window = globalThis;
globalThis.document = { addEventListener() {} };
globalThis.addEventListener = () => {};
globalThis.setInterval = () => {};
globalThis.localStorage = { getItem: () => null, setItem() {} };
const { watchHolds } = await import('../public/hold.js');

/* A page with one code on it, and a clipboard that only works when allowed says so */
function page(t, allowed = () => true) {
	t.mock.timers.enable({ apis: ['setTimeout'] });
	const copied = [], box = { showPopover() {}, hidePopover() {}, showModal() { copied.push('by hand'); }, select() {} };
	const doc = Object.assign(new EventTarget(), { getElementById: () => box, activeElement: null, getSelection: () => '' });
	globalThis.document = doc;
	Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { writeText: async text => {
		if (!allowed()) throw new Error('Not allowed');
		copied.push(text);
	} } } });
	const code = { dataset: { a: 'showcode', i: 'member' }, isConnected: true, closest: () => code };
	watchHolds({ showcode: which => [`${which}-code`, 'Copied'] }, doc);
	const send = (type, x = {}) => {
		const e = Object.assign(new Event(type, { cancelable: true }), { isPrimary: true, button: 0, clientX: 0, clientY: 0, detail: 1, ...x });
		Object.defineProperty(e, 'target', { value: code });
		doc.dispatchEvent(e);
		return e;
	};
	return { copied, code, send, wait: ms => t.mock.timers.tick(ms), settle: () => new Promise(r => setImmediate(r)) };
}

test('holding copies once, and letting go is not a tap', async t => {
	const p = page(t);
	p.send('pointerdown');
	p.wait(500);
	await p.settle();
	assert.equal(p.send('contextmenu').defaultPrevented, true);
	p.send('mouseup');
	await p.settle();
	assert.deepEqual(p.copied, ['member-code']);
	assert.equal(p.send('click').defaultPrevented, true);
	assert.equal(p.send('click').defaultPrevented, false);
});

test('a quick tap or a scroll copies nothing', async t => {
	const p = page(t);
	p.send('pointerdown');
	p.wait(200);
	p.send('touchend');
	assert.equal(p.send('click').defaultPrevented, false);
	p.send('pointerdown');
	p.send('pointermove', { clientY: 30 });
	p.wait(1000);
	p.send('pointerdown');
	p.send('pointercancel');
	p.wait(1000);
	await p.settle();
	assert.deepEqual(p.copied, []);
});

test('a phone that only allows copying when the finger lifts copies then', async t => {
	let up = false;
	const p = page(t, () => up);
	p.send('pointerdown');
	p.wait(500);
	await p.settle();
	assert.deepEqual(p.copied, []);
	up = true;
	p.send('touchend');
	await p.settle();
	assert.deepEqual(p.copied, ['member-code']);
});

test('a code that cannot be copied is shown to copy by hand', async t => {
	const p = page(t, () => false);
	p.send('pointerdown');
	p.wait(500);
	p.send('touchend');
	await p.settle();
	assert.deepEqual(p.copied, ['by hand']);
});
