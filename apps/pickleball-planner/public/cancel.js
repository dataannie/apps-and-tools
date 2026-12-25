import { $, btn, esc } from './ui.js';
import { app } from './state.js';
import { box, openForm, saveForm, values } from './form.js';
import { offer } from './share.js';
import { addHours, callDay, isPast, now, showDay, showRange, today } from './dates.js';

/* Confirm before cancelling the session or vote being looked at, or deleting the session */
const REASONS = ['Not enough players', 'Weather', 'Court unavailable'];
const session = () => app.S.sessions.find(s => s.id === app.open);

export const actions = {
	cancelForm: () => {
		const s = session(), what = s ? 'session' : 'vote';
		// Offer to split the cost if the venue may still charge
		const tooLate = s && (s.notice === null || callDay(s.start, s.notice) < today() || addHours(s.start, -s.notice) < now());
		openForm('cancel', `Cancel ${what}?`, `${s ? `<p>${showDay(s.start)}, ${showRange(s)}<br>${esc(s.venue.name)}</p>` : ''}
			${tooLate ? '<label class="tick"><input type="checkbox" name="split">Still split the court cost</label>' : ''}
			${box('reason', 'Reason (optional)', '', 'autocomplete="off" maxlength="80"')}
			<div class="choices">${REASONS.map(r => btn('reason', r, '', r)).join('')}</div>`, `Cancel ${what}`, { keep: 'Keep', look: 'hot' });
	},
	deleteForm: () => {
		const s = session();
		openForm('delete', 'Delete session?', `<p>${showDay(s.start)}, ${showRange(s)}<br>${esc(s.venue.name)}</p>
			<p>Its players and payments are deleted too. This can't be undone.</p>
			${s.cancelled || isPast(s) ? '' : '<p class="soft">To keep it and tell the group why, cancel it instead.</p>'}`, 'Delete session', { keep: 'Keep', look: 'hot' });
	},
	reason: text => ($('form').querySelector('[name=reason]').value = text),
};
export const forms = {
	delete: () => saveForm('sessions/delete', { session: app.open }, 'Session deleted', () => (app.open = '')),
	cancel: () => {
		const { reason, split } = values();
		if (session()) return saveForm('sessions/cancel', { session: app.open, reason, split: !!split }, 'Session cancelled', null, () => offer('off'));
		// The vote is gone once it's cancelled, so keep it for the message
		const vote = { ...app.S.votes.find(v => v.id === app.open), reason: reason.trim() };
		return saveForm('votes/cancel', { vote: app.open }, 'Vote cancelled', () => (app.open = ''), () => offer('unvote', vote));
	},
};
