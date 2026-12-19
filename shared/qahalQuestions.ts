import type { Account } from "./productContracts";

export function qahalQuestionKey(id: string) {
	return `assemblies.qahal.questions.${id}`;
}

const STARTING_QUESTIONS = ["1", "3"] as const;
const EXPERIENCED_QUESTIONS = ["1", "2", "3", "4", "5", "6", "7"] as const;
export function qahalQuestionIds(
	experience: string | undefined,
): readonly string[] {
	return experience === "starting" ? STARTING_QUESTIONS : EXPERIENCED_QUESTIONS;
}

type Profile = Account["profile"];

export function qahalOnboardingStep(profile: Profile, cursor?: number) {
	const questions = qahalQuestionIds(profile.experience);
	const steps = [
		"experience",
		...questions.map(() => "questions" as const),
		"name",
		"city",
		"visibility",
	] as const;
	const pending = steps.findIndex((step, index) => {
		switch (step) {
			case "experience": return !profile.experience;
			case "questions": return profile.answers?.[questions[index - 1]] === undefined;
			case "name": return !profile.gender;
			case "city": return !profile.city;
			case "visibility": return true;
		}
	});
	const index = Math.min(cursor ?? pending, pending);
	const step = steps[index];
	const next = step === "questions" ? questions[index - 1] : undefined;
	const forward = step === "name" && !profile.city ? undefined : index + 1;
	return { step, next, questions, index, forward };
}

export function qahalPathUpdate(profile: Profile, experience: NonNullable<Profile["experience"]>) {
	return {
		profile: {
			experience,
			answers: profile.experience === experience ? profile.answers : {},
		},
	};
}
