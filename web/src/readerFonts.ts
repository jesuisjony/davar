export function mountAfterFonts(
	ready: Promise<void> | undefined,
	mount: () => void,
) {
	if (ready) void ready.then(mount, mount);
	else mount();
}
