/* Shrink a photo on the phone before it is sent: at most 1600px on the long side, as a JPEG */
const LONG = 1600, LIMIT = 1_200_000;

export async function shrink(file) {
	if (!file?.type?.startsWith('image/')) throw new Error('Pick a photo');
	let bmp;
	try {
		bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
	} catch {
		throw new Error("Couldn't read that photo");
	}
	const k = Math.min(1, LONG / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
	c.width = Math.round(bmp.width * k);
	c.height = Math.round(bmp.height * k);
	c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
	bmp.close?.();
	for (const q of [0.8, 0.6, 0.4]) {
		const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', q));
		if (blob && blob.size <= LIMIT) return blob;
	}
	throw new Error('That photo is too big');
}
