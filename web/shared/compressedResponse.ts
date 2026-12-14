const MIN_GZIP_BYTES = 800;

export const compressedResponse = (
	request: Request,
	body: Uint8Array,
	headers: Headers,
	status = 200,
): Response => {
	const accept = request.headers.get("accept-encoding") ?? "";
	const source = new ArrayBuffer(body.byteLength);
	new Uint8Array(source).set(body);
	let encoded = source;
	if (body.byteLength >= MIN_GZIP_BYTES && accept.includes("gzip")) {
		const gzipped = Bun.gzipSync(source);
		encoded = new ArrayBuffer(gzipped.byteLength);
		new Uint8Array(encoded).set(gzipped);
		headers.set("Content-Encoding", "gzip");
		headers.set("Vary", "Accept-Encoding");
	}
	headers.set("Content-Length", String(encoded.byteLength));
	return new Response(request.method === "HEAD" ? null : encoded, {
		status,
		headers,
	});
};

export const jsonResponse = (
	request: Request,
	value: unknown,
	cacheControl: string,
	status = 200,
): Response => {
	const headers = new Headers({
		"Content-Type": "application/json; charset=utf-8",
		"Cache-Control": cacheControl,
		"X-Content-Type-Options": "nosniff",
	});
	const body = new TextEncoder().encode(JSON.stringify(value));
	return compressedResponse(request, body, headers, status);
};
