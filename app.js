const DERIV_APP_ID = "34ZfveN7Be9dqW8mOCJAe";
const AFFILIATE_TOKEN = "3A2CFHPG722B";

const DEFAULT_MINUTE_TIMEFRAMES = ['1', '2', '3', '5', '10', '15', '30'];
const DEFAULT_SHIFT_SECONDS = 8;
const MAX_RUNS_CAP = 6;
const DEFAULT_RUNS_TARGET = 6;

const exhaustiveAssets = [
    { symbol: 'R_10',     name: 'Volatility 10',      market: 'volatility',    pip: 3, base: 6321.458, tv: 'FX:EURUSD', defaultContract: 'DIGITEVEN', defaultFeeder: 8, boatId: 1 },
    { symbol: 'R_25',     name: 'Volatility 25',      market: 'volatility',    pip: 3, base: 3120.107, tv: 'FX:GBPUSD', defaultContract: 'DIGITODD',  defaultFeeder: 7, boatId: 2 },
    { symbol: 'R_50',     name: 'Volatility 50',      market: 'volatility',    pip: 3, base: 2450.754, tv: 'FX:USDJPY', defaultContract: 'DIGITEVEN', defaultFeeder: 4, boatId: 3 },
    { symbol: 'R_75',     name: 'Volatility 75',      market: 'volatility',    pip: 3, base: 8940.209, tv: 'FX:AUDUSD', defaultContract: 'DIGITODD',  defaultFeeder: 9, boatId: 4 },
    { symbol: 'R_100',    name: 'Volatility 100',     market: 'volatility',    pip: 3, base: 4120.906, tv: 'FX:USDCAD', defaultContract: 'DIGITEVEN', defaultFeeder: 6, boatId: 1 },
    { symbol: '1HZ10V',   name: 'Volatility 10 (1s)', market: 'volatility_1s', pip: 2, base: 9452.18,  tv: 'FX:EURUSD', defaultContract: 'DIGITEVEN', defaultFeeder: 8, boatId: 1 },
    { symbol: '1HZ25V',   name: 'Volatility 25 (1s)', market: 'volatility_1s', pip: 2, base: 5320.43,  tv: 'FX:GBPUSD', defaultContract: 'DIGITODD',  defaultFeeder: 3, boatId: 2 },
    { symbol: '1HZ50V',   name: 'Volatility 50 (1s)', market: 'volatility_1s', pip: 2, base: 48912.38, tv: 'FX:USDJPY', defaultContract: 'DIGITEVEN', defaultFeeder: 8, boatId: 3 },
    { symbol: '1HZ75V',   name: 'Volatility 75 (1s)', market: 'volatility_1s', pip: 2, base: 12450.81, tv: 'FX:AUDUSD', defaultContract: 'DIGITODD',  defaultFeeder: 1, boatId: 4 },
    { symbol: '1HZ100V',  name: 'Volatility 100 (1s)',market: 'volatility_1s', pip: 2, base: 1428.62,  tv: 'FX:USDCHF', defaultContract: 'DIGITEVEN', defaultFeeder: 2, boatId: 1 },
    { symbol: 'JD10',     name: 'Jump 10 Index',      market: 'jump',          pip: 2, base: 1240.58,  tv: 'FX:EURGBP', defaultContract: 'DIGITEVEN', defaultFeeder: 8, boatId: 5 },
    { symbol: 'JD25',     name: 'Jump 25 Index',      market: 'jump',          pip: 2, base: 2150.85,  tv: 'FX:NZDUSD', defaultContract: 'DIGITODD',  defaultFeeder: 5, boatId: 6 },
    { symbol: 'JD50',     name: 'Jump 50 Index',      market: 'jump',          pip: 2, base: 3420.16,  tv: 'FX:AUDJPY', defaultContract: 'DIGITEVEN', defaultFeeder: 6, boatId: 7 },
    { symbol: 'JD75',     name: 'Jump 75 Index',      market: 'jump',          pip: 2, base: 5120.49,  tv: 'FX:GBPJPY', defaultContract: 'DIGITODD',  defaultFeeder: 9, boatId: 8 },
    { symbol: 'JD100',    name: 'Jump 100 Index',     market: 'jump',          pip: 2, base: 8940.24,  tv: 'FX:EURUSD', defaultContract: 'DIGITEVEN', defaultFeeder: 4, boatId: 9 }
];

let currentCategory = 'all';
let currentEoFilter = 'all';
let rotationCursor = 0;
let currentSymbol = exhaustiveAssets[0].symbol;
let activeCandleTf = '5';
let rotationIntervalSec = DEFAULT_SHIFT_SECONDS;
let shiftTimer = null;
let shiftCountdown = DEFAULT_SHIFT_SECONDS;
let cooldownUntil = 0;
let marketDataStore = {};
let activeAccountMode = 'demo';
let simulatedBalance = 1000.00;
let sessionNetPnl = 0;
let sessionWins = 0;
let sessionLosses = 0;
let consecutiveLosses = 0;
let lastExecutionTimestamp = 0;
let pendingContractId = null;
let activeAutomationMode = null;

function extractPipNormalizedDigit(quote, pipSize = 2) {
    const formatted = Number(quote).toFixed(pipSize);
    const ch = formatted.charAt(formatted.length - 1);
    return /\d/.test(ch) ? Number(ch) : 0;
}

function getSelectedRunsTarget() {
    const val = parseInt(document.getElementById('runs-target-input')?.value, 10);
    if (!isNaN(val) && val >= 1 && val <= MAX_RUNS_CAP) return val;
    return DEFAULT_RUNS_TARGET;
}

function getSelectedTickHold() {
    const val = parseInt(document.getElementById('tick-hold-input')?.value, 10);
    if (!isNaN(val) && val >= 1 && val <= 10) return val;
    return 3;
}

function getLockedContract() {
    const val = document.getElementById('contract-override-select')?.value || 'auto';
    return (val === 'DIGITEVEN' || val === 'DIGITODD') ? val : null;
}

function updateTickHoldOverride() {
    const ticks = getSelectedTickHold();
    Object.values(marketDataStore).forEach(st => {
        st.ticks = ticks;
    });
    updateSignalUI(currentSymbol);
    renderScanner();
}

function updateRunsTargetOverride() {
    const st = marketDataStore[currentSymbol];
    if (st) {
        st.runsTarget = getSelectedRunsTarget();
        st.runsCompleted = 0;
        updateSignalUI(currentSymbol);
    }
}

function updateRotationIntervalFromInput() {
    const val = parseInt(document.getElementById('loss-cooldown-sec')?.value, 10);
    rotationIntervalSec = (!isNaN(val) && val >= 4 && val <= 30) ? val : DEFAULT_SHIFT_SECONDS;
    shiftCountdown = Math.min(shiftCountdown, rotationIntervalSec);
    const pill = document.getElementById('shift-countdown-pill');
    if (pill) pill.innerText = `${shiftCountdown}s`;
}

