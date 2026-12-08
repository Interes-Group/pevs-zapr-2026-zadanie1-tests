# TODO – audit of the repository (2026-12-08)

What this repo does: it holds the grading tests for the MISSION CONTROL C assignment, run by `tui-grade` 1.1.0. It has
125 scenarios in 6 groups (20 points), two own plugins, and a static-analysis section added to each student's report
(gcc, cppcheck, lizard).

Load I assumed: one teacher on one machine, one batch of about 30 submissions, graded one after another, with untrusted
student programs. The grader is a single Node process.

No code was changed by the audit. Experiments ran only in the scratchpad.

## Must fix

- [x] **1. One big output can freeze the whole grader — `scenarios/quality.yaml:133-146` (`quality-err-duplicate`)**
  - What this is: a check made of two lookaheads, `(?=[\s\S]*A)(?=[\s\S]*B)`, with no `^` in front. It tests "message
    names the argument and says it was repeated".
  - Problem: without `^`, the engine tries both lookaheads at every character. When A or B is missing, each try scans
    to the end of the text, so the time grows with the square of the size. Measured on plain `x` text: 50 KB = 1 s,
    100 KB = 3.9 s, 200 KB = 17 s, 400 KB = 63 s. At the default 1 MiB output cap it would take about 7 minutes. A JS
    regex cannot be interrupted, so the run timeout does not help. Case: a student whose program prints endless text
    when `--crew` is given twice blocks the grading of everyone.
  - Fix: put `^` at the start of both patterns. The anchored version takes 1 ms at 400 KB. Two lines change.
  - If we skip it: one bad submission stalls the whole batch.
  - DONE: `^` added to both patterns (`scenarios/quality.yaml`). 1 MiB now takes 1 ms; the same 9 students fail the scenario as before.

- [x] **2. The "deterministic output" scenarios cannot catch programs seeded with `time()` — `scenarios/simulation.yaml:219-231`, `scenarios/interactive.yaml:238-252`, `plugins/same-output.js`**
  - What this is: the program runs twice back to back and the outputs are compared.
  - Problem: `srand(time(NULL))` changes only once per second, so two runs a few milliseconds apart print the same.
    Tested: three pairs gave the same result, and after 1.2 s it differed. Seven of the 28 submissions seed this way
    (alex_schulcz, darien_dalog, jakub_surovec, monika_balazova, peter_balaz, peter_krutil, timotej_simunic). The
    assignment asks for deterministic output, and this test cannot see the problem.
  - Fix: add a small `pause: { seconds: 1.1 }` step to `same-output.js` (about 8 lines) and put it between the two runs.
  - If we skip it: time-seeded programs pass a check that exists to catch them.
  - DONE: new step `pause` in `plugins/same-output.js`, used between the two runs in both scenarios. A time-seeded test program
    passes without the pause and fails with it. Six more submissions now fail the scenarios (alex_schulcz, darien_dalog,
    monika_balazova, peter_balaz, peter_krutil, timotej_simunic); rounded points did not change.

- [x] **3. `tui-grade rescore` removes the analysis from the report — `plugins/code-analysis.js:379-396`**
  - What this is: results sit in an in-memory `Map`, filled by the `onBuild` hook, and the reporter reads them from there.
  - Problem: `rescore` runs the reporters without running builds, so the `Map` is empty and the reporter returns early.
    Tested: 1 analysis section in `report.md` before, 0 after. The `analysis/` files and the zip stay, but the report
    loses the section.
  - Fix: when the section is created, also save it as `analysis/section.md`. When the `Map` is empty and that file
    exists, append it to the report (about 6 lines).
  - If we skip it: every rescore silently drops the analysis from the report the student receives.
  - DONE, with a correction: the diagnosis above was not exact. `rescore` does not call our reporter at all (it only calls
    `writeReport` and `writeStudentZip`; "no build, step, check, hook or custom reporter runs"), so the planned fix in the
    reporter could never run and a plugin cannot put the section back. What was done instead: the plugin saves a copy as
    `analysis/section.md` (it stays in the zip), and the README has a short command that appends it to `report.md` again
    (safe to repeat). Tested: after `rescore` 0 sections, after the command 1, after running it again still 1.

## Should fix

- [ ] **4. The food/oxygen regexes read a whole line with no limit — `scenarios/simulation.yaml` (17 lines), `scenarios/statistics.yaml` (19), `scenarios/interactive.yaml` (4), `scenarios/args.yaml:178-180`**
  - What this is: patterns like `(?:jedl|food)(?:[^\n]*|…)NUM`, repeated about 40 times.
  - Problem: on one line without a newline that contains many `food` words, the time again grows with the square of the
    size: 50 KB = 0.2 s, 200 KB = 3.4 s, 400 KB = 10.7 s. It needs a line without newlines, so it is rarer than
    finding 1, but it has the same effect.
  - Fix: replace `[^\n]*` with `[^\n]{0,200}` in those patterns, and in the "missing resource" and negative-number
    patterns. A single `sed` does it. The bounded version takes 5, 8, 25 and 41 ms on the same inputs.
  - If we skip it: same freeze, only from a rarer output shape.

