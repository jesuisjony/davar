import { telegram } from "@davar/shared/telegram";
import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { Window } from "happy-dom";

const dom = new Window({ url: "http://localhost:5300/assemblies" });
for (const key of [
	"window",
	"document",
	"navigator",
	"HTMLElement",
	"HTMLInputElement",
	"Event",
	"MouseEvent",
	"MutationObserver",
	"getComputedStyle",
]) {
	Object.defineProperty(globalThis, key, {
		configurable: true,
		writable: true,
		value: key === "window" ? dom : Reflect.get(dom, key),
	});
}
Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", {
	configurable: true,
	writable: true,
	value: true,
});
const {
	act,
	render,
	cleanup,
	fireEvent,
	waitFor,
	within,
	waitForElementToBeRemoved,
} = await import("@testing-library/react");
const { AssembliesWorkspace } = await import(
	"../features/assemblies/AssembliesWorkspace"
);
const { AssembliesEntry } = await import("./AssembliesEntry");
const { productApi } = await import("../services/productApi");
const { ProductApiError } = await import("@davar/shared/productClient");
import type { Account, Assembly } from "@davar/shared/productContracts";
import he from "../../../../locales/he.json" with { type: "json" };

const reader: Account = {
	id: "reader",
	display_name: "QA Reader",
	admitted: true,
	onboarding_complete: true,
	profile: {
		experience: "experienced",
		gender: "female",
		city: "Buenos Aires",
		latitude: -34.6,
		longitude: -58.4,
		answers: Object.fromEntries(
			[1, 2, 3, 4, 5, 6, 7].map((key) => [key, true]),
		),
		visibility_reviewed: true,
	},
	providers: ["email"],
	settings: {},
	settings_version: 0,
	consultations_remaining: 1,
	discoverable: false,
	contact_visible: false,
	leader_verified: false,
	active_assembly_id: null,
};
const local: Assembly = {
	id: "local",
	name: "Local QA",
	kind: "in_person",
	city: "Buenos Aires",
	can_manage: false,
	member_state: "not_member",
	distance_km: 0,
	meeting_url: null,
	established_year: 2019,
	leader_name: "David",
	member_count: 38,
};
const mine: Assembly = {
	id: "mine",
	name: "Online Mine",
	kind: "online",
	city: null,
	can_manage: false,
	member_state: "member",
	distance_km: null,
	meeting_url: "https://example.test/mine",
	established_year: null,
	leader_name: "Miriam",
	member_count: 12,
};
let request = spyOn(productApi, "request");
beforeEach(() => {
	dom.localStorage.setItem("davar.assemblies.splashSeen", "true");
	dom.sessionStorage.clear();
	request = spyOn(productApi, "request").mockImplementation(async (path) => {
		if (path === "/account") return reader as never;
		if (path.includes("/members")) return { memberships: [] } as never;
		if (path === "/assemblies/other") return { ...mine, id: "other" } as never;
		return { assemblies: [local], people: [] } as never;
	});
});
afterEach(() => {
	telegram.enabled = false;
	cleanup();
	request.mockRestore();
});
const accountChanged = () => {};
const workspace = (
	account: Account,
	onAccount: (account: Account) => void = accountChanged,
) => (
	<AssembliesWorkspace account={account} onAccount={onAccount} language="en" />
);

