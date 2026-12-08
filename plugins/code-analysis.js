// Static analysis of the submitted source, attached to the report. Informative only: it never changes the points.
//
// Tools (run over the student's src/main.c):
//   gcc -fanalyzer   always available (the compiler of the course); warnings and the analyzer's findings
//   cppcheck         optional, used when it is on PATH
//   lizard           optional, used when it is on PATH; function sizes and cyclomatic complexity
// A tool that is not installed is reported as "not installed" and costs nobody anything.
//
// How it fits into tui-grade:
//   * the hook `onBuild` runs the tools while the submission is still on disk (it runs even when the build failed,
//     because static analysis does not need a binary) and keeps the result by student id;
//   * the reporter `code-analysis` appends a section to <out>/<student>/report.md and writes the raw outputs to
//     <out>/<student>/analysis/. It has to be registered AFTER `reporter-markdown` and BEFORE `reporter-zip`, so that the
//     section is part of the report and the files are packed into <student>-results.zip (see assignment.yaml).
//
// Options (assignment.yaml): { source: src/main.c, timeout: 20, findings: 25 }
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { devNull } from 'node:os';
import { join } from 'node:path';
import { definePlugin, runProcess, z } from 'tui-grade';

const options = z.strictObject({
  source: z.string().min(1).default('src/main.c'),
  /** Seconds each tool may run. */
  timeout: z.number().positive().default(20),
  /** How many findings of a tool are listed in the report (all of them are in analysis/). */
  findings: z.number().int().positive().default(25),
});

const OUTPUT_LIMIT = 256 * 1024;
const MAX_LINE = 300;
/** Functions longer or more complex than this are listed as "to look at" (the defaults of lizard are stricter). */
const LIMITS = { ccn: 15, nloc: 60 };

const TEXT = {
  sk: {
    title: 'Statická analýza',
    note: 'Informatívne, neovplyvňuje body. Nástroje sa spúšťajú nad src/main.c; úplné výstupy sú v priečinku analysis/.',
    tool: 'Nástroj',
    version: 'Verzia',
    state: 'Stav',
    result: 'Výsledok',
    ok: 'prebehla',
    unavailable: 'nenainštalovaný',
    timeout: 'prekročený časový limit',
    nosource: 'chýba zdrojový súbor',
    failed: 'zlyhala',
    none: 'bez nálezov',
    findings: 'nálezov',
    errors: 'chýb',
    warnings: 'varovaní',
    shown: 'Prvých {n} z {total}:',
    functions: 'funkcií',
    longest: 'najdlhšia',
    mostComplex: 'najzložitejšia',
    toLookAt: 'Na prezretie (zložitosť CCN > {ccn} alebo viac ako {nloc} riadkov kódu):',
    columns: 'NLOC = riadky kódu, CCN = cyklomatická zložitosť, PARAM = počet parametrov',
    compileFailed: 'Kód sa nepodarilo preložiť, analyzátor mohol skončiť skôr.',
  },
  en: {
    title: 'Static analysis',
    note: 'Informative only, it does not affect the points. The tools run over src/main.c; the full outputs are in analysis/.',
    tool: 'Tool',
    version: 'Version',
    state: 'State',
    result: 'Result',
    ok: 'completed',
    unavailable: 'not installed',
    timeout: 'timed out',
    nosource: 'source file missing',
    failed: 'failed',
    none: 'no findings',
    findings: 'findings',
    errors: 'errors',
    warnings: 'warnings',
    shown: 'First {n} of {total}:',
    functions: 'functions',
    longest: 'longest',
    mostComplex: 'most complex',
    toLookAt: 'Worth a look (complexity CCN > {ccn} or more than {nloc} lines of code):',
    columns: 'NLOC = lines of code, CCN = cyclomatic complexity, PARAM = number of parameters',
    compileFailed: 'The code did not compile, the analyzer may have stopped early.',
  },
};
const textFor = (locale) => TEXT[String(locale).startsWith('sk') ? 'sk' : 'en'];
const fill = (s, vars) => s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k]));

// ---- helpers ----------------------------------------------------------------------------------------------------

/** Text from a tool may contain the student's identifiers: no control characters, no huge lines. */
const clean = (s) =>
  s
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .split('\n')
    .map((l) => (l.length > MAX_LINE ? `${l.slice(0, MAX_LINE)}…` : l))
    .join('\n');

