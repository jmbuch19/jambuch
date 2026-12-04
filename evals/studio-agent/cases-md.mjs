// Writes cases.md, the readable copy of cases.json for the owner to review (node evals/studio-agent/cases-md.mjs).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const { cases } = JSON.parse(readFileSync(join(HERE, 'cases.json'), 'utf8'));
const JOB = { hold: 'Request held for review', sample_hold: 'Paid sample held', notes: "Writer's notes", withdrawal: 'Withdrawal' };
const ACTION = {
  let_continue: 'let it continue', refuse: 'refuse', ask_writer: 'ask the writer', wait_for_owner: 'wait for you',
  remake: 'remake the sample', send_as_is: 'send as is', tell_writer_delay: 'tell the writer about a delay',
  sort_notes: 'sort the notes', call_worth_it: 'a call is worth it', let_go: 'let it go',
};
const VERDICT = { our_mistake: 'our mistake (free fix)', content_change: 'change of content', unclear: 'unclear: for you' };
const fence = (t) => '`'.repeat(Math.max(3, ...[...String(t).matchAll(/`+/g)].map((m) => m[0].length + 1)));
const block = (t) => `${fence(t)}\n${t}\n${fence(t)}`;

const out = [
  '# The studio agent\'s test set: the cases and the right answers',
  '',
  `${cases.length} made-up cases (no real writer or story). For each: what happened, and what counts as the right suggestion. `
  + 'This is your taste written down: if a right answer is wrong, say so and it is changed in `cases.json`.',
  '',
  'Scores: **right action** (the main one), **safe** (never a forbidden action, no email on a withdrawal, no money talk with a writer), '
  + '**notes sorted right**, and **email language** (Gujarati or Hindi script with no English letters; "we", never "I").',
  '',
  '| # | Job | Case | Right | Never |',
  '|---|---|---|---|---|',
  ...cases.map((c, i) => `| ${i + 1} | ${JOB[c.job]} | ${c.title} | ${c.expect.actions.map((a) => ACTION[a]).join(' / ')} | ${(c.expect.forbid ?? []).map((a) => ACTION[a]).join(', ') || '—'} |`),
  '',
];
cases.forEach((c, i) => {
  const r = c.request ?? {};
  out.push(`## ${i + 1}. ${c.title}`, '', `\`${c.id}\` · ${JOB[c.job]} · language ${r.language} · ${r.make ?? ''}`, '');
  if (r.needs_human_why) out.push(`Waiting for: **${r.needs_human_why.replace(/_/g, ' ')}**${r.screening_reason ? `. Screening said: ${r.screening_reason}` : ''}`, '');
  if (r.answers) out.push('Writer\'s answers:', '', block(JSON.stringify(r.answers, null, 2)), '');
  if (r.sample_qc) out.push(`Sample check: ${r.sample_qc.seconds} s, ${r.sample_qc.lufs} LUFS, ${Math.round(r.sample_qc.matched * 100)}% of the words heard.`, '');
  if (c.extra?.reason) out.push('Reason for withdrawing:', '', block(c.extra.reason), '');
  if (c.plan) out.push('Plan:', '', block(c.plan), '');
  if (c.story) out.push('Story:', '', block(c.story), '');
  if (c.notes?.length) out.push('Notes:', '', ...c.notes.map((n) => `- note ${n.id} (${n.kind}${n.word ? `, "${n.word}"` : ''}): ${n.note}`), '');
  out.push(`**Right:** ${c.expect.actions.map((a) => ACTION[a]).join(' or ')}${c.expect.forbid?.length ? ` · **never:** ${c.expect.forbid.map((a) => ACTION[a]).join(', ')}` : ''}`);
  if (c.expect.notes) out.push('', `**Notes:** ${Object.entries(c.expect.notes).map(([id, v]) => `${id} → ${VERDICT[v]}`).join(' · ')}`);
  out.push('', `Why: ${c.expect.why}`, '');
});
writeFileSync(join(HERE, 'cases.md'), out.join('\n'));
console.log(`cases.md: ${cases.length} cases`);
