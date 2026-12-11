import {
	ChevronRight,
	Globe,
	MessageCircle,
	UserRound,
	Users,
} from "lucide-react";
import { assemblyMembershipLabel } from "@davar/shared/assembliesPresentation";
import type {
	Assembly,
	AssemblyPerson,
} from "@davar/shared/productContracts";
import { type AppLanguage, useTranslation } from "../../hooks/useTranslation";

export function DiscoveryResults({
	assemblies,
	people,
	selectedId,
	language,
	onSelect,
}: {
	assemblies: Assembly[];
	people: AssemblyPerson[];
	selectedId: string | null;
	language: AppLanguage;
	onSelect: (assembly: Assembly) => void;
}) {
	const { t } = useTranslation(language);
	return (
		<div className="space-y-4">
			{assemblies.length > 0 ? (
				<div>
					{assemblies.map((assembly) => {
						const isSelected = assembly.id === selectedId;
						const metaParts = [
							assembly.city || t("assemblies.kind.online"),
							t(assemblyMembershipLabel(assembly.member_state)),
						];
						if (assembly.distance_km !== null) {
							metaParts.push(
								t("assemblies.discovery.distance", {
									distance: assembly.distance_km,
								}),
							);
						}
						return (
							<button
								key={assembly.id}
								type="button"
								onClick={() => onSelect(assembly)}
								aria-current={isSelected ? "true" : undefined}
								className={`qahal-row ${isSelected ? "qahal-row--selected" : ""}`}
							>
								<span
									className="text-[var(--accent-deep)] flex-none"
									aria-hidden="true"
								>
									{assembly.kind === "online" ? (
										<Globe size={22} strokeWidth={1.75} />
									) : (
										<Users size={22} strokeWidth={1.75} />
									)}
								</span>
								<span className="min-w-0 flex-1">
									<span className="block qahal-row-title">{assembly.name}</span>
									<span className="block qahal-row-meta">
										{metaParts.join(" · ")}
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
			) : null}

			{people.length > 0 ? (
				<div className="space-y-1 pt-2">
					<p className="qahal-section-label">
						{t("assemblies.v2.peopleNearby")}
					</p>
					{people.map((person) => (
						<div key={person.id} className="qahal-row !cursor-default">
							<span
								className="text-[var(--accent-deep)] flex-none"
								aria-hidden="true"
							>
								<UserRound size={22} strokeWidth={1.75} />
							</span>
							<span className="min-w-0 flex-1">
								<span className="block qahal-row-title">{person.name}</span>
								<span className="block qahal-row-meta">{person.area}</span>
							</span>
							{person.contact_url ? (
								<a
									href={person.contact_url}
									className="qahal-quiet !text-[13px]"
								>
									<MessageCircle size={16} aria-hidden="true" />
									{t("assemblies.discovery.contact")}
								</a>
							) : null}
						</div>
					))}
				</div>
			) : null}
		</div>
	);
}