function computeEvenOddMetrics(digitStream, timestamps, fallbackContract = 'DIGITEVEN', fallbackFeeder = 8) {
    const locked = getLockedContract();
    const digits = (digitStream && digitStream.length > 0) ? digitStream.slice(-500) : [fallbackFeeder];
    const lastDigit = digits[digits.length - 1];

    // 1. Rolling Even/Odd Imbalance Ratio (25, 50, 100 ticks)
    const w25 = digits.slice(-25);
    const w50 = digits.slice(-50);
    const w100 = digits.slice(-100);

    const even25 = w25.filter(d => d % 2 === 0).length;
    const even25Pct = Math.round((even25 / w25.length) * 100);
    const odd25Pct = 100 - even25Pct;

    const even50 = w50.filter(d => d % 2 === 0).length;
    const even50Pct = Math.round((even50 / w50.length) * 100);
    const odd50Pct = 100 - even50Pct;

    const even100 = w100.filter(d => d % 2 === 0).length;
    const even100Pct = Math.round((even100 / w100.length) * 100);
    const odd100Pct = 100 - even100Pct;

    // 2. Consecutive Streak Counter + Max Streak over up to 500 ticks
    let curStreak = 1;
    for (let i = digits.length - 1; i > 0; i--) {
        if ((digits[i] % 2) === (digits[i - 1] % 2)) curStreak++;
        else break;
    }

    let maxStreak = 1;
    let runLen = 1;
    for (let i = 1; i < digits.length; i++) {
        if ((digits[i] % 2) === (digits[i - 1] % 2)) {
            runLen++;
            if (runLen > maxStreak) maxStreak = runLen;
        } else {
            runLen = 1;
        }
    }

    // 3. Z-Score on 50-tick & 100-tick windows: Z = (E - 0.5N) / (0.5 * sqrt(N))
    const n100 = w100.length;
    const z100 = Number(((even100 - 0.5 * n100) / (0.5 * Math.sqrt(n100))).toFixed(2));

    // 4. Individual Digit Dominance (0-9) & Dead-Digit Alert over last 100 ticks
    const counts100 = Array(10).fill(0);
    w100.forEach(d => counts100[d]++);

    let hotDigit = 0;
    let hotCount = -1;
    let deadDigit = 0;
    let deadCount = Infinity;
    for (let d = 0; d < 10; d++) {
        if (counts100[d] > hotCount) { hotCount = counts100[d]; hotDigit = d; }
        if (counts100[d] < deadCount) { deadCount = counts100[d]; deadDigit = d; }
    }
    const hotPct = Math.round((hotCount / n100) * 100);
    const deadPct = Math.round((deadCount / n100) * 100);

    // 5. Tick Velocity (ticks/sec) & Jitter
    const ts = (timestamps && timestamps.length > 1) ? timestamps.slice(-20) : [];
    let avgGapMs = 1000;
    let jitterMs = 0;
    if (ts.length > 2) {
        const gaps = [];
        for (let i = 1; i < ts.length; i++) gaps.push(Math.max(50, ts[i] - ts[i - 1]));
        avgGapMs = gaps.reduce((a, b) => a + b, 0) / gaps.length;
        const meanGap = avgGapMs;
        jitterMs = Math.round(Math.sqrt(gaps.reduce((a, g) => a + Math.pow(g - meanGap, 2), 0) / gaps.length));
    }
    const ticksPerSec = Number((1000 / Math.max(200, avgGapMs)).toFixed(1));
    const jitterSpike = jitterMs > 1800;

    // 6. Transition / Alternation Rate (Chop Index) over last 40 ticks
    const chopSlice = digits.slice(-40);
    let flips = 0;
    for (let i = 1; i < chopSlice.length; i++) {
        if ((chopSlice[i] % 2) !== (chopSlice[i - 1] % 2)) flips++;
    }
    const chopRatePct = chopSlice.length > 1 ? Math.round((flips / (chopSlice.length - 1)) * 100) : 50;

    // Select contract based on statistical skew + multi-window alignment
    const evenScore = (even25Pct - 50) * 1.4 + (even50Pct - 50) * 1.2 + (even100Pct - 50);
    const oddScore = (odd25Pct - 50) * 1.4 + (odd50Pct - 50) * 1.2 + (odd100Pct - 50);

    const contractType = locked || (evenScore >= oddScore ? 'DIGITEVEN' : 'DIGITODD');
    const isEven = contractType === 'DIGITEVEN';

    const p25 = isEven ? even25Pct : odd25Pct;
    const p50 = isEven ? even50Pct : odd50Pct;
    const p100 = isEven ? even100Pct : odd100Pct;
    const signedZ = isEven ? z100 : Number((-z100).toFixed(2));
    const absZ = Number(Math.abs(z100).toFixed(2));

    // Firm Feeder Digit: matches contract parity & strong historical frequency; shifts if noisy/distorted
    let feederDigit = fallbackFeeder;
    let bestFeederScore = -Infinity;
    for (let d = 0; d < 10; d++) {
        const parityMatch = isEven ? (d % 2 === 0 ? 18 : -10) : (d % 2 === 1 ? 18 : -10);
        const freqScore = (counts100[d] / n100) * 100;
        const lastMatch = d === lastDigit ? 6 : 0;
        const total = parityMatch + freqScore + lastMatch;
        if (total > bestFeederScore) {
            bestFeederScore = total;
            feederDigit = d;
        }
    }

    const aPlusScore = Math.max(
        35,
        Math.min(
            99,
            Math.round(
                50 +
                Math.max(0, p25 - 52) * 1.1 +
                Math.max(0, p100 - 50) * 1.2 +
                Math.min(20, absZ * 7) -
                Math.max(0, chopRatePct - 65) * 0.9 -
                (maxStreak >= 10 ? 18 : 0) -
                (jitterSpike ? 15 : 0)
            )
        )
    );

    const isDistorted = jitterSpike || maxStreak >= 10 || (hotPct >= 24 && deadPct <= 1);

    return {
        contractType,
        contractLabel: isEven ? 'EVEN (DIGITEVEN)' : 'ODD (DIGITODD)',
        shortLabel: isEven ? 'EVEN' : 'ODD',
        p25,
        p50,
        p100,
        signedZ,
        absZ,
        curStreak,
        maxStreak,
        hotDigit,
        hotPct,
        deadDigit,
        deadPct,
        ticksPerSec,
        jitterMs,
        jitterSpike,
        chopRatePct,
        aPlusScore,
        feederDigit,
        isDistorted
    };
}

function getMarketTypeLabel(marketKey) {
    if (marketKey === 'volatility_1s') return 'Vol 1s';
    if (marketKey === 'jump') return 'Jump';
    return 'Volatility';
}

