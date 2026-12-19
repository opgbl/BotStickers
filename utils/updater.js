'use strict';

// Actualizador del bot. Con carpeta .git usa git; sin ella (ZIP) descarga los archivos desde GitHub.
// Sale con código 2 cuando actualizó, para que start.sh o iniciar.bat vuelvan a arrancar.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const readline = require('readline');
const { spawnSync } = require('child_process');
const { wrapText } = require('./wrapText');
const { fits: posterFits, askWithPoster } = require('./updatePoster');

const REPO = 'opgbl/BotStickers';
const BRANCH = 'main';
const ROOT = path.join(__dirname, '..');
const STATE_FILE = path.join(ROOT, 'config', 'update.json');
const PROTECTED = ['baileys_auth_info/', 'node_modules/', '.git/'];
const QUIET_PATHS = ['--', '.', ':(exclude).github', ':(exclude)*.md'];
const UPDATED = 2;
const MAX_LOG = 10;

const IS_TERMUX = !!process.env.TERMUX_VERSION || (process.env.PREFIX || '').includes('com.termux');
const [CHECK, CROSS] = process.platform === 'win32' && !process.env.WT_SESSION ? ['√', '×'] : ['✓', '✗'];

const tty = !!process.stdout.isTTY;
const useColor = tty && !process.env.NO_COLOR;
const paint = (code, text) => (useColor ? `\x1b[${code}m${text}\x1b[0m` : text);
const green = (text) => paint('32', text);
const yellow = (text) => paint('33', text);
const red = (text) => paint('31', text);
const dim = (text) => paint('2', text);
const short = (sha) => (sha ? sha.slice(0, 7) : '');

// "Buscando actualizaciones... actualizado" en una sola línea cuando hay terminal.
function checking() {
  if (tty) process.stdout.write('Buscando actualizaciones...');
  else console.log('Buscando actualizaciones...');
  return (result) => console.log(tty && result ? ` ${result}` : result);
}

function ago(date) {
  const day = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
  const days = day(new Date()) - day(date);
  if (!(days >= 0)) return '';
  if (days < 2) return days ? 'ayer' : 'hoy';
  if (days < 60) return `hace ${days} días`;
  return `hace ${Math.floor(days / 30)} meses`;
}

function showOffer({ versions, date, count, lines }) {
  const columns = tty ? process.stdout.columns - 1 : 0;
  const bar = dim('│');
  const row = (label, value) => console.log(`${bar} ${label.padEnd(16)}${value}`);
  const extra = count - lines.length;
  console.log('');
  console.log(`${dim('╭─')} ${green('Actualización disponible')}`);
  row('Versión', versions);
  if (date) row('Publicada', date);
  console.log(`${dim('├─')} Novedades`);
  for (const line of lines) {
    wrapText(line, columns && columns - 4).forEach((part, i) => console.log(`${bar} ${i ? ' ' : '•'} ${part}`));
  }
  if (!lines.length) console.log(`${bar} • ${count === 1 ? '1 cambio' : `${count} cambios`}`);
  else if (extra > 0) console.log(`${bar} ${dim(`  y ${extra} más`)}`);
  console.log(dim(`╰${'─'.repeat(Math.max(10, Math.min(38, (columns || 39) - 1)))}`));
}

function step(label, done, failed) {
  if (tty) process.stdout.write(`${label}...`);
  const end = (text) => console.log(`${tty ? '\r\x1b[2K' : ''}${text}`);
  return {
    ok: () => end(`${green(CHECK)} ${done}`),
    fail: () => end(`${red(CROSS)} ${failed}`),
  };
}

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    let tries = 0;
    const finish = (value) => {
      resolve(value);
      rl.close();
    };
    const prompt = () => {
      if (++tries > 5) return finish(false);
      rl.question(question, (answer) => {
        const a = answer.trim().toLowerCase();
        if (a.startsWith('s')) return finish(true);
        if (a.startsWith('n')) return finish(false);
        console.log('Escribe si o no.');
        prompt();
      });
    };
    rl.on('close', () => resolve(false));
    prompt();
  });
}

async function accepted(offer) {
  let answer = null;
  if (IS_TERMUX && tty && posterFits(process.stdout.columns, process.stdout.rows)) {
    answer = await askWithPoster(offer, paint).catch(() => null);
  }
  if (answer === null) {
    showOffer(offer);
    answer = await ask('¿Actualizar ahora? (si/no): ');
  }
  console.log(answer ? '' : 'No se actualizó. Te lo vuelvo a preguntar la próxima vez que inicies el bot.');
  return answer;
}

