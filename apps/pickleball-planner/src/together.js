/* Reads that are asked for at the same moment, such as in one Promise.all, go to the database in one trip.
   Each trip can take longer than the reads in it. This is only for reads, so there is no run or batch. */
export function together(db) {
	let waiting = [];
	async function send() {
		const asked = waiting;
		waiting = [];
		try {
			const replies = await db.batch(asked.map(a => a.statement));
			asked.forEach((a, i) => a.done(replies[i].results));
		} catch (err) {
			for (const a of asked) a.fail(err);
		}
	}
	const ask = statement => new Promise((done, fail) => {
		if (!waiting.length) queueMicrotask(send);
		waiting.push({ statement, done, fail });
	});
	const read = statement => ({
		bind: (...values) => read(statement.bind(...values)),
		all: async () => ({ results: await ask(statement) }),
		first: async () => (await ask(statement))[0] ?? null,
	});
	return { prepare: sql => read(db.prepare(sql)) };
}
