import { telegram } from "@davar/shared/telegram";
import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { capabilitiesStore } from "../../hooks/useProductCapabilities";
import { productApi } from "../../services/productApi";
import { installTestDom } from "../../testDom";
import { ProductSignIn } from "./ProductSignIn";

installTestDom("http://localhost:5300/assemblies");
const { cleanup, fireEvent, render, waitFor } = await import(
	"@testing-library/react"
);

afterEach(() => {
	telegram.enabled = false;
	cleanup();
	mock.restore();
});

async function signIn() {
	const request = spyOn(productApi, "request").mockImplementation(
		async (path) => {
			if (path === "/capabilities")
				return { flags: { account_sign_in: true } } as never;
			if (path === "/auth/providers")
				return {
					providers: [
						{ id: "google", available: true },
						{ id: "apple", available: false },
						{ id: "email", available: true },
					],
				} as never;
			if (path === "/auth/email/start") return { email_sent: true } as never;
			throw new Error(path);
		},
	);
	await capabilitiesStore.refresh();
	const status = mock();
	const ui = render(
		<ProductSignIn
			language="en"
			account={null}
			busy={false}
			run={(action) => action()}
			onStatus={status}
		/>,
	);
	await waitFor(() =>
		expect(
			ui.getByRole("button", { name: "Google" }).hasAttribute("disabled"),
		).toBe(false),
	);
	return { ui, status, request };
}

test("sign-in shows brand marks and only offers available providers", async () => {
	telegram.enabled = true;
	const { ui, request } = await signIn();
	for (const name of ["Google", "Apple", "Facebook", "Telegram", "X"]) {
		const button = ui.getByRole("button", { name });
		expect(button.querySelector("svg path")?.getAttribute("d")).toBeTruthy();
		expect(button.hasAttribute("disabled")).toBe(name !== "Google");
	}
	fireEvent.click(ui.getByRole("button", { name: "Apple" }));
	expect(
		request.mock.calls.some(([path]) => path === "/auth/apple/start"),
	).toBe(false);
});

test("empty and malformed email stay local, then a valid email sends one magic link", async () => {
	const { ui, status, request } = await signIn();
	expect(ui.queryByRole("button", { name: "Telegram" })).toBeNull();
	const input = ui.getByLabelText("Email");
	const send = ui.getByRole("button", { name: "Send magic link" });
	const emailRequests = () =>
		request.mock.calls.filter(([path]) => path === "/auth/email/start");
	for (const value of ["", "no-at-sign", "bad@domain", "a..b@example.com"]) {
		fireEvent.change(input, { target: { value } });
		fireEvent.click(send);
		expect(ui.getByRole("alert").textContent).toContain(
			"Enter a valid email address",
		);
		expect(emailRequests()).toHaveLength(0);
	}
	fireEvent.change(input, { target: { value: "reader+study@example.com" } });
	fireEvent.click(send);
	await waitFor(() =>
		expect(ui.getByRole("status").textContent).toContain("Check your email for a sign-in link."),
	);
	expect(ui.queryByRole("alert")).toBeNull();
	expect(emailRequests()).toHaveLength(1);
	expect(emailRequests()[0][1]).toMatchObject({
		method: "POST",
		public: true,
		body: { email: "reader+study@example.com", language: "en", link: false },
	});
	expect(status).not.toHaveBeenCalledWith("Check your email for a sign-in link.");
	expect(send.textContent).toContain("1:00");
	expect(send.hasAttribute("disabled")).toBe(true);
	fireEvent.submit(send.closest("form")!);
	expect(emailRequests()).toHaveLength(1);
	const clock = spyOn(Date, "now").mockReturnValue(Date.now() + 61_000);
	try {
		await waitFor(() => expect(send.hasAttribute("disabled")).toBe(false), { timeout: 2500 });
	} finally {
		clock.mockRestore();
	}
	expect(send.textContent).toBe("Resend link");
	fireEvent.click(send);
	await waitFor(() => expect(send.textContent).toContain("1:00"));
	expect(emailRequests()).toHaveLength(2);
	fireEvent.change(input, { target: { value: "other@example.test" } });
	expect(ui.queryByRole("status")).toBeNull();
	expect(send.textContent).toBe("Send magic link");
});