describe("Assemblies discovery and membership UI", () => {
	test("the city map changes the local search and disappears online", async () => {
		const ui = render(workspace(reader));
		await ui.findByRole("heading", { name: "Local QA" });
		fireEvent.click(ui.getByRole("button", { name: "Widen area" }));
		await waitFor(() =>
			expect(request.mock.calls.at(-1)?.[0]).toContain("radius_km=30"),
		);
		fireEvent.click(ui.getByRole("button", { name: "Online" }));
		expect(ui.queryByRole("button", { name: "Widen area" })).toBeNull();
	});
	test("entering Discover loads local assemblies and translates membership states", async () => {
		telegram.enabled = true;
		const ui = render(workspace(reader));
		expect(
			ui.getByRole("button", { name: "Discover" }).getAttribute("aria-pressed"),
		).toBe("true");
		expect(request).toHaveBeenCalledTimes(1);
		await waitFor(() =>
			expect(ui.getByRole("heading", { name: "Local QA" })).toBeTruthy(),
		);
		expect(ui.getAllByText(/Not a member/).length).toBeGreaterThan(0);
		expect(ui.getByRole("button", { name: "Request to join" })).toBeTruthy();
		expect(request.mock.calls[0][0]).toContain("kind=in_person");
		fireEvent.click(ui.getByRole("button", { name: "Settings" }));
		expect(
			ui.getByLabelText("Share my Telegram contact").hasAttribute("disabled"),
		).toBe(true);
	});
	test("Settings hides Telegram even for an already linked account", async () => {
		const ui = render(
			workspace({
				...reader,
				providers: ["email", "telegram"],
				settings: { telegram_notifications: true },
			}),
		);
		await ui.findByRole("heading", { name: "Local QA" });
		fireEvent.click(ui.getByRole("button", { name: "Settings" }));
		expect(
			ui.getByRole("heading", { name: "Linked identities" }).closest("details"),
		).toBeNull();
		expect(ui.getByText("Email")).toBeTruthy();
		expect(ui.getByText("Linked")).toBeTruthy();
		expect(ui.getByRole("button", { name: "Connect Google" })).toBeTruthy();
		expect(ui.queryByText(/telegram/i)).toBeNull();
		expect(ui.queryByLabelText(/telegram/i)).toBeNull();
	});
	test("Settings saves name and gender and keeps a rejected path change inline", async () => {
		let account = reader;
		const update = (next: Account) => ui.rerender(workspace(next, update));
		const ui = render(workspace(account, update));
		fireEvent.click(ui.getByRole("button", { name: "Settings" }));
		for (const value of [
			"QA Reader",
			"Buenos Aires",
			"Experienced",
			"Female",
		]) {
			expect(ui.getByText(value)).toBeTruthy();
		}
		request.mockImplementation(async (path, options) => {
			if (path === "/account/name-availability")
				return { available: true } as never;
			if (path === "/account" && options?.method === "PATCH") {
				const patch = options.body as Partial<Account>;
				if (patch.profile?.experience === "leader")
					throw new ProductApiError("female_leader_forbidden", 400);
				account = {
					...account,
					...patch,
					profile: { ...account.profile, ...patch.profile },
				};
			}
			return account as never;
		});
		function edit(field: string, value: string) {
			fireEvent.click(ui.getByRole("button", { name: `Edit ${field}` }));
			fireEvent.change(ui.getByLabelText(field), { target: { value } });
			fireEvent.click(ui.getByRole("button", { name: "Save" }));
		}
		edit("Name", "New Reader");
		await ui.findByText("New Reader");
		expect(ui.getByText("Saved").getAttribute("role")).toBe("status");
		expect(request).toHaveBeenCalledWith("/account/name-availability", {
			method: "POST",
			body: { display_name: "New Reader" },
		});
		expect(request).toHaveBeenCalledWith("/account", {
			method: "PATCH",
			body: { display_name: "New Reader" },
		});
		edit("Experience", "leader");
		expect((await ui.findByRole("alert")).textContent).toContain(
			"Leaders must be male",
		);
		fireEvent.click(ui.getByRole("button", { name: "Cancel" }));
		edit("Gender", "male");
		await ui.findByText("Saved");
		expect(ui.getByText("Male")).toBeTruthy();
		expect(request).toHaveBeenCalledWith("/account", {
			method: "PATCH",
			body: { profile: { gender: "male" } },
		});
	});
	test("nearby visibility changes only name and city sharing", async () => {
		const ui = render(workspace(reader));
		fireEvent.click(ui.getByRole("button", { name: "Settings" }));
		const toggle = ui.getByRole("switch", { name: "Visible nearby" });
		expect(toggle.getAttribute("aria-checked")).toBe("false");
		expect(ui.getByText("Show nearby people my name and city.")).toBeTruthy();
		fireEvent.click(toggle);
		await waitFor(() =>
			expect(request).toHaveBeenCalledWith("/account", {
				method: "PATCH",
				body: { discoverable: true },
			}),
		);
	});
	test("Starting users can browse without an impossible join action", async () => {
		const account = {
			...reader,
			profile: {
				...reader.profile,
				experience: "starting" as const,
				answers: { "1": true, "3": true },
			},
		};
		const ui = render(workspace(account));
		fireEvent.click(ui.getByRole("button", { name: "Discover" }));
		await waitFor(() =>
			expect(ui.getByRole("heading", { name: "Local QA" })).toBeTruthy(),
		);
		expect(ui.queryByRole("button", { name: "Request to join" })).toBeNull();
		expect(ui.queryByRole("button", { name: "Leave assembly" })).toBeNull();
	});
	test("members cannot request another assembly or create a second one", async () => {
		const ui = render(
			workspace({
				...reader,
				active_assembly_id: "other",
				leader_verified: true,
			}),
		);
		fireEvent.click(ui.getByRole("button", { name: "Discover" }));
		await waitFor(() =>
			expect(ui.getAllByText("Local QA").length).toBeGreaterThan(0),
		);
		expect(ui.queryByRole("button", { name: "Request to join" })).toBeNull();
		expect(ui.queryByText("Create an assembly")).toBeNull();
	});
	test("empty results and failed search give different feedback and retry recovers", async () => {
		request.mockRejectedValueOnce(new TypeError("offline"));
		const ui = render(workspace(reader));
		fireEvent.click(ui.getByRole("button", { name: "Discover" }));
		await waitFor(() =>
			expect(ui.getByRole("alert").textContent).toContain("Unable to connect"),
		);
		expect(ui.queryByText("No assemblies found for this search.")).toBeNull();
		request.mockResolvedValueOnce({ assemblies: [], people: [] } as never);
		fireEvent.click(ui.getByRole("button", { name: "Find assemblies" }));
		await waitFor(() =>
			expect(ui.getByText("No assemblies found for this search.")).toBeTruthy(),
		);
		expect(ui.queryByRole("alert")).toBeNull();
		expect(ui.queryByRole("button", { name: "Find assemblies" })).toBeNull();
		fireEvent.click(ui.getByText("Change area"));
		expect(ui.getByRole("slider")).toBeTruthy();
	});
	test("late local results cannot replace the newer online search", async () => {
		let resolveLocal: (value: unknown) => void = () => {};
		request.mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					resolveLocal = resolve;
				}) as never,
		);
		const ui = render(workspace(reader));
		fireEvent.click(ui.getByRole("button", { name: "Discover" }));
		expect(ui.getByText("Loading assemblies…")).toBeTruthy();
		request.mockResolvedValueOnce({
			assemblies: [
				{ ...local, id: "online", name: "Online QA", kind: "online" },
			],
			people: [],
		} as never);
		fireEvent.click(ui.getByRole("button", { name: "Online" }));
		await waitFor(() =>
			expect(ui.getByRole("heading", { name: "Online QA" })).toBeTruthy(),
		);
		resolveLocal({ assemblies: [local], people: [] });
		await waitFor(() => expect(ui.queryByText("Local QA")).toBeNull());
		expect(ui.getByRole("heading", { name: "Online QA" })).toBeTruthy();
	});
	test("zero coordinates are valid and missing coordinates prompt city selection", async () => {
		const ui = render(
			workspace({
				...reader,
				profile: { ...reader.profile, latitude: 0, longitude: 0 },
			}),
		);
		fireEvent.click(ui.getByRole("button", { name: "Discover" }));
		await waitFor(() =>
			expect(ui.getByRole("heading", { name: "Local QA" })).toBeTruthy(),
		);
		expect(request.mock.calls[0][0]).toContain("latitude=0&longitude=0");
		await act(async () =>
			ui.rerender(
				workspace({
					...reader,
					profile: {
						...reader.profile,
						latitude: undefined,
						longitude: undefined,
					},
				}),
			),
		);
		expect(ui.queryByText("Local QA")).toBeNull();
		expect(
			ui.getByText("Select your city to search nearby assemblies."),
		).toBeTruthy();
		expect(
			ui
				.getByRole("button", { name: "Find assemblies" })
				.hasAttribute("disabled"),
		).toBe(true);
	});
	test("request to join refreshes the membership state and withdraw confirmation is required", async () => {
		const ui = render(workspace(reader, updated));
		function updated(account: Account) {
			ui.rerender(workspace(account, updated));
		}
		fireEvent.click(ui.getByRole("button", { name: "Discover" }));
		await waitFor(() =>
			expect(ui.getByRole("heading", { name: "Local QA" })).toBeTruthy(),
		);
		request.mockImplementation(async (path) => {
			if (path.endsWith("/join")) return { state: "requested" } as never;
			if (path === "/account")
				return { ...reader, pending_assembly_ids: ["local"] } as never;
			if (path === "/assemblies/local")
				return { ...local, member_state: "requested" } as never;
			throw new Error(path);
		});
		fireEvent.click(ui.getByRole("button", { name: "Request to join" }));
		await waitFor(() =>
			expect(ui.getByRole("button", { name: "Withdraw request" })).toBeTruthy(),
		);
		expect(ui.getAllByText(/Request pending/).length).toBeGreaterThan(0);
	});
	test("rapid repeated join actions send one mutation while it is pending", async () => {
		let finishJoin: (value: unknown) => void = () => {};
		request.mockImplementation(async (path) => {
			if (path.endsWith("/join"))
				return new Promise((resolve) => {
					finishJoin = resolve;
				}) as never;
			if (path === "/account") return reader as never;
			return { assemblies: [local], people: [] } as never;
		});
		const ui = render(workspace(reader));
		fireEvent.click(ui.getByRole("button", { name: "Discover" }));
		await waitFor(() =>
			expect(ui.getByRole("heading", { name: "Local QA" })).toBeTruthy(),
		);
		const join = ui.getByRole("button", { name: "Request to join" });
		fireEvent.click(join);
		fireEvent.click(join);
		expect(
			request.mock.calls.filter(([path]) => path.endsWith("/join")),
		).toHaveLength(1);
		expect(join.hasAttribute("disabled")).toBe(true);
		finishJoin({ state: "requested" });
		await waitFor(() =>
			expect(
				ui
					.getByRole("button", { name: "My assemblies" })
					.getAttribute("aria-pressed"),
			).toBe("true"),
		);
		fireEvent.click(ui.getByRole("button", { name: "Discover" }));
		await waitFor(() =>
			expect(
				ui
					.getByRole("button", { name: "Request to join" })
					.hasAttribute("disabled"),
			).toBe(false),
		);
	});
	test("leader management reports invalid links and updates the displayed name and founding year on save", async () => {
		const leader = {
			...reader,
			leader_verified: true,
			active_assembly_id: "local",
			profile: { ...reader.profile, gender: "male" as const },
		};
		let assembly = {
			...local,
			can_manage: true,
			member_state: "member" as const,
		};
		request.mockImplementation(async (path, options) => {
			if (path.endsWith("/members")) return { memberships: [] } as never;
			if (options?.method === "PATCH") {
				const body = options.body as {
					name: string;
					meeting_url: string;
					established_year: number | null;
				};
				if (body.meeting_url === "https://")
					throw new ProductApiError("validation_failed", 422);
				assembly = { ...assembly, ...body };
				return assembly as never;
			}
			if (path === "/assemblies/local") return assembly as never;
			return { assemblies: [assembly], people: [] } as never;
		});
		const ui = render(workspace(leader));
		await waitFor(() =>
			expect(ui.getByRole("button", { name: "Manage" })).toBeTruthy(),
		);
		fireEvent.click(ui.getByRole("button", { name: "Manage" }));
		await waitFor(() =>
			expect(ui.getByLabelText("Assembly name")).toBeTruthy(),
		);
		fireEvent.change(ui.getByLabelText("Assembly name"), {
			target: { value: "  Renamed QA  " },
		});
		fireEvent.change(ui.getByLabelText("Established"), {
			target: { value: "2021" },
		});
		fireEvent.change(ui.getByLabelText("Meeting link"), {
			target: { value: "https://" },
		});
		fireEvent.click(ui.getByRole("button", { name: "Save changes" }));
		await waitFor(() =>
			expect(ui.getByRole("alert").textContent).toContain("complete HTTPS"),
		);
		fireEvent.change(ui.getByLabelText("Meeting link"), {
			target: { value: " https://example.test/meeting " },
		});
		fireEvent.click(ui.getByRole("button", { name: "Save changes" }));
		await waitFor(() =>
			expect(
				ui.getByRole("heading", { name: "Manage Renamed QA" }),
			).toBeTruthy(),
		);
		expect(assembly.established_year).toBe(2021);
		expect(assembly.meeting_url).toBe("https://example.test/meeting");
		expect(ui.queryByRole("alert")).toBeNull();
	});
	test("nearby discovery exposes a contact action only for an opted-in response", async () => {
		request.mockResolvedValueOnce({
			assemblies: [],
			people: [
				{
					id: "private",
					name: "Private contact",
					area: "Jerusalem",
					contact_url: null,
				},
				{
					id: "shared",
					name: "Shared contact",
					area: "Jerusalem",
					contact_url: "tg://user?id=990000000001",
				},
			],
		} as never);
		const ui = render(workspace(reader));
		fireEvent.click(ui.getByRole("button", { name: "Discover" }));
		await waitFor(() => expect(ui.getByText(/Shared contact/)).toBeTruthy());
		expect(ui.queryByRole("link", { name: "Contact" })).toBeNull();
		telegram.enabled = true;
		ui.rerender(workspace(reader));
		expect(ui.getAllByRole("link", { name: "Contact" })).toHaveLength(1);
		expect(ui.getByRole("link", { name: "Contact" }).getAttribute("href")).toBe(
			"tg://user?id=990000000001",
		);
	});
	test("legacy city without coordinates can still search online", async () => {
		const ui = render(
			workspace({
				...reader,
				profile: {
					...reader.profile,
					latitude: undefined,
					longitude: undefined,
				},
			}),
		);
		fireEvent.click(ui.getByRole("button", { name: "Discover" }));
		expect(request).not.toHaveBeenCalled();
		fireEvent.click(ui.getByRole("button", { name: "Online" }));
		await waitFor(() => expect(request).toHaveBeenCalled());
		expect(request.mock.calls[0][0]).toContain("kind=online");
	});
});

