import test from 'node:test';
import assert from 'node:assert/strict';
import { playerLines } from '../public/players.js';

const player = (rsvp, id, guest = false) => ({ rsvp, id, name: id, guest });

test('players are listed one per line for PickleMix, guests after their host and pending left out', () => {
	const s = { players: [player(1, 'Sam'), player(2, 'Kat'), player(3, 'Sam', true), player(4, 'Sam', true)], pending: [player(5, 'Jo')], late: [] };
	assert.equal(playerLines(s), "Sam\nSam's guest 1\nSam's guest 2\nKat");
});
