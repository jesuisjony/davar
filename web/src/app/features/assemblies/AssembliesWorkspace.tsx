import { SettingsProfile } from "./SettingsProfile";
import { ProductSignIn } from "../account/ProductSignIn";
import { DeleteAccount } from "../account/DeleteAccount";
import { telegram } from "@davar/shared/telegram";
import { PillToggle } from "../../components/PillToggle";
import {
	Calendar,
	ChevronDown,
	Link2,
	LockKeyhole,
	MapPin,
	Search,
	Users,
	X,
} from "lucide-react";
import { createAssembliesClient } from "@davar/shared/assembliesClient";
import type {
	Account,
	AccountNotification,
	Assembly,
	AssemblyLeader,
	AssemblyPerson,
	Endorsement,
	MembershipRequest,
} from "@davar/shared/productContracts";
import {
	assembliesErrorMessage,
	assemblyMembershipLabel,
	pinnedAssemblyIds,
	type AssemblySection,
	assemblySections,
	canCreateAssembly,
	canRequestAssembly,
	canSeeEndorsements,
	createAssemblyLabel,
	endorsementStateLabel,
	hasAssemblyLocation,
	type ListState,
	loadList,
	notificationText,
	type PinnedAssemblies,
	unpinnedAssemblies,
} from "@davar/shared/assembliesPresentation";
import {
	type ReactNode,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { CityChooser } from "../../components/CityChooser";
import { type AppLanguage, useTranslation } from "../../hooks/useTranslation";
import { productApi } from "../../services/productApi";
import { AssemblyManagement } from "./AssemblyManagement";
import { SearchArea } from "./SearchArea";
import { DiscoveryResults } from "./DiscoveryResults";
import { NearbyVisibility } from "./NearbyVisibility";
import { AssemblyOnboarding } from "./Onboarding";

const assembliesApi = createAssembliesClient(productApi);

export function AssembliesWorkspace({
	account,
	onAccount,
	language,
	signOut,
}: {
	account: Account;
	onAccount: (a: Account) => void;
	language: AppLanguage;
	signOut?: ReactNode;
}) {
	const { t, isRTL } = useTranslation(language);
	const [section, setSection] = useState<AssemblySection>(() =>
		pinnedAssemblyIds(account).length ? "mine" : "discover",
	);
	const searchVersion = useRef(0);
	const actionPending = useRef(false);
	const [searched, setSearched] = useState(false);
	const [searching, setSearching] = useState(false);
	const [query, setQuery] = useState("");
	const [areaOpen, setAreaOpen] = useState(false);
	const [createOpen, setCreateOpen] = useState(false);
	const [creationName, setCreationName] = useState("");
	const [creationYear, setCreationYear] = useState("");
	const [creationMeeting, setCreationMeeting] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const [kind, setKind] = useState<"in_person" | "online">(
		account.profile.city ? "in_person" : "online",
	);
	const [radius, setRadius] = useState("25");
	const [assemblies, setAssemblies] = useState<Assembly[]>([]);
	const [people, setPeople] = useState<AssemblyPerson[]>([]);
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [leaveTarget, setLeaveTarget] = useState<Assembly | null>(null);
	const leavingMember = leaveTarget?.member_state === "member";
	const [copyResult, setCopyResult] = useState<{
		id: string;
		copied: boolean;
	} | null>(null);
	const [managed, setManaged] = useState<Assembly | null>(null);
	const [members, setMembers] = useState<MembershipRequest[]>([]);
	const [assemblyName, setAssemblyName] = useState("");
	const [establishedYear, setEstablishedYear] = useState("");
	const [meeting, setMeeting] = useState("");
	const [endorser, setEndorser] = useState("");
	const [leaders, setLeaders] = useState<ListState<AssemblyLeader>>({
		status: "closed",
	});
	const [endorsements, setEndorsements] = useState<ListState<Endorsement>>({
		status: "closed",
	});
	const [notifications, setNotifications] = useState<
		ListState<AccountNotification>
	>({ status: "closed" });
	const [pinned, setPinned] = useState<PinnedAssemblies>({ status: "loading" });

	async function run(action: () => Promise<void>) {
		if (actionPending.current) return;
		actionPending.current = true;
		setBusy(true);
		setError("");
		try {
			await action();
		} catch (e) {
			setError(assembliesErrorMessage(e));
		} finally {
			actionPending.current = false;
			setBusy(false);
		}
	}

	const button = (
		label: string,
		action: () => Promise<void>,
		disabled = false,
	) => (
		<button
			type="button"
			disabled={busy || disabled}
			onClick={() => void run(action)}
			className="qahal-primary"
		>
			{label}
		</button>
	);

	function disclosure<T>(
		label: string,
		state: ListState<T>,
		setState: (state: ListState<T>) => void,
		open: () => Promise<void>,
	) {
		const expanded = state.status !== "closed";
		return (
			<button
				type="button"
				disabled={busy}
				aria-expanded={expanded}
				onClick={() => {
					if (expanded) setState({ status: "closed" });
					else void open();
				}}
				className="qahal-quiet"
			>
				{label}
				<ChevronDown
					aria-hidden="true"
					size={16}
					className={expanded ? "rotate-180" : ""}
				/>
			</button>
		);
	}

	function listFeedback<T>(state: ListState<T>, empty: string) {
		if (state.status === "error")
			return (
				<p role="alert" className="text-sm text-[var(--destructive)]">
					{t(state.message)}
				</p>
			);
		if (
			state.status === "loading" ||
			(state.status === "ready" && !state.items.length)
		) {
			return (
				<p role="status" className="text-sm text-[var(--text-secondary)]">
					{state.status === "loading"
						? t("assemblies.workspace.loading")
						: empty}
				</p>
			);
		}
		return null;
	}

	function refreshEndorsements() {
		return loadList(setEndorsements, async () => {
			const result = await productApi.request<{ endorsements: Endorsement[] }>(
				"/endorsements",
			);
			return result.endorsements;
		});
	}

	async function save(body: unknown) {
		onAccount(
			await productApi.request<Account>("/account", { method: "PATCH", body }),
		);
	}

	const search = useCallback(async () => {
		const version = ++searchVersion.current;
		setSearching(true);
		setSearched(false);
		setAssemblies([]);
		setPeople([]);
		setError("");
		try {
			const result = await assembliesApi.search({
				kind,
				radius,
				latitude: account.profile.latitude,
				longitude: account.profile.longitude,
			});
			if (version === searchVersion.current) {
				setAssemblies(result.assemblies);
				setPeople(result.people);
				setSearched(true);
			}
		} catch (cause) {
			if (version === searchVersion.current)
				setError(assembliesErrorMessage(cause));
		} finally {
			if (version === searchVersion.current) setSearching(false);
		}
	}, [kind, radius, account.profile.latitude, account.profile.longitude]);

	const hasLocation = hasAssemblyLocation(account.profile);
	const discovered = useMemo(() => {
		const unpinned = unpinnedAssemblies(account, assemblies);
		const needle = query.trim().toLowerCase();
		if (!needle) return unpinned;
		return unpinned.filter(
			(item) =>
				item.name.toLowerCase().includes(needle) ||
				(item.city ?? "").toLowerCase().includes(needle),
		);
	}, [account, assemblies, query]);

	useEffect(() => {
		if (section !== "discover" || !account.onboarding_complete) return;
		if (kind === "in_person" && !hasLocation) {
			setAssemblies([]);
			setPeople([]);
			setSearched(false);
			return;
		}
		void search();
		return () => {
			searchVersion.current++;
			setSearching(false);
		};
	}, [section, account.onboarding_complete, kind, hasLocation, search]);

	useEffect(() => {
		void assembliesApi.pinned(account, setPinned);
	}, [account]);

	async function join(assembly: Assembly) {
		await productApi.request(`/assemblies/${assembly.id}/join`, {
			method: "POST",
		});
		onAccount(await productApi.request<Account>("/account"));
		setSelectedId(assembly.id);
		setSection("mine");
	}

	async function leave(assembly: Assembly) {
		await productApi.request(`/assemblies/${assembly.id}/leave`, {
			method: "DELETE",
		});
		setLeaveTarget(null);
		onAccount(await productApi.request<Account>("/account"));
	}

	async function manage(assembly: Assembly) {
		const result = await assembliesApi.members(assembly.id);
		setManaged(assembly);
		setAssemblyName(assembly.name);
		setEstablishedYear(
			assembly.established_year ? String(assembly.established_year) : "",
		);
		setMeeting(assembly.meeting_url || "");
		setMembers(result);
	}

	async function copyMeetingLink(assembly: Assembly) {
		if (!assembly.meeting_url) return;
		try {
			await navigator.clipboard.writeText(assembly.meeting_url);
			setCopyResult({ id: assembly.id, copied: true });
		} catch {
			setCopyResult({ id: assembly.id, copied: false });
		}
	}

	const profile = account.profile;
	const city = (onSaved?: () => void) => (
		<CityChooser
			language={language}
			onChoose={async (chosen) => {
				await productApi.request("/account/city", {
					method: "PATCH",
					body: { selection: chosen.selection },
				});
				onAccount(await productApi.request<Account>("/account"));
				onSaved?.();
			}}
		/>
	);

	const onboarding = !account.onboarding_complete;
	let width = "max-w-xl";
	let body: ReactNode = null;

	if (onboarding) {
		width = "max-w-lg";
		body = (
			<AssemblyOnboarding
				account={account}
				busy={busy}
				run={run}
				save={save}
				city={city}
				button={button}
				language={language}
			/>
		);
	} else if (managed) {
		width = "";
		body = (
			<AssemblyManagement
				managed={managed}
				members={members}
				assemblyName={assemblyName}
				setAssemblyName={setAssemblyName}
				establishedYear={establishedYear}
				setEstablishedYear={setEstablishedYear}
				meeting={meeting}
				setMeeting={setMeeting}
				busy={busy}
				language={language}
				onBack={() => setManaged(null)}
				onSave={async (name, meeting_url, established_year) => {
					await run(async () => {
						const updated = await productApi.request<Assembly>(
							`/assemblies/${managed.id}`,
							{
								method: "PATCH",
								body: { name, meeting_url, established_year },
							},
						);
						setManaged(updated);
						setAssemblyName(updated.name);
						setEstablishedYear(
							updated.established_year ? String(updated.established_year) : "",
						);
						setMeeting(updated.meeting_url || "");
						await assembliesApi.pinned(account, setPinned);
					});
				}}
				onDecide={async (memberId, decision) => {
					await run(async () => {
						await productApi.request(
							`/assemblies/${managed.id}/memberships/${memberId}/decision`,
							{ method: "POST", body: { decision } },
						);
						await manage(managed);
						await assembliesApi.pinned(account, setPinned);
					});
				}}
				onAddPerson={async (username, onAdded, onError) => {
					await run(async () => {
						try {
							await assembliesApi.addMember(managed.id, username);
						} catch (error) {
							onError(assembliesErrorMessage(error));
							return;
						}
						onAdded();
						await manage(managed);
						await assembliesApi.pinned(account, setPinned);
					});
				}}
			/>
		);
	} else if (section === "settings") {
		body = (
			<section className="space-y-6 pt-4">
				<SettingsProfile
					account={account}
					language={language}
					onAccount={onAccount}
					busy={busy}
					run={run}
				/>
				<div>
					<h2 className="mb-3 text-base font-semibold">
						{t("assemblies.v2.profile.title")}
					</h2>
					<div className="rounded-2xl border border-[var(--border)] px-5 [&_.qahal-card]:shadow-none [&_.qahal-card]:rounded-none [&_.qahal-card]:px-0 [&_.qahal-card]:bg-transparent">
						<NearbyVisibility
							label={t("assemblies.workspace.visibleNearby")}
							description={t("assemblies.onboarding.shareYourNameCity")}
							value={account.discoverable}
							disabled={busy}
							onChange={(discoverable) =>
								void run(() => save({ discoverable }))
							}
						/>
						{telegram.enabled ? (
							<>
								<label
									htmlFor="assembly-shareContact"
									className="qahal-toggle-row gap-4 has-disabled:opacity-60"
								>
									<span className="text-[15px] font-medium">
										{t("assemblies.workspace.shareContact")}
									</span>
									<PillToggle
										id="assembly-shareContact"
										label={t("assemblies.workspace.shareContact")}
										value={account.contact_visible}
										disabled={busy || !account.providers.includes("telegram")}
										onChange={(contact_visible) =>
											void run(() => save({ contact_visible }))
										}
									/>
								</label>
								<label
									htmlFor="assembly-telegramNotifications"
									className="qahal-toggle-row gap-4 !border-0"
								>
									<span className="text-[15px] font-medium">
										{t("assemblies.workspace.telegramNotifications")}
									</span>
									<PillToggle
										id="assembly-telegramNotifications"
										label={t("assemblies.workspace.telegramNotifications")}
										disabled={busy}
										value={account.settings.telegram_notifications === true}
										onChange={(enabled) => {
											void run(async () => {
												if (!enabled) {
													onAccount(
														await productApi.request<Account>(
															"/account/notification_preferences",
															{ method: "PATCH", body: { enabled: false } },
														),
													);
													return;
												}
												const result = await productApi.request<{
													authorization_url: string;
												}>("/auth/telegram/start", {
													method: "POST",
													body: {
														return_uri:
															window.location.origin + window.location.pathname,
														link: true,
														notification_consent: true,
													},
												});
												window.location.assign(result.authorization_url);
											});
										}}
									/>
								</label>
							</>
						) : null}
					</div>
				</div>

				<div>
					<h2 className="mb-3 text-base font-semibold">
						{t("assemblies.workspace.linkedIdentities")}
					</h2>
					<ProductSignIn
						compact
						account={account}
						language={language}
						busy={busy}
						run={run}
						onStatus={setError}
					/>
				</div>
				{signOut}
				<DeleteAccount language={language} disabled={busy} />
			</section>
		);
	} else {
		const pinnedList = pinned.status === "ready" ? pinned.assemblies : [];

		const visible = section === "mine" ? pinnedList : discovered;
		const selectedAssembly =
			visible.find((a) => a.id === selectedId) ?? visible[0];
		if (selectedAssembly) width = "";
		const rail =
			section === "mine" ? (
				<>
					{pinned.status === "loading" ? (
						<p
							role="status"
							className="text-[13px] text-[var(--text-secondary)]"
						>
							{t("assemblies.mine.loading")}
						</p>
					) : null}

					{pinned.status === "error" ? (
						<div className="space-y-2">
							<p role="alert" className="text-[13px]">
								{t(pinned.message)}
							</p>
							<button
								type="button"
								disabled={busy}
								onClick={() =>
									void run(() => assembliesApi.pinned(account, setPinned))
								}
								className="qahal-quiet"
							>
								{t("common.retry")}
							</button>
						</div>
					) : null}

					{pinned.status === "ready" && pinned.assemblies.length > 0 ? (
						<DiscoveryResults
							assemblies={pinned.assemblies}
							people={[]}
							selectedId={selectedAssembly?.id ?? null}
							language={language}
							onSelect={(assembly) => setSelectedId(assembly.id)}
						/>
					) : pinned.status === "ready" ? (
						<p className="text-[13px] text-[var(--text-secondary)]">
							{t("assemblies.mine.empty")}
						</p>
					) : null}
				</>
			) : (
				<>
					<div className="space-y-3">
						<div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--border)] p-1">
							<button
								type="button"
								aria-pressed={kind === "in_person"}
								disabled={busy}
								onClick={() => {
									setKind("in_person");
									setManaged(null);
								}}
								className="min-h-10 rounded-lg text-sm font-medium text-[var(--text-secondary)] aria-pressed:bg-[var(--background)] aria-pressed:text-[var(--accent-deep)] aria-pressed:shadow-sm"
							>
								{t("assemblies.kind.in_person")}
							</button>
							<button
								type="button"
								aria-pressed={kind === "online"}
								disabled={busy}
								onClick={() => {
									setKind("online");
									setManaged(null);
								}}
								className="min-h-10 rounded-lg text-sm font-medium text-[var(--text-secondary)] aria-pressed:bg-[var(--background)] aria-pressed:text-[var(--accent-deep)] aria-pressed:shadow-sm"
							>
								{t("assemblies.kind.online")}
							</button>
						</div>

						<label className="qahal-input-wrap">
							<Search size={16} aria-hidden="true" />
							<input
								type="search"
								aria-label={t("assemblies.v2.searchPlaceholder")}
								placeholder={t("assemblies.v2.searchPlaceholder")}
								value={query}
								onChange={(e) => setQuery(e.target.value)}
								className="qahal-input"
							/>
						</label>

						{kind === "in_person" ? (
							<div className="space-y-3">
								{hasLocation && profile.city ? (
									<SearchArea
										city={profile.city}
										language={language}
										radius={Number(radius)}
										change={setRadius}
										distance={t("assemblies.discovery.distance", {
											distance: radius,
										})}
									/>
								) : null}
								<button
									type="button"
									onClick={() => setAreaOpen((prev) => !prev)}
									aria-expanded={areaOpen || !hasLocation}
									className="flex w-full min-h-10 items-center gap-2 text-sm text-[var(--text-secondary)]"
								>
									<MapPin size={14} aria-hidden="true" />
									<span>
										{profile.city || t("assemblies.discovery.selectCity")} ·{" "}
										{t("assemblies.discovery.distance", {
											distance: radius,
										})}
									</span>
									<span className="ms-auto font-medium text-[var(--accent-deep)]">
										{t("assemblies.v2.changeArea")}
									</span>
								</button>

								{areaOpen || !hasLocation ? (
									<div className="space-y-4 py-3 border-y border-[var(--border)]">
										<div className="space-y-2">
											<div className="flex items-center justify-between gap-2">
												<label
													htmlFor="qahal-radius-slider"
													className="text-[13px] text-[var(--text-secondary)]"
												>
													{t("assemblies.v2.searchRadius")}
												</label>
												<span className="text-[16px] font-semibold text-[var(--text-primary)]">
													{t("assemblies.discovery.distance", {
														distance: radius,
													})}
												</span>
											</div>
											<input
												id="qahal-radius-slider"
												type="range"
												min={1}
												max={100}
												step={1}
												aria-label={t("assemblies.discovery.radius")}
												value={radius}
												onChange={(e) => setRadius(e.target.value)}
												className="qahal-slider"
											/>
										</div>
										<details>
											<summary className="text-[13px] text-[var(--accent-deep)] cursor-pointer">
												{t("assemblies.discovery.changeCity")}
											</summary>
											<div className="mt-2">{city()}</div>
										</details>
										<button
											type="button"
											disabled={busy || searching || !hasLocation}
											onClick={() => {
												setAreaOpen(false);
												void run(search);
											}}
											className="qahal-primary w-full"
										>
											{t("assemblies.discovery.find")}
										</button>
									</div>
								) : null}
							</div>
						) : null}
					</div>

					{kind === "in_person" && !hasLocation ? (
						<p className="text-[14px] text-[var(--text-secondary)]">
							{t("assemblies.discovery.cityRequired")}
						</p>
					) : null}

					{searching ? (
						<div
							className="space-y-3"
							role="status"
							aria-label={t("assemblies.discovery.loading")}
						>
							<span className="qahal-section-label">
								{t("assemblies.discovery.loading")}
							</span>
							{[0, 1, 2].map((i) => (
								<div
									key={i}
									className="qahal-skeleton-row qahal-card motion-safe:animate-pulse"
								>
									<div className="qahal-skeleton-dot" />
									<div className="flex-1 space-y-2">
										<div className="qahal-skeleton-line w-40" />
										<div className="qahal-skeleton-line w-24 !h-2.5" />
									</div>
								</div>
							))}
						</div>
					) : null}

					{searched &&
					!discovered.length &&
					!people.length &&
					(kind === "online" || !areaOpen) ? (
						<div
							role="status"
							className="space-y-2 rounded-2xl border border-[var(--border)] px-5 py-7 text-center"
						>
							<p className="qahal-row-title">
								{t("assemblies.discovery.empty")}
							</p>
							{kind === "in_person" ? (
								<p className="qahal-row-meta">{t("assemblies.v2.tryWiderArea")}</p>
							) : null}
							{query.trim() ? (
								<button
									type="button"
									onClick={() => setQuery("")}
									className="qahal-quiet"
								>
									{t("assemblies.discovery.find")}
								</button>
							) : kind === "online" ? (
								<button
									type="button"
									onClick={() => void run(search)}
									className="qahal-quiet"
								>
									{t("assemblies.discovery.refresh")}
								</button>
							) : null}
						</div>
					) : null}

					<DiscoveryResults
						assemblies={discovered}
						people={people}
						selectedId={selectedAssembly?.id ?? null}
						language={language}
						onSelect={(assembly) => setSelectedId(assembly.id)}
					/>

					{profile.experience === "starting" ? (
						<p className="text-[14px] text-[var(--text-secondary)]">
							{t("assemblies.discovery.startingNotice")}
						</p>
					) : null}

					{!searched &&
					!searching &&
					!areaOpen &&
					hasLocation &&
					kind === "in_person" ? (
						<button
							type="button"
							disabled={busy || searching}
							onClick={() => void run(search)}
							className="qahal-quiet"
						>
							{t("assemblies.discovery.find")}
						</button>
					) : null}
				</>
			);

		body = (
			<>
				<div className={selectedAssembly ? "qahal-desk" : "pt-4"}>
					<aside className="qahal-rail">
						{rail}
						{canCreateAssembly(account) ? (
							<button
								type="button"
								disabled={busy}
								onClick={() => setCreateOpen(true)}
								className="qahal-quiet"
							>
								{t(createAssemblyLabel(kind))}
							</button>
						) : null}
					</aside>

					{selectedAssembly ? (
						<div className="qahal-divider" aria-hidden="true" />
					) : null}
					<section className="qahal-main">
						{selectedAssembly ? (
							<>
								<div className="space-y-1.5">
									<h2 className="qahal-title">{selectedAssembly.name}</h2>
									<p className="qahal-subtitle">
										{selectedAssembly.kind === "online"
											? t("assemblies.v2.onlineAssembly")
											: `${t("assemblies.v2.localAssembly")}${selectedAssembly.city ? ` · ${selectedAssembly.city}` : ""}`}
										{" · "}
										{t(assemblyMembershipLabel(selectedAssembly.member_state))}
									</p>
								</div>

								<div className="qahal-columns">
									<div>
										{selectedAssembly.member_state === "requested" ? (
											<>
												<div className="qahal-fact">
													<span className="qahal-fact-label">
														{t("assemblies.v2.facts.assembly")}
													</span>
													<span className="qahal-fact-value">
														{selectedAssembly.name}
													</span>
												</div>
												<div className="qahal-fact">
													<span className="qahal-fact-label">
														{t("assemblies.v2.facts.status")}
													</span>
													<span className="qahal-fact-value qahal-fact-value--warning">
														{t("assemblies.v2.facts.underReview")}
													</span>
												</div>
											</>
										) : null}

										{selectedAssembly.leader_name ? (
											<div className="qahal-fact">
												<span className="qahal-fact-label">
													{t("assemblies.v2.facts.leader")}
												</span>
												<span className="qahal-fact-value">
													{selectedAssembly.leader_name} ·{" "}
													{t("assemblies.v2.facts.verified")}
												</span>
											</div>
										) : null}

										{selectedAssembly.established_year ? (
											<div className="qahal-fact">
												<span className="qahal-fact-label">
													{t("assemblies.v2.facts.established")}
												</span>
												<span className="qahal-fact-value">
													{selectedAssembly.established_year}
												</span>
											</div>
										) : null}

										<div className="qahal-fact">
											<span className="qahal-fact-label">
												{t("assemblies.v2.facts.place")}
											</span>
											<span className="qahal-fact-value">
												{selectedAssembly.city || t("assemblies.kind.online")}
											</span>
										</div>

										<div className="qahal-fact">
											<span className="qahal-fact-label">
												{t("assemblies.v2.facts.members")}
											</span>
											<span className="qahal-fact-value">
												{t("assemblies.v2.facts.peopleCount", {
													count: selectedAssembly.member_count,
												})}
											</span>
										</div>

										{selectedAssembly.meeting_url ? (
											<div className="qahal-fact">
												<span className="qahal-fact-label">
													{t("assemblies.card.meetingLink")}
												</span>
												<a
													href={selectedAssembly.meeting_url}
													target="_blank"
													rel="noreferrer"
													className="qahal-fact-value qahal-fact-value--accent underline truncate max-w-[240px]"
												>
													{t("assemblies.card.meetingLink")}
												</a>
											</div>
										) : null}
									</div>

									<div className="space-y-4">
										{selectedAssembly.member_state === "requested" ? (
											<button
												type="button"
												disabled={busy}
												onClick={() => setLeaveTarget(selectedAssembly)}
												className="qahal-quiet"
											>
												{t("assemblies.v2.withdraw.action")}
											</button>
										) : selectedAssembly.member_state === "member" ? (
											<>
												{copyResult?.id === selectedAssembly.id &&
												!copyResult.copied ? (
													<p
														role="alert"
														className="text-sm text-[var(--destructive)]"
													>
														{t("assemblies.v2.detail.copyMeetingFailed")}
													</p>
												) : null}
												{selectedAssembly.meeting_url ? (
													<button
														type="button"
														disabled={busy}
														onClick={() =>
															void copyMeetingLink(selectedAssembly)
														}
														className="qahal-primary w-full"
													>
														{copyResult?.id === selectedAssembly.id &&
														copyResult.copied
															? t("assemblies.v2.detail.copiedMeetingLink")
															: t("assemblies.v2.detail.copyMeetingLink")}
													</button>
												) : null}
												{selectedAssembly.can_manage ? (
													<button
														type="button"
														disabled={busy}
														onClick={() =>
															void run(() => manage(selectedAssembly))
														}
														className="qahal-primary w-full"
													>
														{t("assemblies.mine.manage")}
													</button>
												) : (
													<button
														type="button"
														disabled={busy}
														onClick={() => setLeaveTarget(selectedAssembly)}
														className="qahal-quiet"
													>
														{t("assemblies.card.leave")}
													</button>
												)}
											</>
										) : (
											<>
												{canRequestAssembly(account, selectedAssembly) ? (
													<button
														type="button"
														disabled={busy}
														onClick={() =>
															void run(() => join(selectedAssembly))
														}
														className="qahal-primary w-full"
													>
														{t("assemblies.card.join")}
													</button>
												) : null}
												<div className="flex justify-center">
													<a
														href="/privacy"
														className="qahal-quiet !text-[14px]"
													>
														{t("assemblies.v2.detail.viewPrivacyPolicy")}
													</a>
												</div>
											</>
										)}
									</div>
								</div>
								<p className="qahal-caption">
									<LockKeyhole
										size={14}
										className="flex-none mt-0.5"
										aria-hidden="true"
									/>
									<span>
										{selectedAssembly.member_state === "member"
											? t("assemblies.v2.detail.memberLinkNote")
											: selectedAssembly.member_state === "requested"
												? t("assemblies.v2.detail.oneAssemblyNote")
												: t("assemblies.v2.detail.privateReviewNote")}
									</span>
								</p>
							</>
						) : null}
					</section>
				</div>

				{section === "mine" ? (
					<div className="pt-8 mt-6 border-t border-[var(--border)] space-y-6">
						{profile.experience === "leader" && !account.leader_verified ? (
							<details className="space-y-3">
								<summary className="cursor-pointer py-2 text-[15px] font-medium marker:text-[var(--accent)]">
									{t("assemblies.endorsements.title")}
								</summary>
								<p className="text-[14px] text-[var(--text-secondary)] mt-2">
									{t("assemblies.endorsements.intro")}
								</p>
								<div className="flex flex-wrap items-end gap-3 mt-2">
									<label className="block space-y-1">
										<span className="text-[13px] text-[var(--text-secondary)]">
											{t("assemblies.endorsements.findLabel")}
										</span>
										<span className="qahal-input-wrap">
											<Search size={16} aria-hidden="true" />
											<input
												aria-label={t("assemblies.endorsements.findLabel")}
												value={endorser}
												onChange={(e) => {
													setEndorser(e.target.value);
													setLeaders({ status: "closed" });
												}}
												className="qahal-input"
											/>
										</span>
									</label>
									<button
										type="button"
										disabled={busy || leaders.status === "loading"}
										onClick={() =>
											void loadList(setLeaders, () =>
												assembliesApi.leaders(endorser),
											)
										}
										className="qahal-primary"
									>
										{t("assemblies.endorsements.find")}
									</button>
								</div>
								{listFeedback(leaders, t("assemblies.endorsements.noLeaders"))}
								{leaders.status === "ready" &&
									leaders.items.map((leader) => (
										<div key={leader.id} className="mt-2">
											<button
												type="button"
												disabled={busy}
												onClick={() =>
													void run(async () => {
														await productApi.request("/endorsements", {
															method: "POST",
															body: { leader_id: leader.id },
														});
														setLeaders((current) => {
															if (current.status !== "ready") return current;
															const items = current.items.filter(
																(row) => row.id !== leader.id,
															);
															return items.length
																? { status: "ready", items }
																: { status: "closed" };
														});
													})
												}
												className="qahal-quiet"
											>
												{leader.name} · {leader.city || ""}
											</button>
										</div>
									))}
							</details>
						) : null}

						{canSeeEndorsements(account) ? (
							<section className="space-y-2">
								{disclosure(
									t("assemblies.endorsements.requests"),
									endorsements,
									setEndorsements,
									refreshEndorsements,
								)}
								{listFeedback(endorsements, t("assemblies.endorsements.empty"))}
								{endorsements.status === "ready" &&
									endorsements.items.map((item) => (
										<div key={item.id} className="qahal-fact">
											<span className="text-[14px]">
												{item.applicant_name} · {item.leader_name} ·{" "}
												{t(endorsementStateLabel(item.state))}
											</span>
											{item.can_decide ? (
												<span className="flex items-center gap-4">
													{(["accepted", "declined"] as const).map((state) => (
														<button
															key={state}
															type="button"
															disabled={busy}
															onClick={() =>
																void run(async () => {
																	await productApi.request(
																		`/endorsements/${item.id}`,
																		{
																			method: "PATCH",
																			body: { state },
																		},
																	);
																	await refreshEndorsements();
																	onAccount(
																		await productApi.request<Account>(
																			"/account",
																		),
																	);
																})
															}
															className="qahal-quiet"
														>
															{t(
																state === "accepted"
																	? "assemblies.endorsements.accept"
																	: "assemblies.endorsements.decline",
															)}
														</button>
													))}
												</span>
											) : null}
										</div>
									))}
							</section>
						) : null}
						<section className="space-y-2">
							{disclosure(
								t("assemblies.workspace.notifications"),
								notifications,
								setNotifications,
								() =>
									loadList(setNotifications, async () => {
										const result = await productApi.request<{
											notifications: AccountNotification[];
										}>("/account/notifications");
										return result.notifications;
									}),
							)}
							{listFeedback(
								notifications,
								t("assemblies.workspace.noNotifications"),
							)}
							{notifications.status === "ready" &&
								notifications.items.map((n) => (
									<div key={n.id} className="qahal-fact flex-wrap">
										<p className="flex items-center gap-2 text-sm">
											{n.read_at === null ? (
												<span
													role="img"
													aria-label={t("assemblies.workspace.unread")}
													className="size-2 shrink-0 rounded-full bg-[var(--accent)]"
												/>
											) : null}
											{t(notificationText(n.kind))}
										</p>
										<time
											dateTime={n.created_at}
											className="text-[13px] text-[var(--text-secondary)]"
										>
											{new Date(n.created_at).toLocaleDateString(language, {
												dateStyle: "medium",
											})}
										</time>
									</div>
								))}
						</section>
					</div>
				) : null}
				{leaveTarget ? (
					<div
						className="qahal-modal-backdrop"
						role="dialog"
						aria-modal="true"
						aria-labelledby="qahal-withdraw-title"
					>
						<div className="qahal-modal">
							<div className="flex items-center justify-between gap-3">
								<h3 id="qahal-withdraw-title" className="qahal-h2">
									{t(
										leavingMember
											? "assemblies.card.leave"
											: "assemblies.v2.withdraw.title",
									)}
								</h3>
								<button
									type="button"
									aria-label={t("assemblies.v2.close")}
									onClick={() => setLeaveTarget(null)}
									className="p-1 text-[var(--text-secondary)]"
								>
									<X size={20} aria-hidden="true" />
								</button>
							</div>
							<p className="text-[15px] leading-relaxed text-[var(--text-secondary)]">
								{t(
									leavingMember
										? "assemblies.v2.leave.body"
										: "assemblies.v2.withdraw.body",
									{
										name: leaveTarget.name,
									},
								)}
							</p>
							<div className="flex flex-col items-center gap-2">
								<button
									type="button"
									disabled={busy}
									onClick={() => void run(() => leave(leaveTarget))}
									className="qahal-primary qahal-primary--destructive w-full"
								>
									{t(
										leavingMember
											? "assemblies.v2.leave.confirm"
											: "assemblies.v2.withdraw.confirm",
									)}
								</button>
								<button
									type="button"
									disabled={busy}
									onClick={() => setLeaveTarget(null)}
									className="qahal-quiet"
								>
									{t("assemblies.v2.withdraw.cancel")}
								</button>
							</div>
						</div>
					</div>
				) : null}

				{createOpen ? (
					<div
						className="qahal-modal-backdrop"
						role="dialog"
						aria-modal="true"
						aria-labelledby="qahal-create-title"
					>
						<div className="qahal-modal">
							<div className="flex items-center justify-between gap-3">
								<h3 id="qahal-create-title" className="qahal-h2">
									{t("assemblies.creation.title")}
								</h3>
								<button
									type="button"
									aria-label={t("assemblies.v2.close")}
									onClick={() => setCreateOpen(false)}
									className="p-1 text-[var(--text-secondary)]"
								>
									<X size={20} aria-hidden="true" />
								</button>
							</div>
							<div className="qahal-tabs">
								<button
									type="button"
									onClick={() => setKind("in_person")}
									className={`qahal-tab ${kind === "in_person" ? "qahal-tab--active" : ""}`}
								>
									{t("assemblies.kind.in_person")}
								</button>
								<button
									type="button"
									onClick={() => setKind("online")}
									className={`qahal-tab ${kind === "online" ? "qahal-tab--active" : ""}`}
								>
									{t("assemblies.kind.online")}
								</button>
							</div>
							<label className="block space-y-1.5">
								<span className="text-[13px] text-[var(--text-secondary)]">
									{t("assemblies.creation.name")}
								</span>
								<span className="qahal-input-wrap">
									<Users size={16} aria-hidden="true" />
									<input
										aria-label={t("assemblies.creation.name")}
										value={creationName}
										onChange={(e) => setCreationName(e.target.value)}
										className="qahal-input"
									/>
								</span>
							</label>
							<label className="block space-y-1.5">
								<span className="text-[13px] text-[var(--text-secondary)]">
									{t("assemblies.v2.manage.establishedYear")}
								</span>
								<span className="qahal-input-wrap">
									<Calendar size={16} aria-hidden="true" />
									<input
										aria-label={t("assemblies.v2.manage.establishedYear")}
										type="number"
										placeholder="2019"
										value={creationYear}
										onChange={(e) => setCreationYear(e.target.value)}
										className="qahal-input"
									/>
								</span>
							</label>
							<label className="block space-y-1.5">
								<span className="text-[13px] text-[var(--text-secondary)]">
									{t("assemblies.card.meetingLink")}
								</span>
								<span className="qahal-input-wrap">
									<Link2 size={16} aria-hidden="true" />
									<input
										aria-label={t("assemblies.card.meetingLink")}
										value={creationMeeting}
										onChange={(e) => setCreationMeeting(e.target.value)}
										placeholder="https://"
										className="qahal-input"
									/>
								</span>
							</label>
							<p className="qahal-caption">
								<LockKeyhole size={14} aria-hidden="true" />
								<span>{t("assemblies.v2.create.privateLinksNote")}</span>
							</p>
							<button
								type="button"
								disabled={busy || !creationName.trim()}
								onClick={() =>
									void run(async () => {
										const yearNum = creationYear.trim()
											? Number.parseInt(creationYear.trim(), 10)
											: null;
										await productApi.request("/assemblies", {
											method: "POST",
											body: {
												name: creationName.trim(),
												kind,
												meeting_url: creationMeeting.trim(),
												...(yearNum ? { established_year: yearNum } : {}),
											},
										});
										setCreationName("");
										setCreationYear("");
										setCreationMeeting("");
										setCreateOpen(false);
										setSection("mine");
										onAccount(await productApi.request<Account>("/account"));
									})
								}
								className="qahal-primary w-full"
							>
								{t(createAssemblyLabel(kind))}
							</button>
						</div>
					</div>
				) : null}
			</>
		);
	}

	return (
		<div
			className={`mx-auto space-y-4 ${width}`}
			dir={isRTL ? "rtl" : "ltr"}
			aria-busy={busy || searching}
		>
			{error ? (
				<p role="alert" className="text-[14px] text-[var(--destructive)]">
					{t(error)}
				</p>
			) : null}
			{!onboarding && !managed ? (
				<>
					<h1 className="qahal-title">{t("tabs.assemblies")}</h1>
					<nav className="qahal-tabs" aria-label={t("tabs.assemblies")}>
						{assemblySections.map((id) => (
							<button
								key={id}
								type="button"
								aria-pressed={section === id}
								disabled={busy}
								onClick={() => {
									setError("");
									setSection(id);
								}}
								className={`qahal-tab ${section === id ? "qahal-tab--active" : ""}`}
							>
								{t(`assemblies.sections.${id}`)}
							</button>
						))}
					</nav>
				</>
			) : null}
			{body}
			{onboarding ? signOut : null}
		</div>
	);
}
