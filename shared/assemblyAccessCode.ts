export const ACCESS_CODE_LENGTH = 8;
export const LEGACY_ACCESS_CODE_LENGTH = 7;

export function normalizeAccessCode(value: string) {
	return value.replace(/\D/g, "");
}

export function isCompleteAccessCode(value: string) {
	const length = normalizeAccessCode(value).length;
	return length === ACCESS_CODE_LENGTH || length === LEGACY_ACCESS_CODE_LENGTH;
}
