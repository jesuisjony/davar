import { DiscoveryResults } from "./DiscoveryResults";
import { AssemblyManagement } from "./AssemblyManagement";
import { AssemblyOnboarding } from "./Onboarding";
import { createAssembliesClient } from "@davar/shared/assembliesClient";
import type {
	Account,
	Assembly,
	MembershipRequest,
	AssemblyPerson,
	AssemblyLeader,
	Endorsement,
	AccountNotification,
} from "@davar/shared/productContracts";
import {
	assembliesErrorMessage,
	canCreateAssembly,
	canSeeEndorsements,
	createAssemblyLabel,
	endorsementStateLabel,
	hasAssemblyLocation,
	notificationText,
	type PinnedAssemblies,
	unpinnedAssemblies,
} from "@davar/shared/assembliesPresentation";
import { qahalOnboardingStep } from "@davar/shared/qahalQuestions";
import {
	type ReactNode,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";
import { productApi } from "../../services/productApi";
import { CityChooser } from "../../components/CityChooser";
import { type AppLanguage, useTranslation } from "../../hooks/useTranslation";

const assembliesApi = createAssembliesClient(productApi);

export function AssembliesWorkspace({
	account,
	onAccount,
	language,
}: {
	account: Account;
	onAccount: (a: Account) => void;
	language: AppLanguage;
}) {
	const { t, isRTL } = useTranslation(language);
	const searchVersion = useRef(0);
	const actionPending = useRef(false);
	const [searched, setSearched] = useState(false);
	const [searching, setSearching] = useState(false);
	const [creationName, setCreationName] = useState("");
	const [creationMeeting, setCreationMeeting] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const [kind, setKind] = useState<"in_person" | "online">(
		account.profile.city ? "in_person" : "online",
	);
	const [radius, setRadius] = useState("25");
	const [assemblies, setAssemblies] = useState<Assembly[]>([]);
	const [people, setPeople] = useState<AssemblyPerson[]>([]);
	const [managed, setManaged] = useState<Assembly | null>(null);
	const [members, setMembers] = useState<MembershipRequest[]>([]);
	const [assemblyName, setAssemblyName] = useState("");
	const [meeting, setMeeting] = useState("");
	const [endorser, setEndorser] = useState("");
	const [leaders, setLeaders] = useState<AssemblyLeader[]>([]);
	const [endorsements, setEndorsements] = useState<Endorsement[]>([]);
	const [notifications, setNotifications] = useState<AccountNotification[]>([]);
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
			className="rounded-2xl px-5 py-3 border border-[var(--neomorph-border)] bg-[var(--neomorph-bg)] disabled:opacity-50"
		>
			{label}
		</button>
	);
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
	const discovered = unpinnedAssemblies(account, assemblies);
	useEffect(() => {
		if (account.onboarding_complete && (kind === "online" || hasLocation))
			void search();
		return () => {
			searchVersion.current++;
		};
	}, [account.onboarding_complete, kind, hasLocation, search]);
	useEffect(() => {
		void assembliesApi.pinned(account, setPinned);
	}, [account]);
	async function join(assembly: Assembly) {
		await productApi.request(`/assemblies/${assembly.id}/join`, {
			method: "POST",
		});
		await search();
		onAccount(await productApi.request<Account>("/account"));
	}
	async function leave(assembly: Assembly) {
		await productApi.request(`/assemblies/${assembly.id}/leave`, {
			method: "DELETE",
		});
		await search();
		onAccount(await productApi.request<Account>("/account"));
	}
	async function manage(assembly: Assembly) {
		const result = await assembliesApi.members(assembly.id);
		setManaged(assembly);
		setAssemblyName(assembly.name);
		setMeeting(assembly.meeting_url || "");
		setMembers(result);
	}
	const profile = account.profile;
	const city = (
		<CityChooser
			authenticated
			onChoose={async (city) => {
				await productApi.request("/account/city", {
					method: "PATCH",
					body: { selection: city.selection },
				});
				onAccount(await productApi.request<Account>("/account"));
			}}
		/>
	);
	const onboardingStep = qahalOnboardingStep(account);
	let body: ReactNode = null;
	if (onboardingStep)
		body = (
			<AssemblyOnboarding
				step={onboardingStep}
				account={account}
				busy={busy}
				run={run}
				save={save}
				city={city}
				button={button}
				language={language}
			/>
		);
	else
		body = (
			<>
				<section className="space-y-3">
					<h2 className="text-sm text-[var(--text-secondary)]">
						{t("assemblies.mine.title")}
					</h2>
					{pinned.status === "loading" ? (
						<p role="status">{t("assemblies.mine.loading")}</p>
					) : null}
					{pinned.status === "error" ? (
						<>
							<p role="alert">{t(pinned.message)}</p>
							{button(t("common.retry"), () =>
								assembliesApi.pinned(account, setPinned),
							)}
						</>
					) : null}
					{pinned.status === "ready" && !pinned.assemblies.length ? (
						<p className="text-sm text-[var(--text-secondary)]">
							{t("assemblies.mine.empty")}
						</p>
					) : null}
					{pinned.status === "ready" ? (
						<DiscoveryResults
							account={account}
							assemblies={pinned.assemblies}
							people={[]}
							button={button}
							language={language}
							onManage={manage}
							onJoin={join}
							onLeave={leave}
						/>
					) : null}
				</section>
				<div className="flex gap-3 justify-center">
					<button
						type="button"
						aria-pressed={kind === "in_person"}
						disabled={busy}
						onClick={() => {
							setKind("in_person");
							setManaged(null);
						}}
						className={`rounded-full px-5 py-2 ${kind === "in_person" ? "bg-[var(--accent-glow)]" : ""}`}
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
						className={`rounded-full px-5 py-2 ${kind === "online" ? "bg-[var(--accent-glow)]" : ""}`}
					>
						{t("assemblies.kind.online")}
					</button>
				</div>
				{kind === "in_person" ? (
					<>
						<p>
							{t("assemblies.discovery.approximateArea", {
								city: profile.city ?? "",
							})}
						</p>
						<details>
							<summary>{t("assemblies.discovery.changeCity")}</summary>
							{city}
						</details>
						<label>
							{t("assemblies.discovery.radius")}
							<select
								value={radius}
								onChange={(e) => setRadius(e.target.value)}
							>
								{[10, 25, 50, 100].map((r) => (
									<option key={r} value={r}>
										{t("assemblies.discovery.distance", { distance: r })}
									</option>
								))}
							</select>
						</label>
					</>
				) : null}
				{button(
					t("assemblies.discovery.find"),
					search,
					searching || (kind === "in_person" && !hasAssemblyLocation(profile)),
				)}
				{searching ? (
					<p role="status">{t("assemblies.discovery.loading")}</p>
				) : null}
				{searched && !discovered.length ? (
					<p role="status">{t("assemblies.discovery.empty")}</p>
				) : null}
				{kind === "in_person" && !hasAssemblyLocation(profile) ? (
					<p>{t("assemblies.discovery.cityRequired")}</p>
				) : null}
				{profile.experience === "starting" ? (
					<p>{t("assemblies.discovery.startingNotice")}</p>
				) : null}
				<DiscoveryResults
					account={account}
					assemblies={discovered}
					people={people}
					button={button}
					language={language}
					onManage={manage}
					onJoin={join}
					onLeave={leave}
				/>
				{managed ? (
					<AssemblyManagement
						managed={managed}
						members={members}
						assemblyName={assemblyName}
						setAssemblyName={setAssemblyName}
						meeting={meeting}
						setMeeting={setMeeting}
						button={button}
						language={language}
						onSave={async (name, meeting_url) => {
							const updated = await productApi.request<Assembly>(
								`/assemblies/${managed.id}`,
								{ method: "PATCH", body: { name, meeting_url } },
							);
							setManaged(updated);
							await search();
							await assembliesApi.pinned(account, setPinned);
						}}
						onDecide={async (memberId, decision) => {
							await productApi.request(
								`/assemblies/${managed.id}/memberships/${memberId}/decision`,
								{ method: "POST", body: { decision } },
							);
							await manage(managed);
							await search();
							await assembliesApi.pinned(account, setPinned);
						}}
					/>
				) : null}
				{canCreateAssembly(account) ? (
					<details>
						<summary>{t("assemblies.creation.title")}</summary>
						<label>
							{t("assemblies.creation.name")}
							<input
								value={creationName}
								onChange={(e) => setCreationName(e.target.value)}
								className="block p-3 rounded-xl bg-[var(--neomorph-bg)]"
							/>
						</label>
						<label>
							{t("assemblies.card.meetingLink")}
							<input
								value={creationMeeting}
								onChange={(e) => setCreationMeeting(e.target.value)}
								className="block p-3 rounded-xl bg-[var(--neomorph-bg)]"
							/>
						</label>
						{button(
							t(createAssemblyLabel(kind)),
							async () => {
								await productApi.request("/assemblies", {
									method: "POST",
									body: {
										name: creationName.trim(),
										kind,
										meeting_url: creationMeeting.trim(),
									},
								});
								setCreationName("");
								setCreationMeeting("");
								onAccount(await productApi.request<Account>("/account"));
								await search();
							},
							!creationName.trim(),
						)}
					</details>
				) : null}
				{profile.experience === "leader" && !account.leader_verified ? (
					<details>
						<summary>{t("assemblies.endorsements.title")}</summary>
						<p>{t("assemblies.endorsements.intro")}</p>
						<label>
							{t("assemblies.endorsements.findLabel")}
							<input
								value={endorser}
								onChange={(e) => setEndorser(e.target.value)}
								className="block p-3 rounded-xl bg-[var(--neomorph-bg)]"
							/>
						</label>
						{button(t("assemblies.endorsements.find"), async () =>
							setLeaders(await assembliesApi.leaders(endorser)),
						)}
						{leaders.map((leader) => (
							<div key={leader.id}>
								{button(`${leader.name} · ${leader.city || ""}`, async () => {
									await productApi.request("/endorsements", {
										method: "POST",
										body: { leader_id: leader.id },
									});
									setLeaders((rows) =>
										rows.filter((row) => row.id !== leader.id),
									);
								})}
							</div>
						))}
					</details>
				) : null}
				{canSeeEndorsements(account)
					? button(t("assemblies.endorsements.requests"), async () =>
							setEndorsements(
								(
									await productApi.request<{ endorsements: Endorsement[] }>(
										"/endorsements",
									)
								).endorsements,
							),
						)
					: null}
				{endorsements.map((item) => (
					<div key={item.id}>
						<p>
							{item.applicant_name} · {item.leader_name} ·{" "}
							{t(endorsementStateLabel(item.state))}
						</p>
						{item.can_decide
							? ["accepted", "declined"].map((state) => (
									<span key={state}>
										{button(
											t(
												state === "accepted"
													? "assemblies.endorsements.accept"
													: "assemblies.endorsements.decline",
											),
											async () => {
												await productApi.request(`/endorsements/${item.id}`, {
													method: "PATCH",
													body: { state },
												});
												setEndorsements(
													(
														await productApi.request<{
															endorsements: Endorsement[];
														}>("/endorsements")
													).endorsements,
												);
												onAccount(
													await productApi.request<Account>("/account"),
												);
											},
										)}
									</span>
								))
							: null}
					</div>
				))}
				<label className="block">
					<input
						type="checkbox"
						disabled={busy}
						checked={account.discoverable}
						onChange={(e) =>
							void run(() => save({ discoverable: e.target.checked }))
						}
					/>{" "}
					{t("assemblies.workspace.visibleNearby")}
				</label>
				<label className="block">
					<input
						type="checkbox"
						checked={account.contact_visible}
						disabled={busy || !account.providers.includes("telegram")}
						onChange={(e) =>
							void run(() => save({ contact_visible: e.target.checked }))
						}
					/>{" "}
					{t("assemblies.workspace.shareContact")}
				</label>
				<label className="block">
					<input
						type="checkbox"
						disabled={busy}
						checked={account.settings.telegram_notifications === true}
						onChange={(e) => {
							const enabled = e.target.checked;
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
										return_uri: window.location.origin + window.location.pathname,
										link: true,
										notification_consent: true,
									},
								});
								window.location.assign(result.authorization_url);
							});
						}}
					/>{" "}
					{t("assemblies.workspace.telegramNotifications")}
				</label>
				{button(t("assemblies.workspace.notifications"), async () =>
					setNotifications(
						(
							await productApi.request<{ notifications: typeof notifications }>(
								"/account/notifications",
							)
						).notifications,
					),
				)}
				{notifications.map((n) => (
					<p key={n.id}>{t(notificationText(n.kind))}</p>
				))}
			</>
		);
	return (
		<div
			className="space-y-5"
			dir={isRTL ? "rtl" : "ltr"}
			aria-busy={busy || searching}
		>
			{error ? <p role="alert">{t(error)}</p> : null}
			{body}
		</div>
	);
}
