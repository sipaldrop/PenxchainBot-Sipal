// ============================================================
//  Sipal Airdrop - PenxChain Bot V1.0
//  Author: Sipal Airdrop
//  Community: Sipal Airdrop Community
// ============================================================

const axios = require('axios');
const chalk = require('chalk');
const Table = require('cli-table3');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { HttpsProxyAgent } = require('https-proxy-agent');
const { SocksProxyAgent } = require('socks-proxy-agent');

// ═══════════════════════════════════════════════════════════
// CONFIGURATION (All-in-one, no config.json needed)
// ═══════════════════════════════════════════════════════════
const BASE_URL = 'https://penxchainorg-production.up.railway.app';
const FRONTEND_ORIGIN = 'https://penxchain.org';
const ENDPOINTS = {
  tasks: '/waitlist/tasks',
  completeTask: '/waitlist/tasks/complete',
  stats: '/waitlist/stats',
  leaderboard: '/leaderboard?limit=20'
};
const DUMMY_PAGES = ['/waitlist/stats', '/leaderboard?limit=20'];

// Scheduling - daily run at 08:00 WIB (01:00 UTC)
const DAILY_RUN_HOUR_UTC = 1;   // 08:00 WIB = 01:00 UTC
const DAILY_RUN_MINUTE_UTC = 0;

// Delays (ms)
const DELAY_BETWEEN_TASKS = 3000;
const DELAY_BETWEEN_ACCOUNTS = 5000;
const DELAY_MICRO_PAUSE_MIN = 500;
const DELAY_MICRO_PAUSE_MAX = 2500;
const DELAY_DUMMY_TRAFFIC = 2000;
const DELAY_VARIATION_PERCENT = 30;

// Session limits
const MAX_ACTIONS_PER_SESSION = 15;
const COOLDOWN_MINUTES = 10;
const COOLDOWN_VARIATION_PERCENT = 30;

// Retry
const MAX_RETRIES = 5;
const RETRY_BASE_DELAY_MS = 2000;
const RETRY_MAX_DELAY_MS = 60000;

// Files
const ACCOUNTS_PATH = path.join(__dirname, 'accounts.json');
const FINGERPRINTS_PATH = path.join(__dirname, 'device_fingerprints.json');

// ═══════════════════════════════════════════════════════════
// GLOBAL STATE & UI (Sipal Dashboard Style)
// ═══════════════════════════════════════════════════════════
const LOG_LIMIT = 20;

const state = {
  accounts: [],
  logs: [],
  isRunning: true
};

function logToState(msg) {
  const timestamp = new Date().toLocaleTimeString();
  state.logs.push(`${chalk.gray(`[${timestamp}]`)} ${msg}`);
  if (state.logs.length > LOG_LIMIT) {
    state.logs.shift();
  }
}

const logger = {
  info: (msg, options = {}) => {
    const emoji = options.emoji || 'ℹ️ ';
    const context = options.context ? `[${options.context}]` : '';
    logToState(`${emoji} ${chalk.cyan(context.padEnd(14))} ${msg}`);
    renderTable();
  },
  success: (msg, options = {}) => {
    const emoji = options.emoji || '✅';
    const context = options.context ? `[${options.context}]` : '';
    logToState(`${emoji} ${chalk.cyan(context.padEnd(14))} ${chalk.green(msg)}`);
    renderTable();
  },
  warn: (msg, options = {}) => {
    const emoji = options.emoji || '⚠️ ';
    const context = options.context ? `[${options.context}]` : '';
    logToState(`${emoji} ${chalk.cyan(context.padEnd(14))} ${chalk.yellow(msg)}`);
    renderTable();
  },
  error: (msg, options = {}) => {
    const emoji = options.emoji || '❌';
    const context = options.context ? `[${options.context}]` : '';
    logToState(`${emoji} ${chalk.cyan(context.padEnd(14))} ${chalk.red(msg)}`);
    renderTable();
  }
};