describe("My assemblies and discovery", () => {
	test("a failed clipboard write shows an error until the member retries successfully", async () => {
		request.mockImplementation(async (path) => {
			if (path === "/assemblies/mine") return mine as never;
			return { assemblies: [], people: [] } as never;
		});
		const write = spyOn(navigator.clipboard, "writeText")
			.mockRejectedValueOnce(new Error("Denied"))
			.mockResolvedValue(undefined);
		try {
			const ui = render(workspace({ ...reader, active_assembly_id: "mine" }));
			const button = await ui.findByRole("button", {
				name: "Copy meeting link",
			});
			fireEvent.click(button);
			expect((await ui.findByRole("alert")).textContent).toBe(
				"Could not copy the meeting link. Try again.",
			);
			expect(write).toHaveBeenCalledWith(mine.meeting_url);
			fireEvent.click(button);
			expect(await ui.findByText("Meeting link copied")).toBeTruthy();
			expect(ui.queryByRole("alert")).toBeNull();
		} finally {
			write.mockRestore();
		}
	});
	test("an online member with a city sees their assembly and meeting link without searching", async () => {
		request.mockImplementation(async (path) => {
			if (path === "/assemblies/mine") return mine as never;
			return { assemblies: [local], people: [] } as never;
		});
		const ui = render(workspace({ ...reader, active_assembly_id: "mine" }));
		expect(ui.getByText("Loading your assembly…")).toBeTruthy();
		await waitFor(() =>
			expect(
				ui.getByRole("link", { name: "Meeting link" }).getAttribute("href"),
			).toBe("https://example.test/mine"),
		);
		expect(ui.getByRole("heading", { name: "Online Mine" })).toBeTruthy();
		expect(ui.getByText(/Online · Member/)).toBeTruthy();
		fireEvent.click(ui.getByRole("button", { name: "Leave assembly" }));
		expect(
			ui.getByText("Are you sure you want to leave Online Mine?"),
		).toBeTruthy();
		fireEvent.click(ui.getByRole("button", { name: "Cancel" }));
		expect(request.mock.calls.some(([path]) => path.endsWith("/leave"))).toBe(
			false,
		);
		expect(ui.getByRole("button", { name: "Leave assembly" })).toBeTruthy();
		fireEvent.click(ui.getByRole("button", { name: "Discover" }));
		expect(
			ui.getByRole("button", { name: "Local" }).getAttribute("aria-pressed"),
		).toBe("true");
		await waitFor(() =>
			expect(ui.getByRole("heading", { name: "Local QA" })).toBeTruthy(),
		);
	});
	test("a search that only finds the pinned assembly reports no other results", async () => {
		request.mockImplementation(async (path) => {
			if (path === "/assemblies/mine") return mine as never;
			return { assemblies: [mine], people: [] } as never;
		});
		const ui = render(workspace({ ...reader, active_assembly_id: "mine" }));
		fireEvent.click(ui.getByRole("button", { name: "Discover" }));
		await waitFor(() =>
			expect(ui.getByText("No assemblies found for this search.")).toBeTruthy(),
		);
		expect(ui.queryByText("Online Mine")).toBeNull();
		fireEvent.click(ui.getByRole("button", { name: "My assemblies" }));
		expect(ui.getAllByRole("heading", { name: "Online Mine" })).toHaveLength(1);
	});
	test("a leader reaches Manage from the pinned card and sees the saved name there", async () => {
		let ours: Assembly = {
			...mine,
			id: "ours",
			name: "Our Qahal",
			can_manage: true,
		};
		request.mockImplementation(async (path, options) => {
			if (path.endsWith("/members")) return { memberships: [] } as never;
			if (options?.method === "PATCH") {
				ours = { ...ours, ...(options.body as { name: string }) };
				return ours as never;
			}
			if (path === "/assemblies/ours") return ours as never;
			return { assemblies: [local], people: [] } as never;
		});
		const ui = render(
			workspace({
				...reader,
				leader_verified: true,
				active_assembly_id: "ours",
				profile: { ...reader.profile, gender: "male" },
			}),
		);
		await waitFor(() =>
			expect(ui.getByRole("button", { name: "Manage" })).toBeTruthy(),
		);
		expect(ui.queryByRole("button", { name: "Leave assembly" })).toBeNull();
		fireEvent.click(ui.getByRole("button", { name: "Manage" }));
		await waitFor(() =>
			expect(
				ui.getByRole("heading", { name: "Manage Our Qahal" }),
			).toBeTruthy(),
		);
		fireEvent.change(ui.getByLabelText("Assembly name"), {
			target: { value: "Renamed Qahal" },
		});
		fireEvent.click(ui.getByRole("button", { name: "Save changes" }));
		await waitFor(() =>
			expect(
				ui.getByRole("heading", { name: "Manage Renamed Qahal" }),
			).toBeTruthy(),
		);
	});
	test("a pending request is pinned with withdraw confirmation (18B) and disappears once confirmed while discovery stays", async () => {
		const asked: Assembly = {
			...mine,
			id: "asked",
			name: "Asked QA",
			member_state: "requested",
			meeting_url: null,
		};
		let pending = ["asked"];
		request.mockImplementation(async (path) => {
			if (path === "/assemblies/asked/leave") {
				pending = [];
				return null as never;
			}
			if (path === "/account")
				return { ...current, pending_assembly_ids: pending } as never;
			if (path === "/assemblies/asked") return asked as never;
			return { assemblies: [local], people: [] } as never;
		});
		let current: Account = { ...reader, pending_assembly_ids: pending };
		const ui = render(workspace(current, updated));
		function updated(account: Account) {
			current = account;
			ui.rerender(workspace(current, updated));
		}
		await waitFor(() =>
			expect(ui.getByRole("heading", { name: "Asked QA" })).toBeTruthy(),
		);
		expect(ui.getAllByText(/Request pending/).length).toBeGreaterThan(0);
		expect(ui.queryByRole("link", { name: "Meeting link" })).toBeNull();
		fireEvent.click(ui.getByRole("button", { name: "Withdraw request" }));
		expect(ui.getByRole("heading", { name: "Withdraw request?" })).toBeTruthy();
		fireEvent.click(ui.getByRole("button", { name: "Cancel" }));
		expect(ui.queryByRole("heading", { name: "Withdraw request?" })).toBeNull();
		expect(
			request.mock.calls.filter(([p]) => p === "/assemblies/asked/leave"),
		).toHaveLength(0);
		fireEvent.click(ui.getByRole("button", { name: "Withdraw request" }));
		fireEvent.click(ui.getByRole("button", { name: "Withdraw" }));
		await waitForElementToBeRemoved(() =>
			ui.queryByRole("heading", { name: "Asked QA" }),
		);
		expect(ui.getByText("You have not joined an assembly yet.")).toBeTruthy();
		fireEvent.click(ui.getByRole("button", { name: "Discover" }));
		expect(await ui.findByRole("heading", { name: "Local QA" })).toBeTruthy();
		expect(ui.getByRole("button", { name: "Request to join" })).toBeTruthy();
	});
	test("a failed pinned load explains the error and Retry recovers", async () => {
		let offline = true;
		request.mockImplementation(async (path) => {
			if (path === "/assemblies/mine") {
				if (offline) throw new TypeError("offline");
				return mine as never;
			}
			return { assemblies: [local], people: [] } as never;
		});
		const ui = render(workspace({ ...reader, active_assembly_id: "mine" }));
		await waitFor(() =>
			expect(ui.getByRole("alert").textContent).toContain("Unable to connect"),
		);
		expect(ui.queryByText("Online Mine")).toBeNull();
		fireEvent.click(ui.getByRole("button", { name: "Discover" }));
		await waitFor(() =>
			expect(ui.getByRole("heading", { name: "Local QA" })).toBeTruthy(),
		);
		fireEvent.click(ui.getByRole("button", { name: "My assemblies" }));
		offline = false;
		fireEvent.click(ui.getByRole("button", { name: "Retry" }));
		await waitFor(() =>
			expect(ui.getAllByText("Online Mine").length).toBeGreaterThan(0),
		);
		expect(ui.queryByRole("alert")).toBeNull();
	});
});