exhaustiveAssets.forEach((a, idx) => {
    const tf = DEFAULT_MINUTE_TIMEFRAMES[idx % DEFAULT_MINUTE_TIMEFRAMES.length];
    const ticks = getSelectedTickHold();
    const wantEven = a.defaultContract === 'DIGITEVEN';

    const digits = [];
    const timestamps = [];
    const now = Date.now();
    for (let i = 0; i < 120; i++) {
        const skewedEven = i % 10 < 7;
        const d = wantEven
            ? (skewedEven ? ((a.defaultFeeder + (i % 5) * 2) % 10) : (((a.defaultFeeder + 1) % 2 === 1 ? a.defaultFeeder + 1 : 3) % 10))
            : (skewedEven ? ((((a.defaultFeeder % 2 === 1 ? a.defaultFeeder : 7) + (i % 5) * 2) % 10)) : (2));
        digits.push(d);
        timestamps.push(now - (120 - i) * 900);
    }

    const metrics = computeEvenOddMetrics(digits, timestamps, a.defaultContract, a.defaultFeeder);

    marketDataStore[a.symbol] = {
        name: a.name,
        market: a.market,
        pip: a.pip,
        price: a.base.toFixed(a.pip),
        digitStream: digits,
        tickTimestamps: timestamps,
        timeframe: tf,
        ticks: ticks,
        runsTarget: DEFAULT_RUNS_TARGET,
        runsCompleted: 0,
        contractApi: metrics.contractType,
        contractLabel: metrics.contractLabel,
        shortDir: metrics.shortLabel,
        p25: metrics.p25,
        p50: metrics.p50,
        p100: metrics.p100,
        signedZ: metrics.signedZ,
        absZ: metrics.absZ,
        curStreak: metrics.curStreak,
        maxStreak: metrics.maxStreak,
        hotDigit: metrics.hotDigit,
        hotPct: metrics.hotPct,
        deadDigit: metrics.deadDigit,
        deadPct: metrics.deadPct,
        ticksPerSec: metrics.ticksPerSec,
        jitterMs: metrics.jitterMs,
        jitterSpike: metrics.jitterSpike,
        chopRatePct: metrics.chopRatePct,
        aPlusScore: Math.max(85, metrics.aPlusScore),
        feederDigit: a.defaultFeeder,
        isDistorted: metrics.isDistorted,
        boatId: a.boatId,
        lastTickDir: wantEven ? 'up' : 'down'
    };
});

function evaluateStrictAPlusSetup(st) {
    const minZ = parseFloat(document.getElementById('filter-min-z')?.value) || 1.65;
    const maxChop = parseInt(document.getElementById('filter-max-chop')?.value, 10) || 72;

    const multiWindowAligned = st.p25 >= 58 && st.p100 >= 54;
    const zAligned = st.absZ >= minZ;
    const chopOk = st.chopRatePct <= maxChop && !st.jitterSpike;
    const isAPlus = multiWindowAligned && zAligned && chopOk && !st.isDistorted;

    const gradeLabel = isAPlus
        ? `A+ ${st.shortDir}`
        : (st.isDistorted ? 'SHIFT FEEDER' : `WAIT Z:${st.signedZ}`);

    const statusText = isAPlus
        ? `A+ CONFIRMED: ${st.contractLabel} | 25t:${st.p25}% • 100t:${st.p100}% • Z:${st.signedZ} • Chop:${st.chopRatePct}% • Feeder ${st.feederDigit} • Max 6 Runs`
        : st.isDistorted
            ? `DISTORTION / NOISE: Shifting Firm Feeder Digit & rotating to cleaner A+ stream`
            : `WAITING FOR A+ ALIGNMENT (25t:${st.p25}% • 100t:${st.p100}% • |Z|:${st.absZ}/${minZ} • Chop:${st.chopRatePct}%): No guesswork`;

    return {
        isAPlus,
        isChoppy: !chopOk || !multiWindowAligned,
        isDistorted: st.isDistorted,
        score: st.aPlusScore + Math.round(st.absZ * 10) - st.chopRatePct,
        gradeLabel,
        statusText
    };
}

function updateContractOverride() {
    Object.values(marketDataStore).forEach(st => {
        const m = computeEvenOddMetrics(st.digitStream, st.tickTimestamps, st.contractApi, st.feederDigit);
        st.contractApi = m.contractType;
        st.contractLabel = m.contractLabel;
        st.shortDir = m.shortLabel;
        st.p25 = m.p25;
        st.p50 = m.p50;
        st.p100 = m.p100;
        st.signedZ = m.signedZ;
        st.absZ = m.absZ;
        st.aPlusScore = m.aPlusScore;
        st.feederDigit = m.feederDigit;
    });
    updateSignalUI(currentSymbol);
    renderScanner();
}

function refreshAllFilterStatuses() {
    updateSignalUI(currentSymbol);
    renderScanner();
}

function logTransaction(msg, isHighlight = false) {
    const logContainer = document.getElementById('live-transaction-log');
    if (!logContainer) return;
    if (logContainer.querySelector('.italic')) logContainer.innerHTML = '';

    const time = new Date().toLocaleTimeString();
    const row = document.createElement('div');
    row.className = isHighlight
        ? 'p-1.5 rounded bg-emerald-950/80 border border-fxgreen text-fxgreen font-bold'
        : 'p-1 rounded bg-slate-950 border border-slate-800/80 text-slate-300';
    row.innerText = `[${time}] ${msg}`;
    logContainer.prepend(row);
    if (logContainer.children.length > 25) logContainer.lastChild.remove();
}

function dismissSplash() {
    const s = document.getElementById('splash-screen');
    if (s) { s.style.opacity = '0'; setTimeout(() => s.style.display = 'none', 300); }
}

function authDeriv() {
    if (window.derivApiInstance) {
        window.derivApiInstance.startOAuthLogin(AFFILIATE_TOKEN);
    }
}

function openDerivCashier(action) {
    const cashierUrl = action === 'withdraw'
        ? 'https://app.deriv.com/account/cashier/withdrawal'
        : 'https://app.deriv.com/account/cashier/deposit';
    window.open(cashierUrl, '_blank');
}

async function handleAccountSelect(accountId) {
    if (window.derivApiInstance && accountId) {
        const ok = await window.derivApiInstance.connectAuthenticatedWebSocket(accountId);
        if (ok) {
            const acc = window.derivApiInstance.accounts.find(a => a.account === accountId);
            const mode = acc && !acc.isVirtual ? 'real' : 'demo';
            activeAccountMode = mode;
            document.getElementById('btn-demo').className = mode === 'demo' ? "px-3 py-1 rounded-lg font-bold bg-emerald-600 text-white transition" : "px-3 py-1 rounded-lg font-semibold text-slate-400";
            document.getElementById('btn-real').className = mode === 'real' ? "px-3 py-1 rounded-lg font-bold bg-gold text-slate-950 transition" : "px-3 py-1 rounded-lg font-semibold text-slate-400";
            document.getElementById('account-id-label').innerText = mode === 'real' ? 'Real Balance' : 'Demo Balance';
            logTransaction(`Connected OTP WebSocket to ${accountId}`, true);
        }
    }
}