// ═══════════════════════════════════════════════════════════
// HELPER: Format duration & datetime
// ═══════════════════════════════════════════════════════════
function formatDuration(ms) {
  if (ms < 0) ms = 0;
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${h}h ${m}m ${s}s`;
}

function formatDateTime(date) {
  if (!date) return '-';
  const d = new Date(date);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const mon = String(d.getMonth() + 1).padStart(2, '0');
  return `${hh}:${mm} ${dd}/${mon}`;
}

// ═══════════════════════════════════════════════════════════
// DASHBOARD RENDERER (Pinned Header + Scrolling Logs)
// ═══════════════════════════════════════════════════════════
function renderTable() {
  console.clear();

  // Banner
  console.log(chalk.blue(`
               / \\
              /   \\
             |  |  |
             |  |  |
              \\  \\
             |  |  |
             |  |  |
              \\   /
               \\ /
  `));
  console.log(chalk.bold.cyan('    ======SIPAL AIRDROP======'));
  console.log(chalk.bold.cyan('  =====SIPAL PENXCHAIN V1.0====='));
  console.log('');

  // Summary Table
  const table = new Table({
    head: ['Account', 'Points', 'Status', 'Last Run', 'Next Run', 'Activity'],
    colWidths: [14, 10, 14, 16, 16, 30],
    style: { head: ['cyan'], border: ['grey'] }
  });

  state.accounts.forEach(acc => {
    let statusText = acc.status;
    if (acc.status === 'SUCCESS') statusText = chalk.green(acc.status);
    else if (acc.status === 'FAILED') statusText = chalk.red(acc.status);
    else if (acc.status === 'PROCESSING') statusText = chalk.yellow(acc.status);
    else if (acc.status === 'WAITING') statusText = chalk.blue(acc.status);
    else if (acc.status === 'EXPIRED') statusText = chalk.redBright(acc.status);

    let nextRunStr = '-';
    if (acc.nextRun) {
      const diff = acc.nextRun - Date.now();
      if (diff > 0) nextRunStr = formatDateTime(new Date(acc.nextRun));
      else nextRunStr = chalk.green('Ready Now');
    }
    if (acc.status === 'EXPIRED') nextRunStr = chalk.red('TOKEN EXP');

    const lastRunStr = acc.lastRun ? formatDateTime(new Date(acc.lastRun)) : '-';

    table.push([
      `Account ${acc.index}`,
      acc.points || '-',
      statusText,
      lastRunStr,
      nextRunStr,
      chalk.gray((acc.info || '').substring(0, 28))
    ]);
  });

  console.log(table.toString());

  // Execution Logs
  console.log(chalk.yellow(' EXECUTION LOGS:'));
  state.logs.forEach(log => console.log(log));
  console.log(chalk.bold.cyan('='.repeat(98)));
}

// ═══════════════════════════════════════════════════════════
// DELAY UTILITIES
// ═══════════════════════════════════════════════════════════
function randomVariation(base, variationPercent) {
  const variation = base * (variationPercent / 100);
  return base + (Math.random() * 2 - 1) * variation;
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function humanDelay(baseMs) {
  const actual = Math.max(500, Math.round(randomVariation(baseMs, DELAY_VARIATION_PERCENT)));
  return sleep(actual);
}

async function microPause() {
  const ms = DELAY_MICRO_PAUSE_MIN + Math.random() * (DELAY_MICRO_PAUSE_MAX - DELAY_MICRO_PAUSE_MIN);
  return sleep(Math.round(ms));
}

// ═══════════════════════════════════════════════════════════
// DEVICE FINGERPRINT (Persistent per Account)
// ═══════════════════════════════════════════════════════════
let fingerprintsStore = {};
try { fingerprintsStore = JSON.parse(fs.readFileSync(FINGERPRINTS_PATH, 'utf-8')); } catch { fingerprintsStore = {}; }

const DESKTOP_USER_AGENTS = [
  { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36', platform: 'Windows', brands: '"Not A(Brand";v="8", "Chromium";v="131", "Google Chrome";v="131"' },
  { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36', platform: 'Windows', brands: '"Not A(Brand";v="8", "Chromium";v="130", "Google Chrome";v="130"' },
  { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36', platform: 'macOS', brands: '"Not A(Brand";v="8", "Chromium";v="131", "Google Chrome";v="131"' },
  { ua: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36', platform: 'Linux', brands: '"Not A(Brand";v="8", "Chromium";v="131", "Google Chrome";v="131"' },
  { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36', platform: 'Windows', brands: '"Not A(Brand";v="8", "Chromium";v="129", "Google Chrome";v="129"' },
  { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_4) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36', platform: 'macOS', brands: '"Not A(Brand";v="8", "Chromium";v="130", "Google Chrome";v="130"' },
  { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36', platform: 'Windows', brands: '"Chromium";v="128", "Not;A=Brand";v="24", "Google Chrome";v="128"' },
  { ua: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36', platform: 'Linux', brands: '"Not A(Brand";v="8", "Chromium";v="130", "Google Chrome";v="130"' },
  { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36', platform: 'Windows', brands: '"Not A(Brand";v="8", "Chromium";v="132", "Google Chrome";v="132"' },
  { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36', platform: 'macOS', brands: '"Not A(Brand";v="8", "Chromium";v="132", "Google Chrome";v="132"' },
];

const SCREEN_RESOLUTIONS = [
  '1920x1080', '1366x768', '1536x864', '1440x900',
  '1680x1050', '2560x1440', '1600x900', '1280x1024'
];

function saveFingerprints() {
  fs.writeFileSync(FINGERPRINTS_PATH, JSON.stringify(fingerprintsStore, null, 2));
}

function generateFingerprint(accountKey) {
  if (fingerprintsStore[accountKey]) return fingerprintsStore[accountKey];

  const hash = crypto.createHash('sha256').update(accountKey).digest('hex');
  const uaIndex = parseInt(hash.substring(0, 8), 16) % DESKTOP_USER_AGENTS.length;
  const screenIndex = parseInt(hash.substring(8, 16), 16) % SCREEN_RESOLUTIONS.length;
  const selectedUA = DESKTOP_USER_AGENTS[uaIndex];

  const fp = {
    deviceId: crypto.createHash('md5').update(accountKey + '-device').digest('hex'),
    userAgent: selectedUA.ua,
    platform: selectedUA.platform,
    brands: selectedUA.brands,
    screenResolution: SCREEN_RESOLUTIONS[screenIndex],
    hardwareConcurrency: [4, 8, 12, 16][parseInt(hash.substring(16, 18), 16) % 4],
    deviceMemory: [4, 8, 16, 32][parseInt(hash.substring(18, 20), 16) % 4],
    canvasHash: crypto.createHash('sha256').update(accountKey + '-canvas').digest('hex').substring(0, 32),
    webglHash: crypto.createHash('sha256').update(accountKey + '-webgl').digest('hex').substring(0, 32),
    createdAt: new Date().toISOString()
  };

  fingerprintsStore[accountKey] = fp;
  saveFingerprints();
  return fp;
}

// ═══════════════════════════════════════════════════════════
// HTTP CLIENT (per account with stealth headers)
// ═══════════════════════════════════════════════════════════
function createAxiosClient(account, fingerprint) {
  const headers = {
    'accept': 'application/json, text/plain, */*',
    'accept-encoding': 'gzip, deflate, br, zstd',
    'accept-language': 'en-US,en;q=0.9',
    'origin': FRONTEND_ORIGIN,
    'referer': FRONTEND_ORIGIN + '/',
    'sec-ch-ua': fingerprint.brands,
    'sec-ch-ua-mobile': '?0',
    'sec-ch-ua-platform': `"${fingerprint.platform}"`,
    'sec-fetch-dest': 'empty',
    'sec-fetch-mode': 'cors',
    'sec-fetch-site': 'cross-site',
    'user-agent': fingerprint.userAgent,
    'Authorization': `Bearer ${account.token}`
  };

  const clientConfig = {
    baseURL: BASE_URL,
    headers: headers,
    timeout: 30000
  };

  if (account.proxy) {
    const proxyStr = account.proxy.trim();
    if (proxyStr) {
      if (proxyStr.startsWith('socks')) {
        clientConfig.httpsAgent = new SocksProxyAgent(proxyStr);
      } else {
        clientConfig.httpsAgent = new HttpsProxyAgent(proxyStr);
      }
      clientConfig.proxy = false;
    }
  }

  return axios.create(clientConfig);
}

// ═══════════════════════════════════════════════════════════
// EXPONENTIAL BACKOFF RETRY
// ═══════════════════════════════════════════════════════════
async function withRetry(fn, ctx, actionName) {
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      return await fn();
    } catch (err) {
      const status = err.response?.status;
      const msg = err.response?.data?.message || err.message;

      if (status === 401 || status === 403) {
        logger.error(`Auth error (${status}): ${msg}`, { context: ctx });
        throw err;
      }

      if (attempt === MAX_RETRIES) {
        logger.error(`${actionName} failed after ${MAX_RETRIES} retries: ${msg}`, { context: ctx });
        throw err;
      }

      const delay = Math.min(RETRY_BASE_DELAY_MS * Math.pow(2, attempt - 1), RETRY_MAX_DELAY_MS);
      const jittered = Math.round(randomVariation(delay, 30));
      logger.warn(`${actionName} attempt ${attempt}/${MAX_RETRIES} failed (${status || 'network'}). Retry ${(jittered / 1000).toFixed(1)}s...`, { context: ctx });
      await sleep(jittered);
    }
  }
}

// ═══════════════════════════════════════════════════════════
// API FUNCTIONS
// ═══════════════════════════════════════════════════════════
async function getStats(client, ctx) {
  return withRetry(async () => {
    const res = await client.get(ENDPOINTS.stats);
    return res.data;
  }, ctx, 'GetStats');
}

async function getTasks(client, ctx) {
  return withRetry(async () => {
    const res = await client.get(ENDPOINTS.tasks);
    if (res.data && res.data.tasks) return res.data.tasks;
    if (Array.isArray(res.data)) return res.data;
    return [];
  }, ctx, 'GetTasks');
}

async function completeTask(client, ctx, taskId) {
  return withRetry(async () => {
    const res = await client.post(ENDPOINTS.completeTask, { taskId });
    return res.data;
  }, ctx, 'CompleteTask');
}

async function getLeaderboard(client, ctx) {
  return withRetry(async () => {
    const res = await client.get(ENDPOINTS.leaderboard);
    return res.data;
  }, ctx, 'GetLeaderboard');
}

// ═══════════════════════════════════════════════════════════
// DUMMY TRAFFIC (warmup)
// ═══════════════════════════════════════════════════════════
async function doDummyTraffic(client, ctx) {
  logger.info('Warming up session with dummy traffic...', { context: ctx });
  for (const page of DUMMY_PAGES) {
    try {
      await client.get(page);
      await humanDelay(DELAY_DUMMY_TRAFFIC);
    } catch { /* ignore */ }
  }
  await microPause();
}

// ═══════════════════════════════════════════════════════════
// TOKEN UTILITIES
// ═══════════════════════════════════════════════════════════
function isTokenExpired(token) {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64').toString());
    if (payload.exp) return Date.now() >= payload.exp * 1000;
    if (payload.iat) return Date.now() >= (payload.iat + 7 * 24 * 60 * 60) * 1000;
    return false;
  } catch { return true; }
}

function getTokenExpiry(token) {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64').toString());
    if (payload.exp) return new Date(payload.exp * 1000);
    if (payload.iat) return new Date((payload.iat + 7 * 24 * 60 * 60) * 1000);
    return null;
  } catch { return null; }
}

// ═══════════════════════════════════════════════════════════
// MAIN ACCOUNT PROCESSOR (Logic preserved 100%)
// ═══════════════════════════════════════════════════════════
async function processAccount(account, accIndex) {
  const ctx = `Account ${accIndex}`;
  const accState = state.accounts[accIndex - 1];

  accState.status = 'PROCESSING';
  accState.info = 'Starting cycle...';
  renderTable();

  const fingerprint = generateFingerprint(account.name || `acc-${accIndex}`);
  logger.info(`Device: ${fingerprint.deviceId.substring(0, 12)}... | ${fingerprint.platform}`, { context: ctx });

  // Check token
  if (isTokenExpired(account.token)) {
    logger.error('Token expired! Update token in accounts.json', { context: ctx });
    accState.status = 'EXPIRED';
    accState.info = 'Token expired';
    renderTable();
    return;
  }

  const client = createAxiosClient(account, fingerprint);
  let actionCount = 0;

  try {
    // Step 1: Dummy traffic
    await doDummyTraffic(client, ctx);
    actionCount += DUMMY_PAGES.length;

    // Step 2: Get stats
    logger.info('Fetching current stats...', { context: ctx });
    const stats = await getStats(client, ctx);
    await microPause();
    actionCount++;

    if (!stats || !stats.success) {
      logger.error('Failed to fetch stats', { context: ctx });
      accState.status = 'FAILED';
      accState.info = 'Stats fetch failed';
      accState.lastRun = Date.now();
      renderTable();
      return;
    }

    const startBalance = stats.pxpBalance || 0;
    accState.points = startBalance.toString();
    accState.info = `${stats.username} | ${startBalance} PXP | Rank #${stats.rank || '?'}`;
    renderTable();

    logger.success(`User: ${stats.username} | Balance: ${startBalance} PXP | Streak: ${stats.dailyStreak || 0} | Rank: ${stats.rank || '?'}`, { context: ctx });

    // Step 3: Get tasks
    logger.info('Fetching available tasks...', { context: ctx });
    await humanDelay(DELAY_BETWEEN_TASKS);
    const tasksData = await getTasks(client, ctx);
    await microPause();
    actionCount++;

    if (!tasksData || !Array.isArray(tasksData)) {
      logger.error('Failed to fetch tasks', { context: ctx });
      accState.status = 'FAILED';
      accState.info = 'Task fetch failed';
      accState.lastRun = Date.now();
      renderTable();
      return;
    }

    logger.info(`Received ${tasksData.length} tasks from API`, { context: ctx });

    // Filter pending tasks
    const now = new Date();
    const pendingTasks = tasksData.filter(task => {
      if (!task.isActive) return false;
      if (task.status === 'COMPLETED' && task.type !== 'DAILY') return false;
      if (task.status === 'COMPLETED' && task.type === 'DAILY') {
        if (task.completedAt) {
          const completedDate = new Date(task.completedAt).toISOString().split('T')[0];
          const todayUTC = new Date().toISOString().split('T')[0];
          if (completedDate === todayUTC) return false;
        }
      }
      if (task.expiresAt && new Date(task.expiresAt) < now) return false;
      return true;
    });

    logger.info(`Found ${pendingTasks.length} pending tasks out of ${tasksData.length} total`, { context: ctx });

    if (pendingTasks.length === 0) {
      logger.info('All tasks already completed for today!', { context: ctx });
    }

    // Step 4: Complete tasks
    let totalEarned = 0;
    let tasksCompleted = 0;

    for (const task of pendingTasks) {
      if (actionCount >= MAX_ACTIONS_PER_SESSION) {
        logger.warn(`Session limit (${MAX_ACTIONS_PER_SESSION}) reached. Cooldown...`, { context: ctx });
        const cooldownMs = randomVariation(COOLDOWN_MINUTES * 60000, COOLDOWN_VARIATION_PERCENT);
        accState.info = `Cooldown ${Math.round(cooldownMs / 60000)}m...`;
        renderTable();
        await sleep(cooldownMs);
        actionCount = 0;
      }

      logger.info(`Completing: "${task.title}" (${task.type}) +${task.points} PXP`, { context: ctx });
      accState.info = `Task: ${task.title}`;
      renderTable();

      await humanDelay(DELAY_BETWEEN_TASKS);
      await microPause();

      try {
        const result = await completeTask(client, ctx, task.id);
        actionCount++;

        if (result && result.success) {
          const earned = task.points || 0;
          totalEarned += earned;
          tasksCompleted++;
          accState.points = (result.pxpBalance || (startBalance + totalEarned)).toString();
          logger.success(`Done: "${task.title}" +${earned} PXP | Balance: ${result.pxpBalance}`, { context: ctx });
        } else {
          logger.warn(`Task "${task.title}" unexpected response`, { context: ctx });
        }
      } catch (err) {
        const status = err.response?.status;
        const errMsg = err.response?.data?.message || err.message;

        if (status === 401 || status === 403) {
          logger.error('Auth failed. Token needs refresh.', { context: ctx });
          break;
        }
        logger.error(`Failed: "${task.title}": ${errMsg}`, { context: ctx });
      }

      await humanDelay(DELAY_BETWEEN_TASKS);
    }

    // Step 5: Final stats
    await microPause();
    logger.info('Fetching final stats...', { context: ctx });
    let finalStats;
    try { finalStats = await getStats(client, ctx); } catch { finalStats = null; }

    const finalBalance = finalStats?.pxpBalance ?? (startBalance + totalEarned);
    const diff = finalBalance - startBalance;
    accState.points = finalBalance.toString();
    accState.status = 'SUCCESS';
    accState.lastRun = Date.now();
    accState.info = `+${diff} PXP | ${tasksCompleted} tasks done`;

    logger.success(`Cycle complete! Balance: ${finalBalance} PXP (+${diff}) | ${tasksCompleted} tasks`, { context: ctx });

  } catch (err) {
    logger.error(`Critical error: ${err.message}`, { context: ctx });
    accState.status = 'FAILED';
    accState.lastRun = Date.now();
    accState.info = `Error: ${err.message.substring(0, 30)}`;
  }

  renderTable();
}

