import { ChevronRight, Users } from "lucide-react";
import {
	assemblyMembershipLabel,
	canRequestAssembly,
} from "@davar/shared/assembliesPresentation";
import type {
	Account,
	Assembly,
	AssemblyPerson,
} from "@davar/shared/productContracts";
import { type AppLanguage, useTranslation } from "../../hooks/useTranslation";
import type { AssemblyButton } from "./types";
export function DiscoveryResults({
	account,
	assemblies,
	people,
	button,
	language,
	onJoin,
	onLeave,
	onManage,
}: {
	account: Account;
	assemblies: Assembly[];
	people: AssemblyPerson[];
	button: AssemblyButton;
	language: AppLanguage;
	onJoin: (assembly: Assembly) => Promise<void>;
	onLeave: (assembly: Assembly) => Promise<void>;
	onManage: (assembly: Assembly) => Promise<void>;
}) {
	const { t } = useTranslation(language);
	return (
		<>
			{assemblies.map((assembly) => (
				<section
					key={assembly.id}
					className="py-5 border-b border-[var(--neomorph-border)] space-y-3"
				>
					<div className="flex items-center gap-4">
						<Users size={28} />
						<div className="flex-1">
							<h2 className="text-[22px]">{assembly.name}</h2>
							<p className="text-sm">
								{assembly.city || t("assemblies.kind.online")} ·{" "}
								{t(assemblyMembershipLabel(assembly.member_state))}
								{assembly.distance_km !== null
									? ` · ${t("assemblies.discovery.distance", { distance: assembly.distance_km })}`
									: ""}
							</p>
						</div>
						<ChevronRight size={18} className="rtl:rotate-180" />
					</div>
					{assembly.meeting_url ? (
						<a href={assembly.meeting_url} target="_blank" rel="noreferrer">
							{t("assemblies.card.meetingLink")}
						</a>
					) : null}
					{canRequestAssembly(account, assembly)
						? button(t("assemblies.card.join"), () => onJoin(assembly))
						: !assembly.can_manage && assembly.member_state !== "not_member"
							? button(
									t(
										assembly.member_state === "requested"
											? "assemblies.card.cancelRequest"
											: "assemblies.card.leave",
									),
									() => onLeave(assembly),
								)
							: null}
					{assembly.can_manage
						? button(t("assemblies.mine.manage"), () => onManage(assembly))
						: null}
				</section>
			))}
			{people.map((person) => (
				<div key={person.id}>
					<p>
						{person.name} · {person.area}
					</p>
					{person.contact_url ? (
						<a href={person.contact_url}>{t("assemblies.discovery.contact")}</a>
					) : null}
				</div>
			))}
		</>
	);
}