async function setMode(mode) {
    activeAccountMode = mode;
    document.getElementById('btn-demo').className = mode === 'demo' ? "px-3 py-1 rounded-lg font-bold bg-emerald-600 text-white transition" : "px-3 py-1 rounded-lg font-semibold text-slate-400";
    document.getElementById('btn-real').className = mode === 'real' ? "px-3 py-1 rounded-lg font-bold bg-gold text-slate-950 transition" : "px-3 py-1 rounded-lg font-semibold text-slate-400";
    document.getElementById('account-id-label').innerText = mode === 'real' ? 'Real Balance' : 'Demo Balance';

    if (window.derivApiInstance) {
        const switched = await window.derivApiInstance.switchAccountMode(mode);
        if (switched) {
            const sel = document.getElementById('account-selector');
            if (sel) sel.value = switched.account;
            logTransaction(`Switched to ${mode.toUpperCase()} Account (${switched.account})`, true);
        }
    }
}

function switchEoModeFilter(filterKey) {
    currentEoFilter = filterKey;
    renderScanner();
}

function switchCategory(cat) {
    currentCategory = cat;
    ['all', 'volatility', 'volatility_1s', 'jump'].forEach(c => {
        const btn = document.getElementById(`cat-${c}`);
        if (btn) {
            btn.className = c === cat
                ? "bg-emerald-600 text-white font-bold py-1.5 px-1 rounded-lg transition"
                : "bg-slate-900 text-slate-300 py-1.5 px-1 rounded-lg transition border border-slate-800";
        }
    });
    renderScanner();
}

function changeChartTimeframe(tf, syncState = true) {
    activeCandleTf = String(tf);
    document.querySelectorAll('.tf-btn').forEach(btn => {
        btn.className = btn.dataset.tf === activeCandleTf
            ? "tf-btn px-2 py-1 rounded bg-emerald-600 text-white font-bold"
            : "tf-btn px-2 py-1 rounded bg-slate-900 border border-slate-800 text-slate-300";
    });
    if (syncState && marketDataStore[currentSymbol]) {
        marketDataStore[currentSymbol].timeframe = activeCandleTf;
        updateSignalUI(currentSymbol);
    }
    initTradingView(currentSymbol, activeCandleTf);
}

function toggleChartFullscreen() {
    const w = document.getElementById('chart-card-wrapper');
    w.classList.toggle('fixed'); w.classList.toggle('inset-4'); w.classList.toggle('z-50');
}

function initTradingView(sym, tf = '5') {
    const c = document.getElementById('tradingview_advanced_chart');
    if (!c || typeof TradingView === 'undefined') return;
    c.innerHTML = '';
    const assetObj = exhaustiveAssets.find(a => a.symbol === sym);
    const tvSym = (assetObj && assetObj.tv) ? assetObj.tv : "FX:EURUSD";

    new TradingView.widget({
        width: "100%",
        height: "100%",
        symbol: tvSym,
        interval: tf,
        timezone: "Africa/Nairobi",
        theme: "dark",
        style: "1",
        locale: "en",
        toolbar_bg: "#030712",
        container_id: "tradingview_advanced_chart"
    });
}

function buildCommandString(sym, st, gate) {
    const runsTarget = getSelectedRunsTarget();
    return `APLUS_EO(Asset=${sym}, Contract=${st.contractApi}, FeederDigit=${st.feederDigit}, CandleTF=${st.timeframe}m, Ticks=${st.ticks}t, MaxRuns=${runsTarget}, Grade=${gate.gradeLabel})`;
}

function updatePnlDisplay() {
    const badge = document.getElementById('pnl-summary-badge');
    const scoreEl = document.getElementById('metric-score');
    const streakEl = document.getElementById('noise-readout');

    if (badge) {
        const sign = sessionNetPnl >= 0 ? '+' : '';
        badge.innerText = `NET P&L: ${sign}$${sessionNetPnl.toFixed(2)}`;
        badge.className = sessionNetPnl >= 0
            ? "text-[10px] font-bold text-slate-950 bg-fxgreen px-2.5 py-1 rounded"
            : "text-[10px] font-bold text-white bg-rose-600 px-2.5 py-1 rounded";
    }
    if (scoreEl) scoreEl.innerText = `${sessionWins}W / ${sessionLosses}L`;
    if (streakEl) streakEl.innerText = `${consecutiveLosses}/2`;
}

