import { isPast, showDay, showRange, showTime, today } from './dates.js';
import { payers, quote, share } from './costs.js';
import { cents, left, plural, spots } from './words.js';

const when = s => `${showDay(s.start)}, ${showRange(s)}`;
const place = ({ venue }) => [venue.name, venue.address].filter(Boolean).join(', ');
const times = v => v.times.map(t => `- ${showDay(t.start)}, ${showTime(t.start)}`).join('\n');
const at = v => (v.venue ? ` at ${v.venue.name}` : '');
const reason = text => (text ? `\nReason: ${text}` : '');
const by = s => (!s.by || today() > s.by ? '' : ` by ${showDay(s.by)}`);
const toPay = s => payers(s).filter(p => !p.paid).map(p => p.name).join(', ');

/* Messages for the group chat. x is a session, or a vote for the vote messages. */
const MESSAGES = {
	vote: v => `Pickleball${at(v)}: which times suit?\n${times(v)}\nPlease vote here:`,
	revote: v => `Pickleball vote updated${at(v)}:\n${times(v)}\nPlease check your votes:`,
	unvote: v => `Pickleball vote cancelled${at(v)}: ${v.times.map(t => showDay(t.start)).join(', ')}${reason(v.reason)}`,
	on: s => `Pickleball is on: ${when(s)}\n${place(s)}\n${plural(s.players.length, 'player')} in. ${spots(s)}.\nRSVP${by(s)}:`,
	moved: s => `Pickleball has changed: ${when(s)}\n${place(s)}\nCan't make it? Update your RSVP${by(s)}:`,
	off: s => `Pickleball is cancelled: ${when(s)}\n${s.venue.name}${reason(s.reason)}${s.finalised ? `\nThe court cost still applies: ${cents(share(s))} each.` : ''}\nPlease remove it from your calendar.`,
	spot: s => `${left(s) === 1 ? 'A spot has' : `${left(s)} spots have`} opened for ${showDay(s.start)}, ${showTime(s.start)}. Reply In on the app if you want to play:`,
	pay: s => `Pickleball on ${showDay(s.start)} came to ${cents(quote(s))} each.\n${toPay(s) ? `Still to pay: ${toPay(s)}.` : 'Everyone has paid.'}`,
};
/* A cancellation has no link */
export const message = (kind, x, link) => MESSAGES[kind](x) + (kind === 'off' || kind === 'unvote' ? '' : '\n' + link);

/* The messages that suit a session as it is now */
export function choices(s) {
	if (s.cancelled) return ['off'];
	if (s.finalised) return ['pay'];
	if (isPast(s)) return [];
	return left(s) > 0 ? ['on', 'spot'] : ['on'];
}
