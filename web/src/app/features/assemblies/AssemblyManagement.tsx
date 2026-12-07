import type {
	Assembly,
	MembershipRequest,
} from "@davar/shared/productContracts";
import { genderLabel } from "@davar/shared/assembliesPresentation";
import { type AppLanguage, useTranslation } from "../../hooks/useTranslation";
import type { AssemblyButton } from "./types";
export function AssemblyManagement({
	managed,
	members,
	assemblyName,
	setAssemblyName,
	meeting,
	setMeeting,
	button,
	language,
	onSave,
	onDecide,
}: {
	managed: Assembly;
	members: MembershipRequest[];
	assemblyName: string;
	setAssemblyName: (value: string) => void;
	meeting: string;
	setMeeting: (value: string) => void;
	button: AssemblyButton;
	language: AppLanguage;
	onSave: (name: string, meeting: string) => Promise<void>;
	onDecide: (memberId: string, decision: string) => Promise<void>;
}) {
	const { t } = useTranslation(language);
	return (
		<section className="space-y-3">
			<h2>{t("assemblies.management.title", { name: managed.name })}</h2>
			<label>
				{t("assemblies.management.name")}
				<input
					value={assemblyName}
					onChange={(e) => setAssemblyName(e.target.value)}
					className="block p-3 rounded-xl bg-[var(--neomorph-bg)]"
				/>
			</label>
			<label>
				{t("assemblies.card.meetingLink")}
				<input
					value={meeting}
					onChange={(e) => setMeeting(e.target.value)}
					className="block p-3 rounded-xl bg-[var(--neomorph-bg)]"
				/>
			</label>
			{button(
				t("assemblies.management.save"),
				() => onSave(assemblyName.trim(), meeting.trim()),
				!assemblyName.trim(),
			)}
			{members.map((member) => {
				const gender = genderLabel(member.user.gender);
				return (
					<div key={member.id} className="space-y-2">
						<p>
							{member.user.name} ·{" "}
							{t(
								member.state === "requested"
									? "assemblies.membership.requested"
									: "assemblies.membership.member",
							)}
							{member.user.age ? ` · ${member.user.age}` : ""}{" "}
							{gender ? t(gender) : ""}
						</p>
						{member.user.contact_url ? (
							<a href={member.user.contact_url}>
								{t("assemblies.management.contactForAdmission")}
							</a>
						) : null}
						{member.state === "requested"
							? ["accepted", "declined"].map((decision) => (
									<span key={decision}>
										{button(
											t(
												decision === "accepted"
													? "assemblies.management.accept"
													: "assemblies.management.decline",
											),
											() => onDecide(member.id, decision),
										)}
									</span>
								))
							: null}
					</div>
				);
			})}
		</section>
	);
}