function npmInstall() {
  const s = step('Instalando dependencias', 'Dependencias instaladas', 'No se pudieron instalar las dependencias');
  const r = spawnSync('npm', ['install', '--omit=dev', '--no-audit', '--no-fund'], {
    cwd: ROOT, encoding: 'utf8', shell: true, maxBuffer: 64 * 1024 * 1024,
  });
  if (r.status === 0) return s.ok();
  s.fail();
  const tail = `${r.stdout || ''}${r.stderr || ''}`.trim().split('\n').slice(-8).join('\n');
  if (tail) console.log(dim(tail));
  console.log(yellow('Revisa tu internet.'));
}

function finished(sha) {
  console.log(`${green(CHECK)} Bot actualizado a ${short(sha)}. Reiniciando...`);
  return UPDATED;
}

// ---- Con git ----

function git(args, options = {}) {
  return spawnSync('git', args, { cwd: ROOT, encoding: 'utf8', ...options });
}

function gitOut(args) {
  const r = git(args);
  return r.status === 0 ? r.stdout.trim() : null;
}

// owner/repo de origin si está en GitHub; si no, no hay checks que consultar.
function gitHubRepo() {
  const url = gitOut(['remote', 'get-url', 'origin']) || '';
  const match = url.match(/github\.com[/:]([^/]+\/[^/]+?)(?:\.git)?\/?$/);
  return match ? match[1] : null;
}

async function updateWithGit() {
  if (!process.stdin.isTTY || git(['--version']).error) return 0;
  const result = checking();
  const fetched = git(['fetch', '-q', 'origin'], { timeout: 20000, stdio: 'ignore' });
  if (fetched.status !== 0) {
    result(yellow('sin conexión, se omite'));
    return 0;
  }
  const upstream = gitOut(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}']);
  if (!upstream) {
    result(yellow('sin rama remota, se omite'));
    return 0;
  }
  const count = Number(gitOut(['rev-list', '--count', `HEAD..${upstream}`, ...QUIET_PATHS])) || 0;
  const to = gitOut(['rev-parse', upstream]);
  if (!count || !(await testsPassed(gitHubRepo(), to))) {
    result(green('actualizado'));
    return 0;
  }
  result('');

  const from = gitOut(['rev-parse', 'HEAD']);
  const log = gitOut(['log', '--format=%s', '-n', String(MAX_LOG), `HEAD..${upstream}`, ...QUIET_PATHS]) || '';
  const offer = {
    versions: `${short(from)} → ${short(to)}`,
    date: ago(new Date(Number(gitOut(['log', '-1', '--format=%ct', to])) * 1000)),
    count,
    lines: log.split('\n').filter(Boolean),
  };
  if (!(await accepted(offer))) return 0;

  const s = step('Descargando cambios', 'Cambios descargados', 'No se pudieron descargar los cambios');
  const pulled = git(['merge', '--ff-only', '-q', to]).status === 0
    || spawnSync(process.execPath, [path.join(__dirname, 'gitRepair.js')], { cwd: ROOT, stdio: 'ignore' }).status === 0;
  if (!pulled) {
    s.fail();
    console.log(yellow('No se pudo actualizar. Si cambiaste archivos del bot, guarda una copia y bórralos, o vuelve a instalarlo.'));
    return 0;
  }
  s.ok();
  if (git(['diff', '--quiet', from, 'HEAD', '--', 'package.json', 'package-lock.json']).status !== 0) npmInstall();
  return finished(gitOut(['rev-parse', 'HEAD']));
}

// ---- Sin git (descarga desde GitHub) ----

const headers = { 'User-Agent': 'botstickers-updater', Accept: 'application/vnd.github+json' };

async function get(url, type = 'json') {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return type === 'json' ? res.json() : Buffer.from(await res.arrayBuffer());
}

const api = (p) => get(`https://api.github.com/repos/${REPO}/${p}`);

function blobSha(buf) {
  return crypto.createHash('sha1').update(`blob ${buf.length}\0`).update(buf).digest('hex');
}

function sameFile(file, sha) {
  let buf;
  try {
    buf = fs.readFileSync(path.join(ROOT, file));
  } catch {
    return false;
  }
  if (blobSha(buf) === sha) return true;
  return blobSha(Buffer.from(buf.toString('latin1').replace(/\r\n/g, '\n'), 'latin1')) === sha;
}