describe("Assemblies leader path and notifications", () => {
	const applicant: Account = {
		...reader,
		profile: { ...reader.profile, experience: "leader", gender: "male" },
	};
	const verified: Account = { ...applicant, leader_verified: true };
	test("the create action names the local or online kind", async () => {
		const ui = render(workspace(verified));
		fireEvent.click(ui.getByRole("button", { name: "Discover" }));
		await waitFor(() =>
			expect(ui.getByRole("heading", { name: "Local QA" })).toBeTruthy(),
		);
		expect(
			ui.getByRole("button", { name: "Create local assembly" }),
		).toBeTruthy();
		fireEvent.click(ui.getByRole("button", { name: "Online" }));
		await waitFor(() =>
			expect(
				ui.getByRole("button", { name: "Create online assembly" }),
			).toBeTruthy(),
		);
		expect(
			ui.queryByRole("button", { name: "Create local assembly" }),
		).toBeNull();
	});
	test("endorsement requests appear only on the leader path", async () => {
		const member = render(workspace(reader));
		fireEvent.click(member.getByRole("button", { name: "My assemblies" }));
		await waitFor(() =>
			expect(
				member.getByText("You have not joined an assembly yet."),
			).toBeTruthy(),
		);
		expect(
			member.queryByRole("button", { name: "Endorsement requests" }),
		).toBeNull();
		cleanup();
		for (const account of [applicant, verified]) {
			const ui = render(workspace(account));
			fireEvent.click(ui.getByRole("button", { name: "My assemblies" }));
			await waitFor(() =>
				expect(
					ui.getByText("You have not joined an assembly yet."),
				).toBeTruthy(),
			);
			expect(
				ui.getByRole("button", { name: "Endorsement requests" }),
			).toBeTruthy();
			cleanup();
		}
	});
	async function openMine(account: Account) {
		const ui = render(workspace(account));
		fireEvent.click(ui.getByRole("button", { name: "My assemblies" }));
		await ui.findByText("You have not joined an assembly yet.");
		return ui;
	}

	test("endorsement requests open, report an empty list and close", async () => {
		const ui = await openMine(verified);
		request.mockResolvedValueOnce({ endorsements: [] } as never);
		const toggle = ui.getByRole("button", { name: "Endorsement requests" });
		expect(toggle.getAttribute("aria-expanded")).toBe("false");
		fireEvent.click(toggle);
		expect(toggle.getAttribute("aria-expanded")).toBe("true");
		expect(ui.getByText("Loading…").getAttribute("role")).toBe("status");
		expect(await ui.findByText("No endorsement requests.")).toBeTruthy();
		fireEvent.click(toggle);
		expect(toggle.getAttribute("aria-expanded")).toBe("false");
		expect(ui.queryByText("No endorsement requests.")).toBeNull();
	});

	test("an applicant sees when a leader search finds no matches", async () => {
		const ui = await openMine(applicant);
		fireEvent.change(ui.getByLabelText("Find a verified leader"), {
			target: { value: "Missing" },
		});
		expect(ui.queryByText("No leaders found.")).toBeNull();
		request.mockResolvedValueOnce({ leaders: [] } as never);
		fireEvent.click(ui.getByRole("button", { name: "Find leader" }));
		expect(await ui.findByText("No leaders found.")).toBeTruthy();
	});

	test("an applicant finds a verified leader by name and asks for endorsement", async () => {
		request.mockImplementation(async (path) => {
			if (path.startsWith("/assemblies/leaders"))
				return {
					leaders: [{ id: "ana", name: "Ana Levi", city: "Haifa" }],
				} as never;
			if (path === "/endorsements") return { id: "e1" } as never;
			return { assemblies: [local], people: [] } as never;
		});
		const ui = render(workspace(applicant));
		fireEvent.click(ui.getByRole("button", { name: "My assemblies" }));
		await waitFor(() =>
			expect(ui.getByText("You have not joined an assembly yet.")).toBeTruthy(),
		);
		fireEvent.change(ui.getByLabelText("Find a verified leader"), {
			target: { value: " Ana Levi " },
		});
		await act(async () => {
			fireEvent.click(ui.getByRole("button", { name: "Find leader" }));
		});
		await waitFor(() =>
			expect(ui.getByRole("button", { name: "Ana Levi · Haifa" })).toBeTruthy(),
		);
		expect(
			request.mock.calls.some(
				([path]) => path === "/assemblies/leaders?q=Ana%20Levi",
			),
		).toBe(true);
		await act(async () => {
			fireEvent.click(ui.getByRole("button", { name: "Ana Levi · Haifa" }));
		});
		await waitFor(() =>
			expect(ui.queryByRole("button", { name: "Ana Levi · Haifa" })).toBeNull(),
		);
		const endorsement = request.mock.calls.find(
			([path]) => path === "/endorsements",
		);
		expect(endorsement?.[1]?.body).toEqual({ leader_id: "ana" });
	});
	test("Telegram notifications turn off in place and turn on through Telegram consent", async () => {
		telegram.enabled = true;
		const enabled: Account = {
			...reader,
			providers: ["telegram"],
			settings: { telegram_notifications: true },
		};
		const disabled: Account = { ...enabled, settings: {} };
		const assign = spyOn(dom.location, "assign").mockImplementation(() => {});
		request.mockImplementation(async (path) => {
			if (path === "/account/notification_preferences")
				return disabled as never;
			if (path === "/auth/telegram/start")
				return { authorization_url: "https://telegram.example/auth" } as never;
			return { assemblies: [local], people: [] } as never;
		});
		const onAccount = spyOn({ update: accountChanged }, "update");
		const ui = render(workspace(enabled, onAccount));
		fireEvent.click(ui.getByRole("button", { name: "My assemblies" }));
		await waitFor(() =>
			expect(ui.getByText("You have not joined an assembly yet.")).toBeTruthy(),
		);
		fireEvent.click(ui.getByRole("button", { name: "Settings" }));
		const toggle = ui.getByRole("switch", { name: "Telegram notifications" });
		expect(toggle.getAttribute("aria-checked")).toBe("true");
		fireEvent.click(toggle);
		await waitFor(() => expect(onAccount).toHaveBeenCalledWith(disabled));
		expect(
			request.mock.calls.find(
				([path]) => path === "/account/notification_preferences",
			)?.[1],
		).toEqual({ method: "PATCH", body: { enabled: false } });
		ui.rerender(workspace(disabled, onAccount));
		expect(
			ui
				.getByRole("switch", { name: "Telegram notifications" })
				.getAttribute("aria-checked"),
		).toBe("false");
		fireEvent.click(ui.getByLabelText("Telegram notifications"));
		await waitFor(() =>
			expect(assign).toHaveBeenCalledWith("https://telegram.example/auth"),
		);
		expect(
			request.mock.calls.find(([path]) => path === "/auth/telegram/start")?.[1]
				?.body,
		).toEqual({
			return_uri: "http://localhost:5300/assemblies",
			link: true,
			notification_consent: true,
		});
		assign.mockRestore();
	});
	test("notifications open, close and refresh an empty list on reopen", async () => {
		const ui = await openMine(reader);
		const toggle = ui.getByRole("button", { name: "Notifications" });
		expect(toggle.getAttribute("aria-expanded")).toBe("false");
		request.mockResolvedValueOnce({ notifications: [] } as never);
		fireEvent.click(toggle);
		expect(toggle.getAttribute("aria-expanded")).toBe("true");
		expect(ui.getByText("Loading…").getAttribute("role")).toBe("status");
		expect(await ui.findByText("No notifications yet.")).toBeTruthy();
		fireEvent.click(toggle);
		expect(toggle.getAttribute("aria-expanded")).toBe("false");
		expect(ui.queryByText("No notifications yet.")).toBeNull();

		request.mockRejectedValueOnce(new Error("offline"));
		fireEvent.click(toggle);
		expect(
			await ui.findByText("Unable to connect. Please try again."),
		).toBeTruthy();
		expect(ui.queryByText("No notifications yet.")).toBeNull();
		expect(ui.queryByText("Loading…")).toBeNull();
	});

	test("notifications show localized sentences, dates and unread markers", async () => {
		const created_at = "2026-01-16T12:00:00Z";
		const read_at = "2026-01-17T12:00:00Z";
		request.mockImplementation(async (path) => {
			if (path === "/account/notifications")
				return {
					notifications: [
						{ id: "n1", kind: "join_accepted", created_at, read_at: null },
						{ id: "n2", kind: "endorsement_requested", created_at, read_at },
						{ id: "n3", kind: "future_kind", created_at, read_at },
					],
				} as never;
			return { assemblies: [local], people: [] } as never;
		});
		const ui = render(workspace(reader));
		fireEvent.click(ui.getByRole("button", { name: "My assemblies" }));
		await waitFor(() =>
			expect(ui.getByText("You have not joined an assembly yet.")).toBeTruthy(),
		);
		fireEvent.click(ui.getByRole("button", { name: "Notifications" }));
		await waitFor(() =>
			expect(ui.getByText("A membership request was accepted.")).toBeTruthy(),
		);
		expect(ui.getByText("A leader endorsement was requested.")).toBeTruthy();
		expect(ui.getByText("Your assemblies have an update.")).toBeTruthy();
		expect(ui.queryByText(/join accepted|_/)).toBeNull();
		const date = new Date(created_at).toLocaleDateString("en", {
			dateStyle: "medium",
		});
		expect(ui.getAllByText(date)).toHaveLength(3);
		expect(ui.getByRole("img", { name: "Unread" })).toBeTruthy();
		fireEvent.click(ui.getByRole("button", { name: "Notifications" }));
		expect(ui.queryByText("A membership request was accepted.")).toBeNull();
	});
});

