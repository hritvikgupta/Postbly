import fs from 'fs';
import path from 'path';
import type { BrandProfile } from '../../src/types/brand';
import { listSkills } from '../contentPlan';
import type { creditStatus } from '../credits';

/**
 * The editor agent's system prompt. server/prompts/main-prompt.md holds its operating instructions in
 * named <instructions> blocks (role, context it receives, the brand and its site, skills, making posts,
 * making a video, the content plan, credits, must-know, never-guess, judgment); the skill resolver — one line per
 * social skill with what it is for — follows it. The pipeline's own prompts are elsewhere and unchanged.
 */
const MAIN_PROMPT = path.resolve('server', 'prompts', 'main-prompt.md');

// today's date where the person is (the server's local date), with its weekday
const today = () => {
  const d = new Date();
  return `${d.toLocaleDateString('en-US', { weekday: 'long' })} ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function mainPrompt(brand: BrandProfile, domain: string, credits: ReturnType<typeof creditStatus>): string {
  const body = fs
    .readFileSync(MAIN_PROMPT, 'utf8')
    .trim()
    .replaceAll('{{brand}}', brand.brandName)
    .replaceAll('{{domain}}', domain)
    .replaceAll('{{today}}', today())
    .replaceAll(
      '{{credits}}',
      `${credits.left} credits left of the ${credits.plan} plan's ${credits.monthlyCredits} for this month${credits.heldForVideosInTheMaking ? ` (another ${credits.heldForVideosInTheMaking} are held for videos being made)` : ''}; they renew on ${credits.renews}`
    );
  const resolver = listSkills()
    .map((k) => `- ${k.name}: ${k.description}`)
    .join('\n');
  return `${body}\n\n<instructions name="skill-resolver">\nYour skills, each with the requests it handles. Open a matching skill with read_skill before doing the work.\n\n${resolver}\n</instructions>`;
}