// ═══════════════════════════════════════════════════════════
// ROBUST SCHEDULER - Daily 08:00 WIB (01:00 UTC)
// ═══════════════════════════════════════════════════════════
function getNextRunTime() {
  const now = new Date();
  const next = new Date(now);
  next.setUTCHours(DAILY_RUN_HOUR_UTC, DAILY_RUN_MINUTE_UTC, 0, 0);

  // If target time already passed today, schedule for tomorrow
  if (next <= now) {
    next.setUTCDate(next.getUTCDate() + 1);
  }

  return next;
}

function getMsUntilNextRun() {
  return getNextRunTime().getTime() - Date.now();
}

async function runAllAccounts(accounts) {
  // Set all to WAITING
  for (let i = 0; i < accounts.length; i++) {
    state.accounts[i].status = 'WAITING';
    state.accounts[i].info = 'Queued...';
  }
  renderTable();

  // Process sequentially
  for (let i = 0; i < accounts.length; i++) {
    await processAccount(accounts[i], i + 1);

    if (i < accounts.length - 1) {
      const delay = randomVariation(DELAY_BETWEEN_ACCOUNTS, DELAY_VARIATION_PERCENT);
      logger.info(`Switching to next account in ${(delay / 1000).toFixed(1)}s...`, { context: 'System' });
      await sleep(delay);
    }
  }

  // Set next run for all
  const nextRun = getNextRunTime();
  for (let i = 0; i < state.accounts.length; i++) {
    state.accounts[i].nextRun = nextRun.getTime();
    if (state.accounts[i].status !== 'EXPIRED') {
      if (state.accounts[i].status !== 'FAILED') {
        state.accounts[i].info = `Next: ${formatDateTime(nextRun)}`;
      }
    }
  }
  renderTable();
}