describe("Assemblies invitation UI", () => {
	const entry = (account: Account | null, onAccount = accountChanged) => (
		<AssembliesEntry
			language="en"
			account={account}
			onAccount={onAccount}
			sessionReady
			sessionError=""
			signIn={<button type="button">Sign in</button>}
		>
			<p>Assemblies opened</p>
		</AssembliesEntry>
	);
	test("numeric entry carries the code through sign-in and redeems once", async () => {
		const ui = render(entry(null));
		const input = ui.getByRole("textbox", { name: "Access code" });
		expect(ui.container.querySelectorAll(".assemblies-code-slot")).toHaveLength(
			8,
		);
		fireEvent.change(input, { target: { value: "0123456" } });
		expect(
			dom.sessionStorage.getItem("davar.assemblies.pendingCode"),
		).toBeNull();
		fireEvent.change(input, { target: { value: "01234567" } });
		await waitFor(() =>
			expect(ui.getByRole("button", { name: "Sign in" })).toBeTruthy(),
		);
		expect(dom.sessionStorage.getItem("davar.assemblies.pendingCode")).toBe(
			"01234567",
		);
		const onAccount = spyOn({ update: accountChanged }, "update");
		request.mockResolvedValueOnce(reader as never);
		ui.rerender(entry({ ...reader, admitted: false }, onAccount));
		await waitFor(() => expect(onAccount).toHaveBeenCalledTimes(1));
		expect(request.mock.calls[0][0]).toBe("/account/admission");
		expect(request.mock.calls[0][1]?.body).toEqual({ code: "01234567" });
		expect(
			dom.sessionStorage.getItem("davar.assemblies.pendingCode"),
		).toBeNull();
	});
	test("an invalid invitation is explained and a new code can retry", async () => {
		request.mockRejectedValueOnce(new ProductApiError("invalid_code", 403));
		const ui = render(entry({ ...reader, admitted: false }));
		fireEvent.change(ui.getByRole("textbox", { name: "Access code" }), {
			target: { value: "76543210" },
		});
		await waitFor(() => expect(ui.getByRole("alert")).toBeTruthy());
		expect(
			ui
				.getByRole("textbox", { name: "Access code" })
				.getAttribute("aria-invalid"),
		).toBe("true");
		request.mockResolvedValueOnce(reader as never);
		fireEvent.change(ui.getByRole("textbox", { name: "Access code" }), {
			target: { value: "01234567" },
		});
		await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
	});
	test("admitted users open the workspace and Hebrew uses RTL with LTR digits", () => {
		const ui = render(entry(reader));
		expect(ui.getByText("Assemblies opened")).toBeTruthy();
		ui.rerender(
			<AssembliesEntry
				language="he"
				account={null}
				onAccount={accountChanged}
				sessionReady
				sessionError=""
				signIn={<p>Sign in</p>}
			>
				<p>Workspace</p>
			</AssembliesEntry>,
		);
		expect(ui.getByRole("main").getAttribute("dir")).toBe("rtl");
		expect(
			ui.getByRole("heading", { name: he.assemblies.welcome }),
		).toBeTruthy();
		expect(ui.getByRole("textbox").getAttribute("dir")).toBe("ltr");
	});
	test("signing out clears invitation state and returns to code entry", async () => {
		dom.sessionStorage.setItem("davar.assemblies.pendingCode", "01234567");
		const ui = render(entry(reader));
		expect(ui.getByText("Assemblies opened")).toBeTruthy();
		ui.rerender(entry(null));
		await waitFor(() =>
			expect(ui.getByRole("textbox", { name: "Access code" })).toBeTruthy(),
		);
		expect(
			dom.sessionStorage.getItem("davar.assemblies.pendingCode"),
		).toBeNull();
	});
	test("back clears a pending invitation and does not auto-redeem later", async () => {
		const ui = render(entry(null));
		fireEvent.change(ui.getByRole("textbox"), {
			target: { value: "01234567" },
		});
		await waitFor(() =>
			expect(ui.getByRole("button", { name: "Back" })).toBeTruthy(),
		);
		fireEvent.click(ui.getByRole("button", { name: "Back" }));
		expect(
			dom.sessionStorage.getItem("davar.assemblies.pendingCode"),
		).toBeNull();
		ui.rerender(entry({ ...reader, admitted: false }));
		expect(request).not.toHaveBeenCalled();
	});
});

