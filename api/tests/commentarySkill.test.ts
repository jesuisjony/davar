import { expect, test } from "bun:test";
import { commentarySkill, skillPath } from "../src/jobs/build-commentary-skill.js";

test("Davar commentary skill matches the grounding rules (regenerate with bun run build:skill)", async () => {
	expect(await Bun.file(skillPath).text()).toBe(commentarySkill);
});