async function schedulerLoop(accounts) {
  while (state.isRunning) {
    // Run all accounts
    await runAllAccounts(accounts);

    // Calculate wait time until next 08:00 WIB
    const msUntil = getMsUntilNextRun();
    const nextRun = getNextRunTime();

    logger.info(`All done. Next run: ${formatDateTime(nextRun)} WIB (in ${formatDuration(msUntil)})`, { context: 'Scheduler', emoji: '⏰' });

    // Update table
    for (let i = 0; i < state.accounts.length; i++) {
      state.accounts[i].nextRun = nextRun.getTime();
    }
    renderTable();

    // Robust wait: sleep in 5-minute chunks (handles sleep/hibernate)
    while (state.isRunning) {
      const remaining = getNextRunTime().getTime() - Date.now();
      if (remaining <= 0) break;

      const sleepChunk = Math.min(remaining, 5 * 60 * 1000);
      await sleep(sleepChunk);

      // Refresh display every chunk
      const updatedNext = getNextRunTime();
      for (let i = 0; i < state.accounts.length; i++) {
        state.accounts[i].nextRun = updatedNext.getTime();
      }
      renderTable();
    }

    logger.info('Scheduled time reached! Starting new cycle...', { context: 'Scheduler', emoji: '🚀' });
  }
}