test("Back revisits saved steps and switching from Leader to Starting replaces the answers", async () => {
	let current: Account = {
		...reader,
		onboarding_complete: false,
		profile: {
			...reader.profile,
			gender: "male",
			experience: "leader",
			visibility_reviewed: false,
		},
	};
	const ui = render(workspace(current, updated));
	function updated(account: Account) {
		current = account;
		ui.rerender(workspace(current, updated));
	}
	request.mockImplementation(async (path, options) => {
		if (path !== "/account") throw new Error("Unexpected request");
		const body = options?.body as Partial<Account>;
		return {
			...current,
			profile: { ...current.profile, ...body.profile },
		} as never;
	});
	const click = (name: string) =>
		fireEvent.click(ui.getByRole("button", { name }));
	click("Back");
	expect(
		ui.getByText("Discovery uses an approximate area."),
	).toBeTruthy();
	click("Back");
	expect(
		ui.getByRole("button", { name: "Male" }).getAttribute("aria-pressed"),
	).toBe("true");
	for (let question = 7; question > 0; question--) {
		click("Back");
		expect(
			ui.getByText(`Question ${question} of 7`),
		).toBeTruthy();
	}
	click("Back");
	expect(ui.queryByRole("button", { name: "Back" })).toBeNull();
	expect(ui.queryByText("Choose the path that reflects where you are today.")).toBeNull();
	click("Starting");
	await ui.findByText("Question 1 of 2");
	click("Yes");
	await ui.findByText("Question 2 of 2");
	click("Back");
	expect(
		ui.getByRole("button", { name: "Yes" }).getAttribute("aria-pressed"),
	).toBe("true");
	click("No");
	await ui.findByText("Question 2 of 2");
	click("Yes");
	await ui.findByRole("button", { name: "Female" });
	expect(current.profile.answers).toEqual({ "1": false, "3": true });
});

test("Starting onboarding preserves negative answers and progresses through name, city and visibility", async () => {
	let current: Account = {
		...reader,
		display_name: "Reader",
		profile: {},
		onboarding_complete: false,
	};
	const ui = render(workspace(current, updated));
	function updated(account: Account) {
		current = account;
		ui.rerender(workspace(current, updated));
	}
	request.mockImplementation(async (path, options) => {
		if (path !== "/account") throw new Error("Unexpected request");
		const body = options?.body as Partial<Account>;
		return {
			...current,
			...body,
			profile: { ...current.profile, ...body.profile },
		} as never;
	});
	fireEvent.click(ui.getByRole("button", { name: "Starting" }));
	await waitFor(() =>
		expect(ui.getByText("Question 1 of 2")).toBeTruthy(),
	);
	const no = ui.getByRole("button", { name: "No" });
	fireEvent.click(no);
	expect(no.getAttribute("aria-pressed")).toBe("true");
	expect(no.querySelector(".qahal-radio--on svg")).toBeTruthy();
	const yes = ui.getByRole("button", { name: "Yes" });
	expect(yes.hasAttribute("disabled")).toBe(true);
	fireEvent.click(yes);
	await waitFor(() =>
		expect(ui.getByText("Question 2 of 2")).toBeTruthy(),
	);
	expect(current.profile.answers?.["1"]).toBe(false);
	expect(
		ui.getByRole("button", { name: "No" }).getAttribute("aria-pressed"),
	).toBe("false");
	fireEvent.click(ui.getByRole("button", { name: "Yes" }));
	await waitFor(() =>
		expect(ui.getByRole("button", { name: "Male" })).toBeTruthy(),
	);
	expect(ui.getByText("Your name").tagName).toBe("H2");
	fireEvent.change(ui.getByRole("textbox", { name: "Your name" }), {
		target: { value: "New Reader" },
	});
	fireEvent.click(ui.getByRole("button", { name: "Male" }));
	await waitFor(() =>
		expect(
			ui.getByText("Discovery uses an approximate area."),
		).toBeTruthy(),
	);
	act(() =>
		updated({
			...current,
			profile: { ...current.profile, city: "Buenos Aires" },
		}),
	);
	expect(ui.getByText("Hidden by default")).toBeTruthy();
	const proceed = ui.getByRole("button", { name: "Continue" });
	fireEvent.click(ui.getByRole("switch", { name: "Visible nearby" }));
	expect(proceed.hasAttribute("disabled")).toBe(true);
	await waitFor(() => expect(proceed.hasAttribute("disabled")).toBe(false));
	expect(ui.getByRole("button", { name: "Continue" })).toBe(proceed);
	expect(current.discoverable).toBe(true);
	fireEvent.click(proceed);
	await waitFor(() => expect(current.profile.visibility_reviewed).toBe(true));
	expect(current.profile.answers).toEqual({ "1": false, "3": true });
});

