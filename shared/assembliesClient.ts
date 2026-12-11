import {
	assembliesErrorMessage,
	type PinnedAssemblies,
	pinnedAssemblyIds,
} from "./assembliesPresentation";
import type { ProductClient } from "./productClient";
import type {
	Account,
	Assembly,
	AssemblyDiscovery,
	AssemblyLeader,
	MembershipRequest,
} from "./productContracts";

export function createAssembliesClient(api: Pick<ProductClient, "request">) {
	const show = (id: string) => api.request<Assembly>(`/assemblies/${id}`);
	let latestPinned = 0;
	return {
		search: (
			filters: {
				kind: Assembly["kind"];
				radius: string;
				latitude?: number;
				longitude?: number;
				city?: string;
			},
			cache = false,
		) => {
			const query = new URLSearchParams({
				kind: filters.kind,
				radius_km: filters.radius,
				latitude: String(filters.latitude ?? ""),
				longitude: String(filters.longitude ?? ""),
				...(filters.city !== undefined ? { city: filters.city } : {}),
			});
			return api.request<AssemblyDiscovery>(`/assemblies?${query}`, { cache });
		},
		show,
		pinned: async (
			account: Account,
			publish: (state: PinnedAssemblies) => void,
		) => {
			const request = ++latestPinned;
			let state: PinnedAssemblies;
			try {
				const ids = pinnedAssemblyIds(account);
				state = { status: "ready", assemblies: await Promise.all(ids.map(show)) };
			} catch (cause) {
				state = { status: "error", message: assembliesErrorMessage(cause) };
			}
			if (request === latestPinned) publish(state);
		},
		leaders: async (name: string) =>
			(
				await api.request<{ leaders: AssemblyLeader[] }>(
					`/assemblies/leaders?q=${encodeURIComponent(name.trim())}`,
				)
			).leaders,
		members: async (id: string) =>
			(
				await api.request<{ memberships: MembershipRequest[] }>(
					`/assemblies/${id}/members`,
				)
			).memberships,
		addMember: (id: string, username: string) =>
			api.request<{ id: string; state: string }>(`/assemblies/${id}/members`, {
				method: "POST",
				body: { username },
			}),
	};
}