- [ ] **5. There is no regression test for the scenarios or the plugins — `package.json:5-8`, `plugins/code-analysis.js:160-256`, `plugins/same-output.js`**
  - What this is: all checks were done by hand in the scratchpad.
  - Problem: the fixes in findings 1 and 4 touch about 40 regex lines and nothing would tell you if one breaks. Case
    from this work: a wrong argument order in the scratch generator made 51 scenarios fail, and it was only noticed by
    running the suite.
  - Fix: one script line, `"test": "tui-grade run . ../pevs-zapr-2026-zadanie1-solution --out \"${TMPDIR:-/tmp}/mission-test\" --fail-under 20"`.
    The reference solution scores 19.97, which rounds up to 20. Add one README line explaining it.
  - If we skip it: the next regex edit goes unchecked.

- [ ] **6. Old analysis files stay after a rerun — `plugins/code-analysis.js:386-390`**
  - What this is: the reporter writes `analysis/*.txt` and never deletes old ones.
  - Problem: one run with cppcheck and a second run without it in the same `--out`: the report says "nenainštalovaný",
    but `analysis/cppcheck.txt` and `lizard.csv` are still there and inside the student zip.
  - Fix: one line, `await rm(analysisDir, { recursive: true, force: true })` before `mkdir`.
  - If we skip it: students get files that contradict their report.

- [ ] **7. The analyzers read untrusted source with no memory limit and the grader's real HOME — `plugins/code-analysis.js:121-143`, `assignment.yaml:8-13`**
  - What this is: `gcc`, `cppcheck` and `lizard` run over the student's file with only a time limit.
  - Problem: a source with `#include </dev/zero>` exhausted memory and killed the audit session. The build step
    (`builder-gcc`) is hit first, our `gcc` second. Also, `#include "/path/to/file"` puts lines of that file into
    gcc's messages (tested: the lines appeared). They end up in `analysis/gcc.txt`, which goes into the student zip.
    The build log already does the same.
  - Fix: start each tool through `sh -c 'ulimit -v 4000000; exec "$@"' sh gcc …` (3 lines in `run()`) and add
    `-fno-diagnostics-show-caret` to the analysis `gcc`. Use the same `ulimit` for the build with `builder-custom`.
    tui-grade has no sandbox, so grading in a container is still the real answer.
  - If we skip it: one hostile file takes the grader down or leaks a file from the grading machine.

## Nice to have

- [ ] **8. Four scenario files were generated and the generator is not in the repo — `scenarios/simulation.yaml`, `interactive.yaml`, `statistics.yaml`, `quality.yaml`**
  - What this is: about 250 long regex lines, some 509 characters, made by a scratch script.
  - Problem: someone looks for the script and finds nothing. Any regex fix means editing many lines by hand.
  - Fix: add one README line saying "generated once, edit by hand or with `sed`". Do not add a generator layer.
  - If we skip it: wasted time, no wrong results.

- [ ] **9. Dead strings and fields — `plugins/code-analysis.js:50,74,177,183,213,219,265`, `:323`**
  - What this is: the `errors` and `warnings` texts, the `errors` and `command` fields on each tool. A grep of the
    whole repo finds no reader. The `export` on `renderSection` is also unused.
  - Problem: code nobody reads.
  - Fix: delete these 7 lines and the `export` keyword.
  - If we skip it: nothing breaks.

- [ ] **10. Two unused builders are listed in `assignment.yaml:21-22`**
  - What this is: `builder-cmake` and `builder-custom`. The build type is `gcc`, and a grep shows nothing uses them.
  - Problem: more names to keep in sync after every tui-grade upgrade.
  - Fix: delete those 2 lines and change the comment to "the built-ins we use".
  - If we skip it: nothing breaks.

- [ ] **11. Stale text about this repo — `ASSIGNMENT.md:6-30`, `README.md:16-18`**
  - What this is: the top of `ASSIGNMENT.md` says "this repository is the sample solution" and mentions `src/main.c`,
    `SOLUTION.md` and `bin/`. This repo has none of them. The README table says `fixtures/` and `template/` exist, but
    empty folders are not in git.
  - Problem: a new reader looks for a solution that is not here.
  - Fix: add one note line at the top of `ASSIGNMENT.md` and delete the README row.
  - If we skip it: confusion only.

- [ ] **12. The terminal sessions wait longer than their limit — `scenarios/interactive.yaml:255-300`, `assignment.yaml:45`**
  - What this is: the three `session:` scenarios wait up to 3 s, 3 s and 3 s, but the session default limit is
    `run_timeout_sec: 5` for the whole session.
  - Problem: on a slow or loaded machine a slow-starting student program can fail without being wrong.
  - Fix: add `timeout: 15` to the three `session:` blocks.
  - If we skip it: possible flaky failures.

- [ ] **13. `package.json` does not say which Node it needs**
  - What this is: tui-grade needs Node 26 or newer.
  - Problem: on an older Node you get a confusing error.
  - Fix: add `"engines": { "node": ">=26" }`.
  - If we skip it: a slower first setup on a new machine.

## Verdict

The suite and plugins are in good shape for a batch like this. The reference solution scores 20/20 (rounded up) and the
regexes were checked against 28 real outputs. Fix findings 1 to 3 before the next run. No data-loss risk was found in the
repo itself.

Lean: -10 lines, -0 dependencies possible.

## Not checked

- tui-grade internals, beyond `lifecycle.ts`, the reporters, `process.ts` and the hook list.
- Each of the roughly 250 generated pattern lines one by one. They were run against the reference solution and 28
  submissions, and all 118 unique patterns were timed on 1 MiB inputs.
- The `#include </dev/zero>` case. It crashed the session and was not repeated.
- Behavior under heavy load, and Windows or macOS.
- The `.gitignore`, `.idea`, and the `package-lock.json` contents.
- `ASSIGNMENT.md` beyond its header.