// ═══════════════════════════════════════════════════════════
// MAIN ENTRY
// ═══════════════════════════════════════════════════════════
async function main() {
  // Load accounts from accounts.json (the ONLY credential source)
  let accounts;
  try {
    accounts = JSON.parse(fs.readFileSync(ACCOUNTS_PATH, 'utf-8'));
  } catch (err) {
    console.clear();
    console.log(chalk.red('ERROR: Cannot read accounts.json'));
    console.log(chalk.yellow('Copy accounts_tmp.json to accounts.json and fill in your tokens.'));
    process.exit(1);
  }

  if (!accounts || accounts.length === 0) {
    console.log(chalk.red('ERROR: No accounts found in accounts.json'));
    process.exit(1);
  }

  // Initialize state for all accounts
  for (let i = 0; i < accounts.length; i++) {
    state.accounts.push({
      index: i + 1,
      status: 'WAITING',
      points: '-',
      lastRun: null,
      nextRun: null,
      info: 'Initializing...'
    });
  }

  // Initial render
  renderTable();

  logger.info(`Loaded ${accounts.length} account(s)`, { context: 'System', emoji: '📋' });

  // Generate fingerprints
  for (let i = 0; i < accounts.length; i++) {
    const fp = generateFingerprint(accounts[i].name || `acc-${i + 1}`);
    logger.info(`Fingerprint ready | ${fp.deviceId.substring(0, 12)}... | ${fp.platform}`, { context: `Account ${i + 1}` });
  }

  // Start scheduler loop (robust daily 08:00 WIB)
  await schedulerLoop(accounts);
}

// ═══════════════════════════════════════════════════════════
// GRACEFUL SHUTDOWN
// ═══════════════════════════════════════════════════════════
process.on('SIGINT', () => {
  state.isRunning = false;
  console.log('');
  console.log(chalk.yellow('Shutting down gracefully...'));
  saveFingerprints();
  process.exit(0);
});

process.on('unhandledRejection', (err) => {
  logger.error(`Unhandled rejection: ${err.message}`, { context: 'System' });
});

// ═══════════════════════════════════════════════════════════
// START
// ═══════════════════════════════════════════════════════════
main().catch(err => {
  console.error(chalk.red(`Fatal error: ${err.message}`));
  process.exit(1);
});