test("leading-zero invitations remain seven-digit strings through persistence and redemption", async () => {
	const entry = (account: Account | null) => (
		<AssembliesEntry
			language="en"
			account={account}
			onAccount={accountChanged}
			sessionReady
			sessionError=""
			signIn={<button type="button">Sign in</button>}
		>
			<p>Assemblies opened</p>
		</AssembliesEntry>
	);
	const ui = render(entry(null));
	fireEvent.change(ui.getByRole("textbox", { name: "Access code" }), {
		target: { value: "0000427" },
	});
	fireEvent.click(ui.getByRole("button", { name: "Continue" }));
	await waitFor(() =>
		expect(ui.getByRole("button", { name: "Sign in" })).toBeTruthy(),
	);
	expect(dom.sessionStorage.getItem("davar.assemblies.pendingCode")).toBe(
		"0000427",
	);
	request.mockResolvedValueOnce(reader as never);
	ui.rerender(entry({ ...reader, admitted: false }));
	await waitFor(() => expect(request.mock.calls).toHaveLength(1));
	expect(request.mock.calls[0][0]).toBe("/account/admission");
	expect(request.mock.calls[0][1]?.body).toEqual({ code: "0000427" });
	await waitFor(() =>
		expect(
			dom.sessionStorage.getItem("davar.assemblies.pendingCode"),
		).toBeNull(),
	);
});

describe("Hebrew assemblies workspace", () => {
	const hebrew = /[\u0590-\u05FF]/;
	const direction = (element: HTMLElement) =>
		element.closest("[dir]")?.getAttribute("dir");
	test("onboarding asks the path and the Qahal questions in Hebrew, right to left", async () => {
		let current: Account = {
			...reader,
			display_name: "Reader",
			profile: {},
			onboarding_complete: false,
		};
		const ui = render(
			<AssembliesWorkspace
				account={current}
				onAccount={updated}
				language="he"
			/>,
		);
		function updated(account: Account) {
			current = account;
			ui.rerender(
				<AssembliesWorkspace
					account={current}
					onAccount={updated}
					language="he"
				/>,
			);
		}
		request.mockImplementation(async (_path, options) => {
			const body = options?.body as Partial<Account>;
			return {
				...current,
				...body,
				profile: { ...current.profile, ...body.profile },
			} as never;
		});
		const path = ui.getByRole("heading", {
			name: he.assemblies.onboarding.pathTitle,
		});
		expect(path.textContent).toMatch(hebrew);
		expect(direction(path)).toBe("rtl");
		fireEvent.click(
			ui.getByRole("button", {
				name: he.assemblies.onboarding.experience.starting,
			}),
		);
		const question = await waitFor(() =>
			ui.getByRole("heading", { name: he.assemblies.qahal.questions["1"] }),
		);
		expect(question.textContent).toMatch(hebrew);
		expect(direction(question)).toBe("rtl");
		expect(ui.getByText("שאלה 1 מתוך 2")).toBeTruthy();
		expect(
			ui.getByRole("button", { name: he.assemblies.onboarding.yes }),
		).toBeTruthy();
		expect(ui.queryByText(/Question|Your path|Do you believe/)).toBeNull();
	});
	test("discovery labels assemblies and actions in Hebrew, right to left", async () => {
		const ui = render(
			<AssembliesWorkspace
				account={reader}
				onAccount={accountChanged}
				language="he"
			/>,
		);
		fireEvent.click(
			ui.getByRole("button", { name: he.assemblies.sections.mine }),
		);
		expect(await ui.findByText(he.assemblies.mine.empty)).toBeTruthy();
		fireEvent.click(
			ui.getByRole("button", { name: he.assemblies.sections.discover }),
		);
		await waitFor(() =>
			expect(ui.getByRole("heading", { name: "Local QA" })).toBeTruthy(),
		);
		const status = ui.getByRole("button", { name: /Local QA/ });
		expect(status.textContent).toContain(
			`Buenos Aires · ${he.assemblies.discovery.underOneKm}`,
		);
		expect(status.textContent).toContain(he.assemblies.membership.not_member);
		expect(direction(status)).toBe("rtl");
		const join = ui.getByRole("button", { name: he.assemblies.card.join });
		expect(join.textContent).toMatch(hebrew);
		expect(direction(join)).toBe("rtl");
		expect(
			ui.getByRole("button", { name: he.assemblies.kind.in_person }),
		).toBeTruthy();
		fireEvent.click(ui.getByText(he.assemblies.v2.changeArea));
		expect(
			ui.getByRole("button", { name: he.assemblies.discovery.find }),
		).toBeTruthy();
		expect(ui.queryByText(he.assemblies.mine.empty)).toBeNull();
		expect(
			ui.queryByText(/Request to join|Find assemblies|Not a member| km$/),
		).toBeNull();
	});
});

describe("Qahal v2 owner decisions", () => {
	test("continuous radius slider updates displayed km and queries arbitrary integer values", async () => {
		const ui = render(workspace(reader));
		fireEvent.click(ui.getByRole("button", { name: "Discover" }));
		await waitFor(() =>
			expect(ui.getByRole("heading", { name: "Local QA" })).toBeTruthy(),
		);
		fireEvent.click(ui.getByText(/Buenos Aires · 25 km/));
		const slider = ui.getByLabelText("Radius") as HTMLInputElement;
		expect(slider.type).toBe("range");
		expect(slider.min).toBe("1");
		expect(slider.max).toBe("100");
		fireEvent.change(slider, { target: { value: "37" } });
		await waitFor(() =>
			expect(
				request.mock.calls.some(([path]) => path.includes("radius_km=37")),
			).toBe(true),
		);
		expect(ui.getAllByText(/37 km/).length).toBeGreaterThan(0);
	});

	test("Add person link on People tab opens 21B dialog and posts @username", async () => {
		const leader = {
			...reader,
			leader_verified: true,
			active_assembly_id: "local",
			profile: { ...reader.profile, gender: "male" as const },
		};
		const managedLocal = {
			...local,
			can_manage: true,
			member_state: "member" as const,
		};
		request.mockImplementation(async (path, options) => {
			if (path === "/assemblies/local/members" && options?.method === "POST") {
				if ((options.body as { username: string }).username === "David") {
					throw new ProductApiError("ambiguous_member", 409);
				}
				return { id: "m-added", state: "member" } as never;
			}
			if (path.endsWith("/members"))
				return {
					memberships: [
						{
							id: "other",
							state: "member",
							user: { name: "David" },
							is_leader: false,
						},
						{
							id: "leader",
							state: "member",
							user: { name: "David" },
							is_leader: true,
						},
					],
				} as never;
			if (path === "/assemblies/local") return managedLocal as never;
			return { assemblies: [managedLocal], people: [] } as never;
		});
		const ui = render(workspace(leader));
		await waitFor(() =>
			expect(ui.getByRole("button", { name: "Manage" })).toBeTruthy(),
		);
		fireEvent.click(ui.getByRole("button", { name: "Manage" }));
		await waitFor(() =>
			expect(ui.getByRole("button", { name: "People" })).toBeTruthy(),
		);
		fireEvent.click(ui.getByRole("button", { name: "People" }));
		fireEvent.click(ui.getByRole("button", { name: "Add person" }));
		const input = ui.getByLabelText("Username");
		expect(ui.getAllByText("Leader · verified")).toHaveLength(1);
		fireEvent.change(input, { target: { value: "David" } });
		const buttons = ui.getAllByRole("button", { name: "Add person" });
		fireEvent.click(buttons[buttons.length - 1]);
		await waitFor(() =>
			expect(ui.getByRole("dialog").textContent).toContain(
				"Several accounts match this name.",
			),
		);
		expect((ui.getByLabelText("Username") as HTMLInputElement).value).toBe(
			"David",
		);
		expect(ui.queryByText("Person added to the assembly.")).toBeNull();
		fireEvent.change(input, { target: { value: "@miriam_handle" } });
		const submitButtons = ui.getAllByRole("button", { name: "Add person" });
		fireEvent.click(submitButtons[submitButtons.length - 1]);
		await waitFor(() =>
			expect(
				request.mock.calls.some(
					([path, opts]) =>
						path === "/assemblies/local/members" &&
						opts?.method === "POST" &&
						(opts.body as { username: string })?.username === "@miriam_handle",
				),
			).toBe(true),
		);
		await waitFor(() =>
			expect(ui.getByText("Person added to the assembly.")).toBeTruthy(),
		);
	});
});