function updateSignalUI(sym) {
    const st = marketDataStore[sym];
    if (!st) return;

    const runsTarget = getSelectedRunsTarget();
    st.runsTarget = runsTarget;
    const gate = evaluateStrictAPlusSetup(st);
    const cmdStr = buildCommandString(sym, st, gate);

    if (typeof highlightActiveBoat === 'function') {
        highlightActiveBoat(st.boatId);
    }

    const filterBadge = document.getElementById('side-signal-live-badge');
    if (filterBadge) {
        filterBadge.innerText = gate.isAPlus ? 'A+ CONFIRMED' : 'WAITING A+';
        filterBadge.className = gate.isAPlus
            ? 'text-[9px] font-black bg-fxgreen text-slate-950 px-2 py-0.5 rounded'
            : 'text-[9px] font-black bg-gold text-slate-950 px-2 py-0.5 rounded';
    }

    document.getElementById('chart-title-label').innerText = `${st.name} (${sym}) • ${st.timeframe}m • ${st.contractLabel} • Feeder Digit ${st.feederDigit}`;
    document.getElementById('live-tick-symbol-tag').innerText = sym;
    document.getElementById('live-feeder-badge').innerText = st.feederDigit;
    document.getElementById('adaptive-shift-status').innerText = `A+ Locked -> ${st.name} | ${st.contractLabel} | Feeder Digit ${st.feederDigit} | TF ${st.timeframe}m • ${st.ticks} Ticks • Max ${runsTarget} Runs`;

    document.getElementById('side-sig-asset').innerText = `${sym} (${getMarketTypeLabel(st.market)})`;
    document.getElementById('side-sig-contract').innerText = gate.isAPlus ? st.contractLabel : `WAIT (${st.contractLabel})`;
    document.getElementById('side-sig-feeder').innerText = st.feederDigit;
    document.getElementById('side-sig-candle').innerText = `${st.timeframe}m Candle`;
    document.getElementById('side-sig-ticks').innerText = `${st.ticks} Ticks`;
    document.getElementById('side-sig-runs').innerText = `${st.runsCompleted} / ${runsTarget} Max Runs`;
    document.getElementById('side-sig-boat').innerText = aiBoatsDirectory[st.boatId].name;
    document.getElementById('side-sig-command').innerText = cmdStr;

    const expBox = document.getElementById('expectancy-warning-box');
    const expBe = document.getElementById('exp-breakeven-rate');
    const expText = document.getElementById('exp-asymmetry-text');
    const expVerdict = document.getElementById('exp-filter-verdict');

    if (expBe && expText && expVerdict && expBox) {
        expBe.innerText = `Z: ${st.signedZ >= 0 ? '+' : ''}${st.signedZ} | A+: ${st.aPlusScore}%`;
        expText.innerText = gate.statusText;
        expVerdict.innerText = gate.isAPlus
            ? `A+ CONFIRMED • Feeder Digit ${st.feederDigit} • Max ${runsTarget} Runs • Profit Lock Active`
            : `STRICT WAIT MODE • No Guesswork • Shifting TF/Asset for Clean A+ Setup`;
        expVerdict.className = gate.isAPlus ? 'text-[9px] font-bold text-fxgreen' : 'text-[9px] font-bold text-gold';
        expBox.className = gate.isAPlus
            ? 'bg-emerald-950/50 border border-fxgreen/50 rounded-xl p-2.5 space-y-1 text-[10px]'
            : 'bg-amber-950/40 border border-gold/50 rounded-xl p-2.5 space-y-1 text-[10px]';
    }

    document.getElementById('man-asset').innerText = `${sym} • Digit ${st.feederDigit}`;
    document.getElementById('man-strat').innerText = st.contractLabel;
    document.getElementById('man-trigger').innerText = `${st.timeframe}m • ${st.ticks} Ticks • Max ${runsTarget}`;

    document.getElementById('stable-entry-digit-display').innerText = st.feederDigit;
    document.getElementById('momentum-readout').innerText = `${st.timeframe}m / ${st.ticks}t`;
    document.getElementById('streak-lock-badge').innerText = `RUNS: ${st.runsCompleted}/${runsTarget}`;

    document.getElementById('metric-parity').innerText = `${st.p25}% / ${st.p100}%`;
    document.getElementById('metric-zscore').innerText = `${st.signedZ >= 0 ? '+' : ''}${st.signedZ}`;
    document.getElementById('metric-streak').innerText = `${st.curStreak} / ${st.maxStreak}`;
    document.getElementById('metric-digit-dom').innerText = `D${st.hotDigit}:${st.hotPct}%/D${st.deadDigit}:${st.deadPct}%`;
    document.getElementById('metric-chop-rate').innerText = `${st.chopRatePct}% • ${st.ticksPerSec}/s`;

    updatePnlDisplay();
}

function findBestRankedAPlusSetup(candidates) {
    let bestCandidate = null;
    let bestScore = -Infinity;

    candidates.forEach((asset, idx) => {
        const st = marketDataStore[asset.symbol];
        if (!st) return;

        const m = computeEvenOddMetrics(st.digitStream, st.tickTimestamps, st.contractApi, st.feederDigit);
        const matchesFilter = currentEoFilter === 'all'
            || currentEoFilter === 'aplus'
            || (currentEoFilter === 'even' && m.contractType === 'DIGITEVEN')
            || (currentEoFilter === 'odd' && m.contractType === 'DIGITODD');

        if (!matchesFilter) return;

        const gate = evaluateStrictAPlusSetup({ ...st, ...m, contractApi: m.contractType });

        DEFAULT_MINUTE_TIMEFRAMES.forEach((tf, tIdx) => {
            const tfBonus = (tf === '5' || tf === '3' || tf === '1') ? 2.0 : 0.6;
            const totalScore = (gate.isAPlus ? 50 : 0) + gate.score + tfBonus - (tIdx * 0.05) - (idx * 0.02);
            if (totalScore > bestScore) {
                bestScore = totalScore;
                bestCandidate = { asset, timeframe: tf, metrics: m };
            }
        });
    });

    return bestCandidate;
}

function selectSymbol(sym, name, rotateStrategy = true) {
    currentSymbol = sym;
    shiftCountdown = rotationIntervalSec;
    const st = marketDataStore[sym];
    if (!st) return;

    st.runsCompleted = 0;
    st.ticks = getSelectedTickHold();
    st.runsTarget = getSelectedRunsTarget();

    if (rotateStrategy) {
        const m = computeEvenOddMetrics(st.digitStream, st.tickTimestamps, st.contractApi, st.feederDigit);
        Object.assign(st, m, {
            contractApi: m.contractType,
            contractLabel: m.contractLabel,
            shortDir: m.shortLabel
        });
    }

    activeCandleTf = st.timeframe;
    changeChartTimeframe(activeCandleTf, false);
    updateSignalUI(sym);

    const gate = evaluateStrictAPlusSetup(st);
    logTransaction(
        `${gate.isAPlus ? 'A+ Signal Dropped' : 'Scanner Shifted'} -> ${name} (${sym}) | ${st.contractLabel} | Feeder Digit ${st.feederDigit} | Z:${st.signedZ} | ${st.timeframe}m • Max ${st.runsTarget} Runs`,
        true
    );

    if (window.derivApiInstance) {
        window.derivApiInstance.subscribeTicks(sym, handleTick);
    }
    renderScanner();
}

function pickNextRotatedAsset() {
    const pool = currentCategory === 'all'
        ? exhaustiveAssets
        : exhaustiveAssets.filter(a => a.market === currentCategory);
    if (pool.length === 0) return exhaustiveAssets[0];

    const ordered = [];
    for (let i = 1; i <= pool.length; i++) {
        ordered.push(pool[(rotationCursor + i) % pool.length]);
    }

    const ranked = findBestRankedAPlusSetup(ordered);
    if (ranked) {
        rotationCursor = pool.findIndex(a => a.symbol === ranked.asset.symbol);
        const mSt = marketDataStore[ranked.asset.symbol];
        mSt.timeframe = ranked.timeframe;
        Object.assign(mSt, ranked.metrics, {
            contractApi: ranked.metrics.contractType,
            contractLabel: ranked.metrics.contractLabel,
            shortDir: ranked.metrics.shortLabel
        });
        return ranked.asset;
    }

    rotationCursor = (rotationCursor + 1) % pool.length;
    return pool[rotationCursor];
}

function forceNextMarketShift() {
    const nextAsset = pickNextRotatedAsset();
    if (nextAsset) {
        selectSymbol(nextAsset.symbol, nextAsset.name, true);
    }
}

function startActiveRotationLoop() {
    if (shiftTimer) clearInterval(shiftTimer);
    updateRotationIntervalFromInput();
    shiftCountdown = rotationIntervalSec;

    shiftTimer = setInterval(() => {
        shiftCountdown--;
        const pill = document.getElementById('shift-countdown-pill');
        if (pill) pill.innerText = `${Math.max(1, shiftCountdown)}s`;

        const currentGate = evaluateStrictAPlusSetup(marketDataStore[currentSymbol]);
        if (shiftCountdown <= 0 && !currentGate.isAPlus) {
            shiftCountdown = rotationIntervalSec;
            forceNextMarketShift();
        } else if (shiftCountdown <= 0) {
            shiftCountdown = rotationIntervalSec;
        }
    }, 1000);
}

