import { expect, jest, mock, spyOn, test } from "bun:test";
import { productApi } from "../services/productApi";
import { installTestDom } from "../testDom";
import { CityChooser } from "./CityChooser";

installTestDom("http://localhost:5300/assemblies");
const { act, cleanup, fireEvent, render } = await import(
	"@testing-library/react"
);

test("typing searches after a pause and only the current city can be selected", async () => {
	const paris = { city: "Paris", country: "France", selection: "paris" };
	const parma = { city: "Parma", country: "Italy", selection: "parma" };
	let resolveFirst!: (value: unknown) => void;
	const first = new Promise((resolve) => {
		resolveFirst = resolve;
	});
	const request = spyOn(productApi, "request")
		.mockReturnValueOnce(first)
		.mockResolvedValueOnce({ cities: [paris] });
	const choose = mock(async () => {});
	jest.useFakeTimers();
	try {
		const ui = render(<CityChooser language="en" onChoose={choose} />);
		const input = ui.getByRole("textbox", { name: "Search your city" });
		const type = (value: string) =>
			fireEvent.change(input, { target: { value } });
		type(" P ");
		jest.advanceTimersByTime(300);
		expect(request).not.toHaveBeenCalled();
		type("Pa");
		jest.advanceTimersByTime(300);
		expect(request.mock.calls[0]?.[0]).toBe("/cities?q=Pa");
		type("Par");
		expect(request.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
		jest.advanceTimersByTime(200);
		type(" Paris ");
		jest.advanceTimersByTime(299);
		expect(request).toHaveBeenCalledTimes(1);
		await act(async () => {
			jest.advanceTimersByTime(1);
		});
		expect(request.mock.calls[1]?.[0]).toBe("/cities?q=Paris");
		await act(async () => resolveFirst({ cities: [parma] }));
		expect(ui.queryByText("Parma, Italy")).toBeNull();
		await act(async () => {
			fireEvent.click(ui.getByRole("button", { name: "Paris, France" }));
		});
		expect(choose).toHaveBeenCalledWith(paris);
	} finally {
		cleanup();
		request.mockRestore();
		jest.useRealTimers();
	}
});
