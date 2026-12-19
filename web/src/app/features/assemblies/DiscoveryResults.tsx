import { telegram } from "@davar/shared/telegram";
import {
	ChevronRight,
	Globe,
	MessageCircle,
	UserRound,
	Users,
} from "lucide-react";
import {
	assemblyDistanceBand,
	assemblyMembershipLabel,
} from "@davar/shared/assembliesPresentation";
import type { Assembly, AssemblyPerson } from "@davar/shared/productContracts";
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
	if (!assemblies.length && !people.length) return null;
	return (
		<div className="space-y-4">
			{assemblies.length > 0 ? (
				<div className="space-y-3">
					{assemblies.map((assembly) => {
						const isSelected = assembly.id === selectedId;
						const membership = t(
							assemblyMembershipLabel(assembly.member_state),
						);
						const location = assembly.city || t("assemblies.kind.online");
						const detail =
							assembly.distance_km === null
								? membership
								: t(assemblyDistanceBand(assembly.distance_km));
						return (
							<button
								key={assembly.id}
								type="button"
								onClick={() => onSelect(assembly)}
								aria-current={isSelected ? "true" : undefined}
								className="qahal-row qahal-card"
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
										{location} · {detail}
									</span>
									{assembly.distance_km !== null ? (
										<span className="block qahal-row-meta">{membership}</span>
									) : null}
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
				<div className="space-y-3 pt-2">
					<p className="qahal-section-label">
						{t("assemblies.v2.peopleNearby")}
					</p>
					{people.map((person) => (
						<div
							key={person.id}
							className="qahal-row qahal-card !cursor-default"
						>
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
							{telegram.enabled && person.contact_url ? (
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