/** A Markdown fence that cannot be closed by its content. */
function fence(text) {
  const longest = Math.max(0, ...[...text.matchAll(/`+/g)].map((m) => m[0].length));
  const mark = '`'.repeat(Math.max(3, longest + 1));
  return [mark, text.replace(/\n$/, ''), mark];
}

/** Escapes Markdown syntax in a single line that is not inside a fence. */
const inline = (s) => clean(String(s)).replace(/\s*\n\s*/g, ' ').replace(/[\\`*_[\]<>|]/g, '\\$&');

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

/**
 * The environment of the analyzers: the grader's PATH and HOME (a user-installed lizard finds its Python packages
 * through HOME) and nothing else. The student's program never runs here, only tools that read its source.
 */
const toolEnv = () => ({
  PATH: process.env.PATH ?? '/usr/local/bin:/usr/bin:/bin',
  HOME: process.env.HOME ?? '/tmp',
  LANG: 'C.UTF-8',
  LC_ALL: 'C.UTF-8',
});

/** Runs a tool; a missing program is `unavailable`, never an error. */
async function run(command, args, cwd, cfg) {
  const r = await runProcess({
    command,
    args,
    cwd,
    env: toolEnv(),
    stdin: 'closed',
    timeoutMs: cfg.timeout * 1000,
    outputLimitBytes: OUTPUT_LIMIT,
  });
  let status = 'ok';
  if (r.spawnError !== undefined) status = /ENOENT/.test(r.spawnError) ? 'unavailable' : 'failed';
  else if (r.timedOut) status = 'timeout';
  return { ...r, status };
}

async function versionOf(command, args, cwd, cfg) {
  const r = await run(command, args, cwd, cfg);
  if (r.status !== 'ok') return '';
  return clean((r.stdout || r.stderr).split('\n')[0] ?? '').trim();
}

const countBy = (items, key) => {
  const counts = {};
  for (const item of items) counts[item[key]] = (counts[item[key]] ?? 0) + 1;
  return counts;
};

// ---- tools --------------------------------------------------------------------------------------------------------

/** gcc diagnostics: "file:line:col: warning: text [-Wflag]". */
function parseGcc(stderr) {
  const items = [];
  for (const line of stderr.split('\n')) {
    const m = /^(.+?):(\d+):(\d+): (warning|error|fatal error): (.*?)(?: \[(-[\w=+-]+)\])?$/.exec(line);
    if (m) items.push({ line: Number(m[2]), severity: m[4] === 'fatal error' ? 'error' : m[4], id: m[6] ?? '', message: m[5], raw: line });
  }
  return items;
}

async function analyseGcc(root, source, cfg) {
  const args = [
    '-std=c17', '-c', '-o', devNull, '-fanalyzer', '-Wall', '-Wextra', '-Wpedantic', '-Wshadow', '-Wconversion', '-Wnull-dereference', source,
  ];
  const r = await run('gcc', args, root, cfg);
  const items = r.status === 'ok' ? parseGcc(r.stderr) : [];
  return {
    name: 'gcc -fanalyzer',
    command: ['gcc', ...args].join(' '),
    version: await versionOf('gcc', ['--version'], root, cfg),
    status: r.status,
    raw: r.stdout + r.stderr,
    rawFile: 'gcc.txt',
    items,
    errors: items.filter((i) => i.severity === 'error').length,
    byId: countBy(items.filter((i) => i.id !== ''), 'id'),
    compileFailed: r.status === 'ok' && r.exitCode !== 0,
  };
}

/** cppcheck with a fixed template: "file:line:severity:id:message". */
function parseCppcheck(text) {
  const items = [];
  for (const line of text.split('\n')) {
    const m = /^([^:]+):(\d+):(\w+):(\w+):(.*)$/.exec(line);
    if (m) items.push({ line: Number(m[2]), severity: m[3], id: m[4], message: m[5], raw: line });
  }
  return items;
}

async function analyseCppcheck(root, source, cfg) {
  const args = [
    '--enable=warning,style,performance,portability,unusedFunction',
    '--inconclusive',
    '--quiet',
    '--suppress=staticFunction', // "make it static" is noise in a one-file program
    '--template={file}:{line}:{severity}:{id}:{message}',
    source,
  ];
  const r = await run('cppcheck', args, root, cfg);
  if (r.status === 'ok' && r.exitCode !== 0) r.status = 'failed';
  const items = r.status === 'ok' ? parseCppcheck(r.stderr + '\n' + r.stdout) : [];
  return {
    name: 'cppcheck',
    command: ['cppcheck', ...args].join(' '),
    version: r.status === 'unavailable' ? '' : await versionOf('cppcheck', ['--version'], root, cfg),
    status: r.status,
    raw: r.stdout + r.stderr,
    rawFile: 'cppcheck.txt',
    items,
    errors: items.filter((i) => i.severity === 'error').length,
    byId: countBy(items, 'severity'),
  };
}

/** One CSV line with "quoted, fields". */
function csvLine(line) {
  const out = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  out.push(cur);
  return out;
}

/** lizard --csv: NLOC,CCN,token,PARAM,length,"location","file","function","long_name",start,end. */
function parseLizard(csv) {
  const functions = [];
  for (const line of csv.split('\n')) {
    const f = csvLine(line);
    if (f.length < 11 || !/^\d+$/.test(f[0] ?? '')) continue;
    functions.push({ nloc: Number(f[0]), ccn: Number(f[1]), params: Number(f[3]), name: f[7], start: Number(f[9]), end: Number(f[10]) });
  }
  return functions;
}

async function analyseLizard(root, source, cfg) {
  const args = ['-l', 'c', '--csv', source];
  const r = await run('lizard', args, root, cfg);
  if (r.status === 'ok' && r.exitCode !== 0) r.status = 'failed';
  const functions = r.status === 'ok' ? parseLizard(r.stdout) : [];
  return {
    name: 'lizard',
    command: ['lizard', ...args].join(' '),
    version: r.status === 'unavailable' ? '' : await versionOf('lizard', ['--version'], root, cfg).then((v) => (v ? `lizard ${v}` : v)),
    status: r.status,
    raw: r.stdout + r.stderr,
    rawFile: 'lizard.csv',
    items: [],
    functions,
  };
}

async function analyse(root, cfg) {
  if (!(await exists(join(root, cfg.source)))) {
    return [{ name: 'source', status: 'nosource', items: [], raw: '', rawFile: '' }];
  }
  return [await analyseGcc(root, cfg.source, cfg), await analyseCppcheck(root, cfg.source, cfg), await analyseLizard(root, cfg.source, cfg)];
}

// ---- report -------------------------------------------------------------------------------------------------------

function resultCell(tool, t) {
  if (tool.status !== 'ok') return '—';
  if (tool.functions !== undefined) {
    const longest = tool.functions.reduce((a, b) => (b.nloc > a.nloc ? b : a), { nloc: -1 });
    return `${tool.functions.length} ${t.functions}`.concat(longest.nloc >= 0 ? `, ${t.longest} ${longest.nloc} NLOC` : '');
  }
  const total = tool.items.length;
  if (total === 0) return t.none;
  return `${t.findings}: ${total}`;
}

function lizardLines(tool, t) {
  const fns = tool.functions;
  if (fns.length === 0) return [];
  const header = ['  NLOC   CCN  PARAM  funkcia / function', '  ----  ----  -----  --------------------'];
  const rows = [...fns]
    .sort((a, b) => a.start - b.start)
    .map((f) => `${String(f.nloc).padStart(6)} ${String(f.ccn).padStart(5)} ${String(f.params).padStart(6)}  ${f.name} (${f.start}-${f.end})`);
  const heavy = fns.filter((f) => f.ccn > LIMITS.ccn || f.nloc > LIMITS.nloc);
  const out = [];
  const mostComplex = fns.reduce((a, b) => (b.ccn > a.ccn ? b : a));
  out.push('', `- ${t.mostComplex}: \`${inline(mostComplex.name)}\` (CCN ${mostComplex.ccn})`);
  if (heavy.length > 0) {
    out.push('', fill(t.toLookAt, LIMITS), '', ...heavy.map((f) => `- \`${inline(f.name)}\`: CCN ${f.ccn}, ${f.nloc} NLOC`));
  }
  out.push('', ...fence(clean([...header, ...rows].join('\n'))), '', `_${t.columns}_`);
  return out;
}

function findingLines(tool, t, shown) {
  if (tool.items.length === 0) return [];
  const counts = Object.entries(tool.byId ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 12);
  const out = [];
  if (counts.length > 0) out.push('', counts.map(([k, v]) => `\`${inline(k)}\` ×${v}`).join(', '));
  const list = tool.items.slice(0, shown).map((i) => i.raw);
  out.push('', fill(t.shown, { n: list.length, total: tool.items.length }), '', ...fence(clean(list.join('\n'))));
  return out;
}

/** Invisible marker of the section; lets the restore command in the README skip reports that already have it. */
const SECTION_MARK = '<!-- code-analysis -->';

export function renderSection(tools, locale, shown) {
  const t = textFor(locale);
  const lines = ['', SECTION_MARK, `## ${t.title}`, '', t.note, ''];
  const real = tools.filter((x) => x.name !== 'source');
  if (real.length === 0) {
    lines.push(`_${t.nosource}_`, '');
    return lines.join('\n');
  }
  lines.push(`| ${t.tool} | ${t.version} | ${t.state} | ${t.result} |`, '| --- | --- | --- | --- |');
  for (const tool of real) {
    lines.push(`| ${inline(tool.name)} | ${inline(tool.version || '—')} | ${t[tool.status] ?? tool.status} | ${inline(resultCell(tool, t))} |`);
  }
  for (const tool of real) {
    if (tool.status !== 'ok') continue;
    const body = tool.functions === undefined ? findingLines(tool, t, shown) : lizardLines(tool, t);
    if (body.length === 0 && !tool.compileFailed) continue; // nothing to show for this tool
    lines.push('', `### ${inline(tool.name)}`);
    if (tool.compileFailed) lines.push('', `_${t.compileFailed}_`);
    lines.push(...body);
  }
  lines.push('');
  return lines.join('\n');
}

/** Machine-readable summary (analysis/summary.json). */
function summary(tools) {
  const out = {};
  for (const tool of tools) {
    out[tool.name] = {
      status: tool.status,
      version: tool.version ?? '',
      findings: tool.items.length,
      ...(tool.byId === undefined ? {} : { by: tool.byId }),
      ...(tool.functions === undefined ? {} : { functions: tool.functions }),
    };
  }
  return out;
}

// ---- plugin -------------------------------------------------------------------------------------------------------

export default definePlugin(
  (app, opts) => {
    const cfg = options.parse(opts ?? {});
    /** student id -> tools; filled while the submission is still on disk, consumed by the reporter. */
    const results = new Map();

    app.hook('onBuild', async ({ submission }) => {
      if (submission.root === null) return;
      results.set(submission.id, await analyse(submission.root, cfg));
    });

    app.reporter('code-analysis', {
      description:
        'Appends the static analysis (gcc -fanalyzer, cppcheck, lizard) to <out>/<student>/report.md and writes analysis/*; register it after reporter-markdown and before reporter-zip.',
      scope: 'submission',
      async reportSubmission(ctx, result) {
        const id = result.student.id;
        const tools = results.get(id);
        results.delete(id);
        const dir = join(ctx.outDir, id);
        const analysisDir = join(dir, 'analysis');
        const reportPath = join(dir, 'report.md');
        if (tools === undefined) return;
        await mkdir(analysisDir, { recursive: true });
        for (const tool of tools) {
          if (!['unavailable', 'nosource'].includes(tool.status) && tool.rawFile !== '') await writeFile(join(analysisDir, tool.rawFile), clean(tool.raw));
        }
        await writeFile(join(analysisDir, 'summary.json'), `${JSON.stringify(summary(tools), null, 2)}\n`);
        const section = renderSection(tools, ctx.locale, cfg.findings);
        // `tui-grade rescore` rewrites report.md and the zip WITHOUT running custom reporters, so the section would be
        // lost from report.md. This copy stays in analysis/ (and in the zip) and can be appended again (see README).
        await writeFile(join(analysisDir, 'section.md'), section);
        if (await exists(reportPath)) {
          const report = await readFile(reportPath, 'utf8');
          await writeFile(reportPath, report.replace(/\n*$/, '\n') + section);
        }
      },
    });
  },
  { name: 'code-analysis' },
);