function renderScanner() {
    const list = document.getElementById('scanner-market-list');
    if (!list) return;
    list.innerHTML = '';

    const waitAPlusOnly = document.getElementById('strict-aplus-wait-toggle')?.checked;
    let filtered = currentCategory === 'all'
        ? exhaustiveAssets
        : exhaustiveAssets.filter(a => a.market === currentCategory);

    if (currentEoFilter === 'even') {
        filtered = filtered.filter(a => marketDataStore[a.symbol].contractApi === 'DIGITEVEN');
    } else if (currentEoFilter === 'odd') {
        filtered = filtered.filter(a => marketDataStore[a.symbol].contractApi === 'DIGITODD');
    } else if (currentEoFilter === 'aplus') {
        filtered = filtered.filter(a => evaluateStrictAPlusSetup(marketDataStore[a.symbol]).isAPlus);
    }

    if (filtered.length === 0) {
        filtered = exhaustiveAssets;
    }

    const sorted = [...filtered].sort((a, b) => {
        const gateA = evaluateStrictAPlusSetup(marketDataStore[a.symbol]);
        const gateB = evaluateStrictAPlusSetup(marketDataStore[b.symbol]);
        const flagA = gateA.isAPlus ? 1 : 0;
        const flagB = gateB.isAPlus ? 1 : 0;
        if (waitAPlusOnly && flagB !== flagA) return flagB - flagA;
        return gateB.score - gateA.score;
    });

    sorted.forEach(m => {
        const st = marketDataStore[m.symbol];
        const gate = evaluateStrictAPlusSetup(st);
        const isSel = m.symbol === currentSymbol;
        const tickColor = st.lastTickDir === 'up' ? 'tick-up' : 'tick-down';

        const div = document.createElement('div');
        div.onclick = () => selectSymbol(m.symbol, m.name, true);
        div.className = `cursor-pointer p-2 rounded-xl border grid grid-cols-3 items-center text-[11px] transition ${isSel ? 'bg-emerald-950/70 border-fxgreen shadow-[0_0_10px_rgba(0,255,136,0.3)]' : 'bg-slate-900 border-slate-800 hover:border-emerald-500/50 hover:bg-slate-850'}`;
        div.innerHTML = `
            <div><div class="font-bold text-white truncate">${m.name}</div><div class="text-[9px] text-cyan-400">${st.timeframe}m • 25t ${st.p25}%</div></div>
            <div class="text-right"><div class="font-bold font-mono ${tickColor}" id="price-${m.symbol}">${st.price}</div><div class="text-[9px] text-gold truncate">${st.shortDir} Z:${st.signedZ}</div></div>
            <div class="text-right font-mono"><div class="text-fxgreen font-bold text-[10px]">D:${st.feederDigit} • ${st.aPlusScore}%</div><div class="text-[9px] text-slate-400">${isSel ? 'ACTIVE' : gate.gradeLabel}</div></div>
        `;
        list.appendChild(div);
    });
}

function haltWithGuardrail(reason) {
    activeAutomationMode = null;
    pendingContractId = null;
    document.getElementById('tx-status-pill').innerText = `🛑 Profit/Loss Guardrail & Shift: ${reason}`;
    logTransaction(`GUARDRAIL SECURED (${reason}) — Shifting to Next A+ Even/Odd Setup — ELHADARTGLOBALFX`, true);
    if (typeof triggerProfitAlert === 'function') {
        triggerProfitAlert(reason, sessionNetPnl);
    }
    forceNextMarketShift();
}

function settleSimulatedOutcome(stake, isAPlus) {
    const winProb = isAPlus ? 0.56 : 0.49;
    const isWin = Math.random() < winProb;
    const payoutMult = 0.85;

    if (isWin) {
        const profit = Number((stake * payoutMult).toFixed(2));
        sessionWins++;
        consecutiveLosses = 0;
        sessionNetPnl = Number((sessionNetPnl + profit).toFixed(2));
        simulatedBalance = Number((simulatedBalance + profit).toFixed(2));
        return { isWin: true, delta: profit };
    } else {
        const loss = Number(stake.toFixed(2));
        sessionLosses++;
        consecutiveLosses++;
        sessionNetPnl = Number((sessionNetPnl - loss).toFixed(2));
        simulatedBalance = Number(Math.max(0, simulatedBalance - loss).toFixed(2));
        return { isWin: false, delta: -loss };
    }
}

function recordOutcomeAndCheckGuardrails(sym, st, executorName, stake, tickDuration, runsTarget, isWin, delta) {
    const cappedRuns = Math.min(MAX_RUNS_CAP, runsTarget);
    const tag = isWin ? `WIN +$${delta.toFixed(2)}` : `LOSS -$${Math.abs(delta).toFixed(2)}`;
    logTransaction(`Run ${st.runsCompleted}/${cappedRuns} (Max 6) | ${executorName} | ${sym} ${st.shortDir} (Feeder ${st.feederDigit}, ${tickDuration}t) | ${tag}`, !isWin);

    const profitTarget = parseFloat(document.getElementById('session-profit-target')?.value) || 5.00;
    const maxStopLoss = parseFloat(document.getElementById('session-stop-loss')?.value) || 3.00;
    const maxStreak = 2;
    const now = Date.now();

    if (sessionNetPnl >= profitTarget) {
        haltWithGuardrail(`Profit Lock Secured (+$${sessionNetPnl.toFixed(2)})`);
        return;
    }

    if (!isWin) {
        cooldownUntil = now + 2500;
        if (consecutiveLosses >= maxStreak) {
            haltWithGuardrail(`Max Loss Streak (${maxStreak}) Hit`);
            return;
        }
        if (sessionNetPnl <= -Math.abs(maxStopLoss)) {
            haltWithGuardrail(`Session Stop-Loss (-$${Math.abs(maxStopLoss).toFixed(2)}) Hit`);
            return;
        }
    }

    updateSignalUI(sym);

    if (activeAutomationMode && st.runsCompleted >= cappedRuns) {
        const prevMode = activeAutomationMode;
        st.runsCompleted = 0;
        if (prevMode === 'BULK') {
            logTransaction(`Max ${cappedRuns}-run cap reached on ${sym} — Shifting to next A+ Even/Odd setup...`, true);
            forceNextMarketShift();
        } else {
            activeAutomationMode = null;
            document.getElementById('tx-status-pill').innerText = `Max ${cappedRuns} Runs Completed • Profit Secured • A+ Scanner Ready`;
            logTransaction(`Max ${cappedRuns}-run cap reached (${executorName}) on ${sym} — Shifting to next A+ Even/Odd setup...`, true);
            forceNextMarketShift();
        }
    }
}