async function assembliesSignIn() {
	const { ProductScreen } = await import("./ProductScreen");
	const { webSession } = await import("../services/productApi");
	request.mockImplementation(async (path) => {
		switch (path) {
			case "/capabilities":
				return { flags: { assemblies: true, account_sign_in: true } } as never;
			case "/auth/providers":
				return { providers: [{ id: "email", available: true }] } as never;
			case "/auth/email/start":
				return { email_sent: true } as never;
			case "/auth/exchange":
				return { token: crypto.randomUUID() } as never;
			case "/account":
				return { ...reader, admitted: false } as never;
			case "/account/admission":
				return reader as never;
			default:
				return { assemblies: [local], people: [] } as never;
		}
	});
	const screen = <ProductScreen screen="assemblies" language="en" />;
	return { screen, webSession };
}

test("used email links offer a new link without requiring an access code", async () => {
	const { screen } = await assembliesSignIn();
	dom.history.replaceState(null, "", "?error=expired_or_used_link");
	const ui = render(screen);
	expect((await ui.findByRole("alert")).textContent).toContain(
		"has expired or was already used",
	);
	expect(dom.location.search).toBe("");
	fireEvent.change(ui.getByLabelText("Email"), {
		target: { value: "reader@example.test" },
	});
	fireEvent.click(ui.getByRole("button", { name: "Send magic link" }));
	await ui.findByText("Check your email for a sign-in link.");
	expect(request.mock.calls.some(([path]) => path === "/auth/exchange")).toBe(
		false,
	);
});

test("opening the email in a fresh tab redeems the invitation and opens assemblies", async () => {
	telegram.enabled = true;
	const { screen, webSession } = await assembliesSignIn();
	const first = render(screen);
	fireEvent.change(await first.findByRole("textbox", { name: "Access code" }), {
		target: { value: "01234567" },
	});
	fireEvent.change(await first.findByLabelText("Email"), {
		target: { value: "reader@example.test" },
	});
	fireEvent.click(first.getByRole("button", { name: "Send magic link" }));
	await first.findByText("Check your email for a sign-in link.");
	first.unmount();
	dom.sessionStorage.clear();
	dom.history.replaceState(null, "", `?code=${crypto.randomUUID()}`);
	const next = render(screen);
	expect(
		(await next.findByRole("button", { name: "Discover" })).getAttribute(
			"aria-pressed",
		),
	).toBe("true");
	expect(next.queryByText("Linked identities")).toBeNull();
	expect(next.queryByLabelText("Telegram notifications")).toBeNull();
	fireEvent.click(next.getByRole("button", { name: "Discover" }));
	await next.findByRole("heading", { name: "Local QA" });
	expect(next.queryByText("Linked identities")).toBeNull();
	fireEvent.click(next.getByRole("button", { name: "Settings" }));

	expect(next.queryByText("Local QA")).toBeNull();
	expect(next.getByLabelText("Telegram notifications")).toBeTruthy();
	expect(next.getByText("Email")).toBeTruthy();
	expect(next.queryByLabelText("Email")).toBeNull();
	const change = next.getByRole("button", { name: "Change email" });
	await waitFor(() => expect(change.hasAttribute("disabled")).toBe(false));
	fireEvent.click(change);
	expect(next.getByLabelText("Email")).toBeTruthy();
	fireEvent.change(next.getByLabelText("Email"), {
		target: { value: "new@example.test" },
	});
	fireEvent.click(next.getByRole("button", { name: "Send magic link" }));
	await next.findByText("Check your email for a sign-in link.");
	expect(request).toHaveBeenCalledWith(
		"/auth/email/start",
		expect.objectContaining({
			method: "POST",
			body: expect.objectContaining({ link: true, email: "new@example.test" }),
		}),
	);
	expect(next.getByRole("button", { name: "Sign out" })).toBeTruthy();
	fireEvent.click(next.getByRole("button", { name: "My assemblies" }));
	expect(next.queryByText("Linked identities")).toBeNull();
	expect(next.queryByRole("textbox", { name: "Access code" })).toBeNull();
	expect(dom.location.search).toBe("");
	expect(
		request.mock.calls
			.filter(([path]) => path === "/account/admission")
			.map(([, options]) => options?.body),
	).toEqual([{ code: "01234567" }]);
	next.unmount();
	await webSession.logout();
});

test("Settings asks before deleting an account and returns to the access screen", async () => {
	const { screen, webSession } = await assembliesSignIn();
	request.mockResolvedValueOnce(reader);
	await webSession.acceptToken(crypto.randomUUID());
	const ui = render(screen);
	await ui.findByRole("heading", { name: "Local QA" });
	fireEvent.click(ui.getByRole("button", { name: "Settings" }));
	const open = ui.getByRole("button", { name: "Delete account" });
	fireEvent.click(open);
	const dialog = ui.getByRole("dialog", { name: "Delete account" });
	expect(dialog.textContent).toContain("memberships, requests, notifications");
	fireEvent.click(ui.getByRole("button", { name: "Cancel" }));
	expect(dialog.hasAttribute("open")).toBe(false);
	const deletions = () =>
		request.mock.calls.filter(
			([path, options]) => path === "/account" && options?.method === "DELETE",
		);
	expect(deletions()).toHaveLength(0);

	fireEvent.click(open);
	request.mockRejectedValueOnce(new ProductApiError("assembly_leader", 409));
	fireEvent.click(
		within(dialog).getByRole("button", { name: "Delete account" }),
	);
	expect((await ui.findByRole("alert")).textContent).toContain(
		"You still lead an assembly",
	);
	expect(webSession.getSnapshot().account?.id).toBe(reader.id);
	fireEvent.click(ui.getByRole("button", { name: "Cancel" }));

	fireEvent.click(open);
	fireEvent.click(
		within(dialog).getByRole("button", { name: "Delete account" }),
	);
	await ui.findByRole("textbox", { name: "Access code" });
	expect(webSession.getSnapshot().account).toBeNull();
	expect(deletions()).toHaveLength(2);
});
