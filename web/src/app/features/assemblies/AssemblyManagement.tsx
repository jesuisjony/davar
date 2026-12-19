import { telegram } from "@davar/shared/telegram";
import {
	BadgeCheck,
	Calendar,
	ChevronLeft,
	ChevronRight,
	House,
	Inbox,
	Link2,
	MapPin,
	UserPlus,
	UserRound,
	Users,
	X,
} from "lucide-react";
import { useState } from "react";
import type {
	Assembly,
	MembershipRequest,
} from "@davar/shared/productContracts";
import { genderLabel } from "@davar/shared/assembliesPresentation";
import { type AppLanguage, useTranslation } from "../../hooks/useTranslation";

type ManageSection = "assembly" | "people" | "requests";

export function AssemblyManagement({
	managed,
	members,
	assemblyName,
	setAssemblyName,
	establishedYear,
	setEstablishedYear,
	meeting,
	setMeeting,
	busy,
	language,
	onBack,
	onSave,
	onDecide,
	onAddPerson,
}: {
	managed: Assembly;
	members: MembershipRequest[];
	assemblyName: string;
	setAssemblyName: (value: string) => void;
	establishedYear: string;
	setEstablishedYear: (value: string) => void;
	meeting: string;
	setMeeting: (value: string) => void;
	busy: boolean;
	language: AppLanguage;
	onBack: () => void;
	onSave: (
		name: string,
		meeting: string,
		established_year: number | null,
	) => Promise<void>;
	onDecide: (memberId: string, decision: string) => Promise<void>;
	onAddPerson: (
		username: string,
		onAdded: () => void,
		onError: (error: string) => void,
	) => Promise<void>;
}) {
	const { t } = useTranslation(language);
	const [section, setSection] = useState<ManageSection>("assembly");
	const [selectedRequestId, setSelectedRequestId] = useState<string | null>(
		null,
	);
	const [addOpen, setAddOpen] = useState(false);
	const [addError, setAddError] = useState("");
	const [username, setUsername] = useState("");
	const [addedNotice, setAddedNotice] = useState(false);

	const acceptedMembers = members.filter((m) => m.state === "member");
	const pendingRequests = members.filter((m) => m.state === "requested");
	const activeRequest =
		pendingRequests.find((m) => m.id === selectedRequestId) ?? null;
	const activeRequestGender = activeRequest
		? genderLabel(activeRequest.user.gender)
		: null;

	const kindSubtitle =
		managed.kind === "online"
			? t("assemblies.v2.onlineAssembly")
			: `${t("assemblies.v2.localAssembly")}${managed.city ? ` · ${managed.city}` : ""}`;

	function parseEstablishedYear(): number | null {
		const trimmed = establishedYear.trim();
		if (!trimmed) return null;
		const parsed = Number.parseInt(trimmed, 10);
		return Number.isFinite(parsed) ? parsed : null;
	}

	async function submitAddPerson() {
		const handle = username.trim();
		if (!handle) return;
		setAddError("");
		await onAddPerson(
			handle,
			() => {
				setUsername("");
				setAddOpen(false);
				setAddedNotice(true);
			},
			setAddError,
		);
	}

	return (
		<section className="qahal-desk qahal-desk--manage">
			<aside className="qahal-rail">
				<button type="button" onClick={onBack} className="qahal-back">
					<ChevronLeft
						size={18}
						className="rtl:rotate-180"
						aria-hidden="true"
					/>
					{t("tabs.assemblies")}
				</button>
				<div className="space-y-1">
					<h1 className="qahal-title">{t("assemblies.v2.manage.heading")}</h1>
					<p className="qahal-subtitle">{managed.name}</p>
				</div>
				<nav
					className="space-y-1"
					aria-label={t("assemblies.v2.manage.heading")}
				>
					<button
						type="button"
						onClick={() => setSection("assembly")}
						className={`qahal-menu-item ${section === "assembly" ? "qahal-menu-item--active" : ""}`}
					>
						<House
							size={18}
							className={
								section === "assembly"
									? "text-[var(--accent-deep)]"
									: "text-[var(--text-secondary)]"
							}
							aria-hidden="true"
						/>
						<span className="flex-1">
							{t("assemblies.v2.manage.assemblyTab")}
						</span>
					</button>
					<button
						type="button"
						onClick={() => setSection("people")}
						className={`qahal-menu-item ${section === "people" ? "qahal-menu-item--active" : ""}`}
					>
						<Users
							size={18}
							className={
								section === "people"
									? "text-[var(--accent-deep)]"
									: "text-[var(--text-secondary)]"
							}
							aria-hidden="true"
						/>
						<span className="flex-1">
							{t("assemblies.v2.manage.peopleTab")}
						</span>
					</button>
					<button
						type="button"
						onClick={() => {
							setSection("requests");
							setSelectedRequestId(null);
						}}
						className={`qahal-menu-item ${section === "requests" ? "qahal-menu-item--active" : ""}`}
					>
						<Inbox
							size={18}
							className={
								section === "requests"
									? "text-[var(--accent-deep)]"
									: "text-[var(--text-secondary)]"
							}
							aria-hidden="true"
						/>
						<span className="flex-1">
							{t("assemblies.v2.manage.requestsTab")}
						</span>
						{pendingRequests.length > 0 ? (
							<span className="text-[13px] font-semibold text-[var(--accent-deep)]">
								{pendingRequests.length}
							</span>
						) : null}
					</button>
				</nav>
			</aside>

			<div className="qahal-divider" aria-hidden="true" />

			<div className="qahal-main">
				{section === "assembly" ? (
					<>
						<div className="flex flex-wrap items-center justify-between gap-4">
							<div className="space-y-1">
								<h2 className="qahal-title">
									{t("assemblies.management.title", { name: managed.name })}
								</h2>
								<p className="qahal-subtitle">{kindSubtitle}</p>
							</div>
							<button
								type="button"
								disabled={busy || !assemblyName.trim()}
								onClick={() =>
									void onSave(
										assemblyName.trim(),
										meeting.trim(),
										parseEstablishedYear(),
									)
								}
								className="qahal-primary min-w-[180px]"
							>
								{t("assemblies.v2.manage.saveChanges")}
							</button>
						</div>

						<div className="qahal-columns qahal-columns--equal">
							<div className="space-y-4">
								<p className="qahal-section-label">
									{t("assemblies.v2.manage.identity")}
								</p>
								<label className="block space-y-1.5">
									<span className="text-[13px] text-[var(--text-secondary)]">
										{t("assemblies.management.name")}
									</span>
									<span className="qahal-input-wrap">
										<Users size={16} aria-hidden="true" />
										<input
											aria-label={t("assemblies.management.name")}
											value={assemblyName}
											onChange={(e) => setAssemblyName(e.target.value)}
											className="qahal-input"
										/>
									</span>
								</label>
								{managed.city ? (
									<div className="qahal-input-wrap opacity-80">
										<MapPin size={16} aria-hidden="true" />
										<span className="text-[14px] text-[var(--text-primary)]">
											{managed.city}
										</span>
									</div>
								) : null}
								<label className="block space-y-1.5">
									<span className="text-[13px] text-[var(--text-secondary)]">
										{t("assemblies.v2.manage.establishedYear")}
									</span>
									<span className="qahal-input-wrap">
										<Calendar size={16} aria-hidden="true" />
										<input
											aria-label={t("assemblies.v2.manage.establishedYear")}
											type="number"
											min={1800}
											max={new Date().getUTCFullYear()}
											placeholder="2019"
											value={establishedYear}
											onChange={(e) => setEstablishedYear(e.target.value)}
											className="qahal-input"
										/>
									</span>
								</label>
							</div>

							<div className="space-y-4">
								<p className="qahal-section-label">
									{t("assemblies.v2.manage.membership")}
								</p>
								<div>
									<div className="qahal-fact">
										<span className="qahal-fact-label">
											{t("assemblies.v2.facts.acceptedMembers")}
										</span>
										<span className="qahal-fact-value">
											{managed.member_count}
										</span>
									</div>
								</div>
								<button
									type="button"
									onClick={() => setSection("people")}
									className="qahal-quiet"
								>
									{t("assemblies.v2.manage.managePeople")}
								</button>
							</div>
						</div>

						<div className="qahal-columns qahal-columns--equal">
							<div className="space-y-4">
								<p className="qahal-section-label">
									{t("assemblies.v2.manage.gathering")}
								</p>
								<label className="block space-y-1.5">
									<span className="text-[13px] text-[var(--text-secondary)]">
										{t("assemblies.card.meetingLink")}
									</span>
									<span className="qahal-input-wrap">
										<Link2 size={16} aria-hidden="true" />
										<input
											aria-label={t("assemblies.card.meetingLink")}
											value={meeting}
											onChange={(e) => setMeeting(e.target.value)}
											placeholder="https://"
											className="qahal-input"
										/>
									</span>
								</label>
								<div className="qahal-fact">
									<span className="qahal-fact-label">
										{t("assemblies.card.meetingLink")}
									</span>
									<span className="qahal-fact-value">
										{t("assemblies.v2.facts.membersOnly")}
									</span>
								</div>
							</div>

							<div className="space-y-4">
								<p className="qahal-section-label">
									{t("assemblies.v2.manage.visibility")}
								</p>
								<p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">
									{t("assemblies.v2.detail.privateMeetingNote")}
								</p>
							</div>
						</div>
					</>
				) : section === "people" ? (
					<div className="space-y-4">
						<h2 className="qahal-title">
							{t("assemblies.v2.manage.peopleTab")}
						</h2>
						{addedNotice ? (
							<p
								role="status"
								className="text-[13px] text-[var(--accent-deep)]"
							>
								{t("assemblies.v2.manage.personAdded")}
							</p>
						) : null}
						<div>
							{acceptedMembers.map((member) => {
								const isLeader = member.is_leader;
								return (
									<div key={member.id} className="qahal-row !cursor-default">
										<UserRound
											size={22}
											className="text-[var(--accent-deep)] flex-none"
											aria-hidden="true"
										/>
										<span className="min-w-0 flex-1">
											<span className="block qahal-row-title">
												{member.user.name}
											</span>
											<span className="block qahal-row-meta">
												{isLeader
													? `${t("assemblies.v2.facts.leader")} · ${t("assemblies.v2.facts.verified")}`
													: t("assemblies.membership.member")}
											</span>
										</span>
										{isLeader ? (
											<BadgeCheck
												size={18}
												className="text-[var(--accent-deep)] flex-none"
												aria-hidden="true"
											/>
										) : null}
									</div>
								);
							})}
						</div>
						<button
							type="button"
							disabled={busy}
							onClick={() => {
								setAddedNotice(false);
								setAddError("");
								setAddOpen(true);
							}}
							className="qahal-quiet"
						>
							{t("assemblies.v2.manage.addPerson")}
						</button>
					</div>
				) : activeRequest ? (
					<div className="space-y-6">
						<button
							type="button"
							onClick={() => setSelectedRequestId(null)}
							className="qahal-back"
						>
							<ChevronLeft
								size={18}
								className="rtl:rotate-180"
								aria-hidden="true"
							/>
							{t("assemblies.v2.manage.requestsTab")}
						</button>
						<div className="space-y-1">
							<h2 className="qahal-title">{activeRequest.user.name}</h2>
							<p className="qahal-subtitle">
								{t("assemblies.v2.manage.requestedToJoin", {
									name: managed.name,
								})}
							</p>
						</div>
						<div>
							{activeRequestGender ? (
								<div className="qahal-fact">
									<span className="qahal-fact-label">
										{t("assemblies.v2.facts.sex")}
									</span>
									<span className="qahal-fact-value">
										{t(activeRequestGender)}
									</span>
								</div>
							) : null}
							{activeRequest.user.age !== null &&
							activeRequest.user.age !== undefined ? (
								<div className="qahal-fact">
									<span className="qahal-fact-label">
										{t("assemblies.v2.facts.age")}
									</span>
									<span className="qahal-fact-value">
										{activeRequest.user.age}
									</span>
								</div>
							) : null}
							{telegram.enabled && activeRequest.user.contact_url ? (
								<div className="qahal-fact">
									<span className="qahal-fact-label">
										{t("assemblies.v2.facts.contact")}
									</span>
									<a
										href={activeRequest.user.contact_url}
										className="qahal-fact-value qahal-fact-value--accent underline"
									>
										{t("assemblies.management.contactForAdmission")}
									</a>
								</div>
							) : null}
						</div>
						<div className="flex flex-wrap items-center gap-6">
							<button
								type="button"
								disabled={busy}
								onClick={() =>
									void onDecide(activeRequest.id, "accepted").then(() =>
										setSelectedRequestId(null),
									)
								}
								className="qahal-primary min-w-[160px]"
							>
								{t("assemblies.management.accept")}
							</button>
							<button
								type="button"
								disabled={busy}
								onClick={() =>
									void onDecide(activeRequest.id, "declined").then(() =>
										setSelectedRequestId(null),
									)
								}
								className="qahal-quiet"
							>
								{t("assemblies.management.decline")}
							</button>
						</div>
					</div>
				) : (
					<div className="space-y-4">
						<h2 className="qahal-title">
							{t("assemblies.v2.manage.requestsTab")}
						</h2>
						{pendingRequests.length === 0 ? (
							<p className="qahal-subtitle">
								{t("assemblies.v2.manage.noRequests")}
							</p>
						) : (
							<div>
								{pendingRequests.map((member) => {
									const memberGender = genderLabel(member.user.gender);
									return (
										<button
											key={member.id}
											type="button"
											onClick={() => setSelectedRequestId(member.id)}
											className="qahal-row"
										>
											<UserRound
												size={22}
												className="text-[var(--accent-deep)] flex-none"
												aria-hidden="true"
											/>
											<span className="min-w-0 flex-1">
												<span className="block qahal-row-title">
													{member.user.name}
												</span>
												<span className="block qahal-row-meta">
													{[
														member.user.age
															? t("assemblies.management.age", {
																	age: member.user.age,
																})
															: null,
														memberGender ? t(memberGender) : null,
													]
														.filter(Boolean)
														.join(" · ") ||
														t("assemblies.membership.requested")}
												</span>
											</span>
											<ChevronRight
												size={16}
												className="text-[var(--text-secondary)] flex-none rtl:rotate-180"
												aria-hidden="true"
											/>
										</button>
									);
								})}
							</div>
						)}
					</div>
				)}
			</div>

			{addOpen ? (
				<div
					className="qahal-modal-backdrop"
					role="dialog"
					aria-modal="true"
					aria-labelledby="qahal-add-person-title"
				>
					<div className="qahal-modal">
						<div className="flex items-center justify-between gap-3">
							<h3 id="qahal-add-person-title" className="qahal-h2">
								{t("assemblies.v2.manage.addPerson")}
							</h3>
							<button
								type="button"
								aria-label={t("assemblies.v2.close")}
								onClick={() => setAddOpen(false)}
								className="p-1 text-[var(--text-secondary)]"
							>
								<X size={20} aria-hidden="true" />
							</button>
						</div>
						<label className="block space-y-2">
							<span className="text-[13px] text-[var(--text-secondary)]">
								{t("assemblies.v2.manage.username")}
							</span>
							<span className="qahal-input-wrap">
								<UserPlus size={16} aria-hidden="true" />
								<input
									aria-label={t("assemblies.v2.manage.username")}
									value={username}
									onChange={(e) => setUsername(e.target.value)}
									placeholder="@"
									className="qahal-input"
								/>
							</span>
						</label>
						<p className="text-[13px] text-[var(--text-secondary)]">
							{t("assemblies.v2.manage.addPersonHint", { name: managed.name })}
						</p>
						{addError ? (
							<p role="alert" className="text-sm text-red-700">
								{t(addError)}
							</p>
						) : null}
						<button
							type="button"
							disabled={busy || !username.trim()}
							onClick={() => void submitAddPerson()}
							className="qahal-primary w-full"
						>
							{t("assemblies.v2.manage.addPerson")}
						</button>
					</div>
				</div>
			) : null}
		</section>
	);
}