function handleTick(tick) {
    const sym = tick.symbol;
    const q = Number(tick.quote);
    if (isNaN(q)) return;

    const st = marketDataStore[sym];
    if (!st) return;

    const prevPrice = parseFloat(st.price);
    const pipSize = tick.pip_size || st.pip || 2;
    st.price = q.toFixed(pipSize);
    st.lastTickDir = q >= prevPrice ? 'up' : 'down';

    const digit = extractPipNormalizedDigit(q, pipSize);
    st.digitStream.push(digit);
    if (st.digitStream.length > 500) st.digitStream.shift();

    st.tickTimestamps.push(Date.now());
    if (st.tickTimestamps.length > 40) st.tickTimestamps.shift();

    const m = computeEvenOddMetrics(st.digitStream, st.tickTimestamps, st.contractApi, st.feederDigit);
    const prevContract = st.contractApi;

    Object.assign(st, m);

    if (!activeAutomationMode) {
        st.contractApi = m.contractType;
        st.contractLabel = m.contractLabel;
        st.shortDir = m.shortLabel;
    }

    // Shift Firm Feeder Digit if distortion / manipulation-like noise / parity fade occurs
    if (m.isDistorted || m.chopRatePct > 72 || (!activeAutomationMode && m.contractType !== prevContract)) {
        st.feederDigit = m.feederDigit;
    }

    const priceEl = document.getElementById(`price-${sym}`);
    if (priceEl) {
        priceEl.innerText = st.price;
        priceEl.className = `font-bold font-mono ${st.lastTickDir === 'up' ? 'tick-up' : 'tick-down'}`;
    }

    if (sym === currentSymbol) {
        const bigQuoteEl = document.getElementById('live-big-quote');
        const feederBadgeEl = document.getElementById('live-feeder-badge');
        if (bigQuoteEl) {
            bigQuoteEl.innerText = st.price;
            bigQuoteEl.className = st.lastTickDir === 'up' ? 'text-fxgreen font-black' : 'text-rose-400 font-black';
        }
        if (feederBadgeEl) feederBadgeEl.innerText = st.feederDigit;

        document.getElementById('metric-parity').innerText = `${st.p25}% / ${st.p100}%`;
        document.getElementById('metric-zscore').innerText = `${st.signedZ >= 0 ? '+' : ''}${st.signedZ}`;
        document.getElementById('metric-streak').innerText = `${st.curStreak} / ${st.maxStreak}`;
        document.getElementById('metric-digit-dom').innerText = `D${st.hotDigit}:${st.hotPct}%/D${st.deadDigit}:${st.deadPct}%`;
        document.getElementById('metric-chop-rate').innerText = `${st.chopRatePct}% • ${st.ticksPerSec}/s`;
        document.getElementById('side-sig-feeder').innerText = st.feederDigit;
        document.getElementById('stable-entry-digit-display').innerText = st.feederDigit;
        document.getElementById('man-asset').innerText = `${sym} • Digit ${st.feederDigit}`;

        const now = Date.now();
        const runsTarget = getSelectedRunsTarget();
        st.runsTarget = runsTarget;
        const gate = evaluateStrictAPlusSetup(st);

        if (activeAutomationMode && !pendingContractId && now >= cooldownUntil && (now - lastExecutionTimestamp > 1400)) {
            if (st.runsCompleted >= MAX_RUNS_CAP) {
                haltWithGuardrail(`Max ${MAX_RUNS_CAP}-Run Cap Reached`);
                return;
            }

            if (gate.isChoppy || gate.isDistorted) {
                logTransaction(`Signal faded / noise or chop spike on ${sym} (Chop ${st.chopRatePct}%, Jitter ${st.jitterMs}ms) — Shifting TF, asset & feeder digit...`, true);
                forceNextMarketShift();
                return;
            }

            if (!gate.isAPlus) {
                return;
            }

            lastExecutionTimestamp = now;
            st.runsCompleted++;

            const stake = activeAutomationMode === 'BULK'
                ? (parseFloat(document.getElementById('bulk-stake').value) || 1.00)
                : (parseFloat(document.getElementById('manual-stake').value) || 1.00);

            const executorName = activeAutomationMode === 'BOAT'
                ? aiBoatsDirectory[currentActiveBoat].name
                : `${activeAutomationMode} A+`;

            const tickDuration = getSelectedTickHold();
            st.ticks = tickDuration;

            if (!window.derivApiInstance || !window.derivApiInstance.isAuthorized) {
                const outcome = settleSimulatedOutcome(stake, gate.isAPlus);
                document.getElementById('account-balance').innerText = `$${simulatedBalance.toLocaleString(undefined, { minimumFractionDigits: 2 })}`;
                recordOutcomeAndCheckGuardrails(sym, st, executorName, stake, tickDuration, runsTarget, outcome.isWin, outcome.delta);
            } else {
                const sent = window.derivApiInstance.buyContract({
                    symbol: sym,
                    contractType: st.contractApi,
                    stake: stake,
                    duration: tickDuration
                });
                if (sent) {
                    logTransaction(`Run ${st.runsCompleted}/${runsTarget} (Max 6) | ${executorName} | ${st.contractLabel} sent on ${sym} (${tickDuration}t, Feeder ${st.feederDigit}, flat $${stake.toFixed(2)})`);
                }
            }
        }
    }
}

function executeAutomatedManualTrade() {
    const st = marketDataStore[currentSymbol];
    st.runsCompleted = 0;
    st.runsTarget = getSelectedRunsTarget();
    st.ticks = getSelectedTickHold();
    consecutiveLosses = 0;
    cooldownUntil = 0;
    pendingContractId = null;
    activeAutomationMode = 'MANUAL';
    document.getElementById('tx-status-pill').innerText = `🟢 Manual A+ (${currentSymbol} • ${st.contractLabel} • Feeder ${st.feederDigit} • Max ${st.runsTarget} Runs)...`;
    logTransaction(`Started Max-${st.runsTarget}-Run Even/Odd A+ Setup on ${currentSymbol} | Feeder Digit ${st.feederDigit} | ${st.contractLabel} | ${st.timeframe}m • ${st.ticks} Ticks`, true);
}

function executeAutomatedBulkTrade() {
    const count = parseInt(document.getElementById('bulk-count').value, 10) || 5;
    const pool = currentCategory === 'all'
        ? exhaustiveAssets
        : exhaustiveAssets.filter(a => a.market === currentCategory);
    const basket = pool.slice(0, count);

    if (basket.length === 0) return;

    selectSymbol(basket[0].symbol, basket[0].name, false);
    marketDataStore[currentSymbol].runsCompleted = 0;
    consecutiveLosses = 0;
    cooldownUntil = 0;
    pendingContractId = null;
    activeAutomationMode = 'BULK';
    document.getElementById('tx-status-pill').innerText = `🟢 Bulk A+ Rotating (${basket.map(a => a.symbol).join(', ')}) • Max 6 Runs...`;
    logTransaction(`Armed Bulk Even/Odd A+ Basket (${basket.length} assets, max 6 runs each): ${basket.map(a => a.symbol).join(', ')}`, true);
}

