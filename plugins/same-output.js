// Check `same_output: { runs: [first, second] }`: two runs of the program in one scenario must print the same.
//
// The assignment requires a deterministic output ("same arguments and same answers -> same result"), which no
// built-in check can express, because a built-in check reads exactly one run. This one compares the recorded runs
// (stdout, stderr and exit code) of the steps whose `id` is listed in `runs`.
//
// Usage in a scenario:
//   steps:
//     - id: first
//       run: { args: [ ... ] }
//     - id: second
//       run: { args: [ ... ] }
//   expect:
//     - same_output: { runs: [ first, second ] }
import { definePlugin, z } from 'tui-grade';

const params = z.strictObject({
  runs: z.array(z.string().min(1)).min(2),
});

/** Line endings are normalized (CRLF -> LF) so that the platform does not matter. */
const normalize = (text) => text.replaceAll('\r\n', '\n');

/** "line 7: 'a' vs 'b'" for the first line where two texts differ. */
function firstDifference(a, b) {
  const x = normalize(a).split('\n');
  const y = normalize(b).split('\n');
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if (x[i] !== y[i]) return `line ${i + 1}: ${JSON.stringify(x[i] ?? '<missing>')} vs ${JSON.stringify(y[i] ?? '<missing>')}`;
  }
  return undefined;
}

export default definePlugin(
  (app) => {
    app.check('same_output', {
      description: 'Passes when all listed runs (ids of `run` steps) ended the same way and printed the same stdout and stderr.',
      example: '- same_output: { runs: [ first, second ] }',
      params,
      source: 'none',
      describe: (p) => `runs ${p.runs.join(', ')} produce the same output and exit code`,
      validate(p) {
        const issues = [];
        if (new Set(p.runs).size !== p.runs.length) {
          issues.push({ path: '/runs', message: 'a run id is listed more than once', severity: 'error' });
        }
        return issues;
      },
      async run(ctx, p) {
        const records = [];
        for (const id of p.runs) {
          const record = ctx.runs.get(id);
          if (record === undefined) return { pass: false, message: `there is no run with the id '${id}' (did the step run?)` };
          if (record.timedOut) return { pass: false, message: `run '${id}' timed out` };
          records.push([id, record]);
        }
        const [firstId, first] = records[0];
        for (const [id, other] of records.slice(1)) {
          if (other.exitCode !== first.exitCode) {
            return {
              pass: false,
              expected: `exit code ${first.exitCode}`,
              actual: `exit code ${other.exitCode} (run '${id}')`,
              message: `runs '${firstId}' and '${id}' ended with a different exit code`,
            };
          }
          for (const stream of ['stdout', 'stderr']) {
            const diff = firstDifference(first[stream], other[stream]);
            if (diff !== undefined) {
              return { pass: false, message: `runs '${firstId}' and '${id}' differ in ${stream}, ${diff}` };
            }
          }
        }
        return { pass: true };
      },
    });
  },
  { name: 'same-output' },
);
