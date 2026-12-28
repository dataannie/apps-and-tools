/* Just enough of an R2 bucket for the tests */
export function fakeR2() {
	const files = new Map();
	return {
		files,
		async put(key, value, opts) { files.set(key, { bytes: value, httpMetadata: opts?.httpMetadata }); },
		async get(key) {
			const f = files.get(key);
			return f && { body: new Blob([f.bytes]).stream(), httpMetadata: f.httpMetadata };
		},
		async delete(key) { files.delete(key); },
	};
}
