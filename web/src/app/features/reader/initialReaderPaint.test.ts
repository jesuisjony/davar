import { afterEach, expect, spyOn, test } from "bun:test";
import { createCapabilitiesStore } from "@davar/shared/productCapabilities";
import { capabilitiesStore } from "../../hooks/useProductCapabilities";
import { productApi } from "../../services/productApi";
import { installTestDom } from "../../testDom";
import { useInitialReaderPaint } from "./useInitialReaderPaint";

installTestDom("http://localhost:5300/genesis/1/1");
const { cleanup, renderHook, waitFor } = await import("@testing-library/react");

afterEach(cleanup);

for (const cached of [false, true]) {
	test(`first paint with ${cached ? "cached" : "pending"} capabilities`, async () => {
		const store = createCapabilitiesStore(productApi, {
			read: () =>
				cached ? JSON.stringify({ flags: { commentary: true } }) : null,
			write: () => {},
		});
		const snapshot = spyOn(capabilitiesStore, "getSnapshot").mockImplementation(
			store.getSnapshot,
		);
		const refresh = spyOn(capabilitiesStore, "refresh").mockResolvedValue();
		try {
			const { result, rerender } = renderHook(useInitialReaderPaint, {
				initialProps: false,
			});
			expect(result.current).toBe(false);
			rerender(true);
			expect(result.current).toBe(cached);
			await waitFor(() => expect(result.current).toBe(true));
			rerender(false);
			expect(result.current).toBe(true);
		} finally {
			snapshot.mockRestore();
			refresh.mockRestore();
		}
	});
}