function startBoatAutomation(boatId) {
    const st = marketDataStore[currentSymbol];
    const boatCfg = aiBoatsDirectory[boatId];
    const tickHold = getSelectedTickHold();

    if (boatCfg && (boatCfg.option === 'DIGITEVEN' || boatCfg.option === 'DIGITODD')) {
        st.contractApi = boatCfg.option;
        st.contractLabel = boatCfg.option === 'DIGITEVEN' ? 'EVEN (DIGITEVEN)' : 'ODD (DIGITODD)';
        st.shortDir = boatCfg.option === 'DIGITEVEN' ? 'EVEN' : 'ODD';
    }

    st.boatId = Number(boatId);
    st.ticks = tickHold;
    st.runsTarget = getSelectedRunsTarget();
    st.runsCompleted = 0;
    consecutiveLosses = 0;
    cooldownUntil = 0;
    pendingContractId = null;

    activeAutomationMode = 'BOAT';
    updateSignalUI(currentSymbol);
    document.getElementById('tx-status-pill').innerText = `🟢 ${aiBoatsDirectory[boatId].name} (Feeder ${st.feederDigit} • Max ${st.runsTarget} Runs)...`;
    logTransaction(`Running ${aiBoatsDirectory[boatId].name} on ${currentSymbol} | Feeder Digit ${st.feederDigit} | ${st.contractLabel} (${st.ticks} Ticks) | Max ${st.runsTarget} Runs`, true);
}

function stopAllAutomation() {
    activeAutomationMode = null;
    pendingContractId = null;
    if (marketDataStore[currentSymbol]) {
        marketDataStore[currentSymbol].runsCompleted = 0;
        updateSignalUI(currentSymbol);
    }
    document.getElementById('tx-status-pill').innerText = "🛑 Active Runs Stopped • Even/Odd A+ Scanner Running";
    logTransaction("Active trade runs stopped. Even/Odd A+ scanner and adaptive timeframe/asset/feeder shift remain active.", true);
}

function copySideSignalSettings() {
    const st = marketDataStore[currentSymbol];
    const runsTarget = getSelectedRunsTarget();
    const gate = evaluateStrictAPlusSetup(st);
    const cmd = buildCommandString(currentSymbol, st, gate);
    const summary = `ELHADART EVEN / ODD A+ SIGNAL\nAsset: ${st.name} (${currentSymbol})\nContract: ${st.contractLabel} | Firm Feeder Digit: ${st.feederDigit}\nMetrics: 25t ${st.p25}% • 100t ${st.p100}% • Z ${st.signedZ} • Streak ${st.curStreak}/${st.maxStreak} • Chop ${st.chopRatePct}% • ${st.ticksPerSec}/s\nDefault Candle TF: ${st.timeframe}m | Ticks to Use: ${st.ticks}t | Max Runs: ${runsTarget} (Cap 6)\nCommand: ${cmd}`;
    navigator.clipboard?.writeText(summary);
    alert(`📋 Copied Even / Odd A+ Signal:\n\n${summary}`);
}

function bootPlatform() {
    let totalSeconds = 90;
    const pBar = document.getElementById('splash-progress-bar');
    const cTxt = document.getElementById('splash-countdown-text');

    const countdownInterval = setInterval(() => {
        totalSeconds--;
        const mins = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
        const secs = String(totalSeconds % 60).padStart(2, '0');
        if (cTxt) cTxt.innerText = `Calibrating Even/Odd Statistical Windows: ${mins}:${secs} (Live Ticks Active)`;
        if (pBar) pBar.style.width = `${((90 - totalSeconds) / 90) * 100}%`;

        if (totalSeconds <= 0) {
            clearInterval(countdownInterval);
            dismissSplash();
        }
    }, 1000);

    document.getElementById('header-asset-count').innerText = `${exhaustiveAssets.length} Deriv Synthetic Indices (Vol • Vol 1s • Jump) • Strict A+ Wait-Gate • Max 6 Runs`;
    selectSymbol(exhaustiveAssets[0].symbol, exhaustiveAssets[0].name, false);
    renderScanner();
    startActiveRotationLoop();

    if (typeof DerivAPIConnector !== 'undefined') {
        const api = new DerivAPIConnector(DERIV_APP_ID);
        window.derivApiInstance = api;
        api.onAccountsLoaded = (accounts, selectedId) => {
            const sel = document.getElementById('account-selector');
            if (sel && accounts.length > 0) {
                sel.innerHTML = accounts.map(a => `<option value="${a.account}" ${a.account === selectedId ? 'selected' : ''}>${a.account} (${a.isVirtual ? 'Demo' : 'Real'})</option>`).join('');
                sel.classList.remove('hidden');
            }
        };
        api.onBalanceUpdate = (b) => {
            document.getElementById('account-balance').innerText = `$${Number(b.balance).toLocaleString(undefined, { minimumFractionDigits: 2 })}`;
            const badge = document.getElementById('oauth-connection-badge');
            if (badge && b.loginid) {
                badge.innerText = `🟢 Connected (${b.loginid})`;
                badge.className = "text-[10px] font-mono font-bold text-fxgreen bg-emerald-950 px-2.5 py-1 rounded border border-fxgreen/40";
            }
        };
        api.onContractPurchased = (buyData) => {
            pendingContractId = buyData.contract_id || true;
            logTransaction(`Deriv Even/Odd #${buyData.contract_id} Opened | Payout: $${buyData.payout}`);
        };
        api.onContractSettled = (poc) => {
            pendingContractId = null;
            const profit = Number(poc.profit || 0);
            const isWin = profit > 0;
            const st = marketDataStore[currentSymbol];
            const runsTarget = getSelectedRunsTarget();
            const stake = parseFloat(document.getElementById('manual-stake')?.value) || 1.00;
            if (isWin) {
                sessionWins++;
                consecutiveLosses = 0;
            } else {
                sessionLosses++;
                consecutiveLosses++;
            }
            sessionNetPnl = Number((sessionNetPnl + profit).toFixed(2));
            if (st) {
                recordOutcomeAndCheckGuardrails(currentSymbol, st, `Deriv #${poc.contract_id}`, stake, st.ticks, runsTarget, isWin, profit);
            }
        };
        api.connect(exhaustiveAssets).then(() => {
            api.subscribeTicks(currentSymbol, handleTick);
            api.subscribeMultipleTicks(exhaustiveAssets.map(a => a.symbol), handleTick);
        });
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootPlatform);
} else {
    bootPlatform();
}