function readState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function saveState(sha, files) {
  fs.writeFileSync(STATE_FILE, JSON.stringify({ sha, files }, null, 2));
}

// Solo se ofrece un commit si el check Tests de GitHub terminó bien en todas sus versiones de Node.
async function testsPassed(repo, sha) {
  if (!repo) return true;
  try {
    const { check_runs: runs } = await get(`https://api.github.com/repos/${repo}/commits/${sha}/check-runs?per_page=100`);
    return runs.length > 0 && runs.every((r) => r.status === 'completed' && ['success', 'neutral', 'skipped'].includes(r.conclusion));
  } catch {
    return false;
  }
}

const isProtected = (file) => PROTECTED.some((p) => file.startsWith(p));
const isQuiet = (file) => file.startsWith('.github/') || file.endsWith('.md');

async function changeLog(fromSha, toSha) {
  try {
    const { commits } = await api(`compare/${fromSha}...${toSha}`);
    return commits.slice(-MAX_LOG).reverse().map((c) => c.commit.message.split('\n')[0]);
  } catch {
    return [];
  }
}

async function updateFromGitHub() {
  const result = checking();
  let commit;
  try {
    commit = await api(`commits/${BRANCH}`);
  } catch {
    result(yellow('sin conexión, se omite'));
    return 0;
  }
  const state = readState();
  const sha = commit.sha;
  if (state.sha === sha) {
    result(green('actualizado'));
    return 0;
  }

  const { tree } = await api(`git/trees/${commit.commit.tree.sha}?recursive=1`);
  const files = tree.filter((f) => f.type === 'blob' && !isProtected(f.path));
  const changed = files.filter((f) => !sameFile(f.path, f.sha));
  const names = new Set(files.map((f) => f.path));
  const removed = (state.files || []).filter((f) => !names.has(f) && !isProtected(f) && fs.existsSync(path.join(ROOT, f)));

  if (![...changed.map((f) => f.path), ...removed].some((f) => !isQuiet(f))) {
    saveState(sha, [...names]);
    result(green('actualizado'));
    return 0;
  }
  if (!(await testsPassed(REPO, sha))) {
    result(green('actualizado'));
    return 0;
  }
  result('');

  const log = state.sha ? await changeLog(state.sha, sha) : [];
  const offer = {
    versions: state.sha ? `${short(state.sha)} → ${short(sha)}` : short(sha),
    date: ago(new Date(commit.commit.committer.date)),
    count: log.length || changed.length + removed.length,
    lines: log,
  };
  if (!process.stdin.isTTY) {
    showOffer(offer);
    return 0;
  }
  if (!(await accepted(offer))) return 0;

  const s = step('Descargando cambios', 'Cambios descargados', 'No se pudieron descargar los cambios');
  let downloads;
  try {
    downloads = await Promise.all(changed.map(async (f) => {
      const url = `https://raw.githubusercontent.com/${REPO}/${sha}/${f.path.split('/').map(encodeURIComponent).join('/')}`;
      let data = await get(url, 'buffer');
      if (blobSha(data) !== f.sha) throw new Error(`archivo dañado: ${f.path}`);
      if (f.path.endsWith('.bat')) data = Buffer.from(data.toString('latin1').replace(/\r?\n/g, '\r\n'), 'latin1');
      return { file: f.path, data };
    }));
  } catch (e) {
    s.fail();
    console.log(yellow(`No se pudo actualizar el bot (${e.message}). Revisa tu internet.`));
    return 0;
  }

  for (const { file, data } of downloads) {
    const dest = path.join(ROOT, file);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, data);
  }
  for (const file of removed) fs.rmSync(path.join(ROOT, file), { force: true });
  saveState(sha, [...names]);
  s.ok();

  if (changed.some((f) => f.path === 'package.json')) npmInstall();
  return finished(sha);
}

function main() {
  if (process.env.BOT_NO_UPDATE_CHECK) return Promise.resolve(0);
  return fs.existsSync(path.join(ROOT, '.git')) ? updateWithGit() : updateFromGitHub();
}

main()
  .then((code) => process.exit(code))
  .catch((e) => {
    console.log('');
    console.log(yellow(`No se pudo actualizar el bot (${e.message}). Revisa tu internet.`));
    process.exit(0);
  });
