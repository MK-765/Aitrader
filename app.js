
"use strict";

const $ = id => document.getElementById(id);

let running = false;
let timer = null;

let price = 2650;
let prices = [];
let m5Candles = [];
let h1Candles = [];

let balance = 1000;
let initialBalance = 1000;

let position = null;
let history = [];
let wins = 0;
let losses = 0;

let demoDirection = 1;

function generateCandle(previous, minutes) {
  const movement = (Math.random() - 0.48) * 2.4;
  const open = previous;
  const close = Math.max(1, open + movement);

  return {
    time: Date.now(),
    open,
    close,
    high: Math.max(open, close) + Math.random() * 0.6,
    low: Math.min(open, close) - Math.random() * 0.6
  };
}

function addCandle() {
  const candle = generateCandle(price, 5);

  price = candle.close;

  m5Candles.push(candle);
  prices.push(price);

  if (m5Candles.length > 500) m5Candles.shift();
  if (prices.length > 150) prices.shift();

  render();
  drawChart();
}

function buildInitialData() {
  let current = 2650;

  const now = Date.now();

  for (let i = 100; i >= 0; i--) {
    const movement = (Math.random() - 0.5) * 2;
    const open = current;

    current = Math.max(1, current + movement);

    const candle = {
      time: now - i * 5 * 60 * 1000,
      open,
      close: current,
      high: Math.max(open, current) + Math.random() * 0.5,
      low: Math.min(open, current) - Math.random() * 0.5
    };

    m5Candles.push(candle);
    prices.push(current);
  }

  price = current;

  let hourlyPrice = 2650;

  for (let i = 100; i >= 0; i--) {
    const movement = (Math.random() - 0.5) * 4;
    const open = hourlyPrice;

    hourlyPrice = Math.max(1, hourlyPrice + movement);

    h1Candles.push({
      time: now - i * 60 * 60 * 1000,
      open,
      close: hourlyPrice,
      high: Math.max(open, hourlyPrice) + Math.random(),
      low: Math.min(open, hourlyPrice) - Math.random()
    });
  }
}

function updateMarketAnalysis() {
  const result = MASKO_ENGINE.analyse(
    h1Candles,
    m5Candles
  );

  $("trend").textContent = result.trend;
  $("entryConfirmation").textContent = result.entry;

  $("londonHigh").textContent =
    result.londonHigh === null
      ? "--"
      : "$" + result.londonHigh.toFixed(2);

  $("londonLow").textContent =
    result.londonLow === null
      ? "--"
      : "$" + result.londonLow.toFixed(2);

  $("liquidity").textContent = result.liquidity;

  $("candleConfirmation").textContent =
    result.candleConfirmation;

  $("signal").textContent = result.signal;

  $("signal").className =
    "metric " +
    (result.signal === "BUY"
      ? "green"
      : result.signal === "SELL"
      ? "red"
      : "gold");

  $("emaInfo").textContent =
    result.fastEMA === null
      ? "Waiting for EMA data"
      : "EMA 9: $" + result.fastEMA.toFixed(2) +
        " | EMA 21: $" + result.slowEMA.toFixed(2);

  return result;
}

function startBot() {
  if (running) return;

  running = true;

  $("botStatus").textContent = "RUNNING";
  $("connection").textContent =
    "Paper trading simulation running";

  timer = setInterval(tick, 3000);

  tick();
}

function stopBot() {
  running = false;

  clearInterval(timer);
  timer = null;

  $("botStatus").textContent = "STOPPED";
  $("connection").textContent = "Bot stopped";
}

function tick() {
  if (!running) return;

  if (Math.random() < 0.4) {
    demoDirection *= -1;
  }

  const candle = generateCandle(price, 5);

  price = candle.close;

  m5Candles.push(candle);
  prices.push(price);

  if (m5Candles.length > 500) m5Candles.shift();
  if (prices.length > 150) prices.shift();

  // Update H1 only after twelve M5 candles.
  if (m5Candles.length % 12 === 0) {
    const recent = m5Candles.slice(-12);

    const h1 = {
      time: recent[0].time,
      open: recent[0].open,
      close: recent[recent.length - 1].close,
      high: Math.max(...recent.map(c => c.high)),
      low: Math.min(...recent.map(c => c.low))
    };

    h1Candles.push(h1);

    if (h1Candles.length > 500) h1Candles.shift();
  }

  $("priceSource").textContent =
    "SIMULATED DEMO PRICE";

  const result = updateMarketAnalysis();

  if (position) {
    checkExit();
  } else {
    if (result.signal === "BUY") {
      openPosition("BUY");
    }

    if (result.signal === "SELL") {
      openPosition("SELL");
    }
  }

  render();
  drawChart();
}

function openPosition(direction) {
  if (position) return;

  const size = Number($("size").value);
  const sl = Number($("sl").value);
  const tp = Number($("tp").value);

  if (
    !Number.isFinite(size) ||
    !Number.isFinite(sl) ||
    !Number.isFinite(tp) ||
    size <= 0 ||
    sl <= 0 ||
    tp <= 0
  ) {
    $("connection").textContent =
      "Invalid trading settings";

    return;
  }

  position = {
    direction,
    entry: price,
    size,
    stop: direction === "BUY"
      ? price - sl
      : price + sl,
    target: direction === "BUY"
      ? price + tp
      : price - tp
  };

  render();
}

function checkExit() {
  if (!position) return;

  const p = position;

  const stopped =
    p.direction === "BUY"
      ? price <= p.stop
      : price >= p.stop;

  const targeted =
    p.direction === "BUY"
      ? price >= p.target
      : price <= p.target;

  if (stopped || targeted) {
    closePosition();
  }
}

function closePosition() {
  if (!position) return;

  const p = position;

  const profit =
    (p.direction === "BUY"
      ? price - p.entry
      : p.entry - price) * p.size;

  balance += profit;

  history.unshift({
    time: new Date().toLocaleTimeString(),
    direction: p.direction,
    entry: p.entry,
    exit: price,
    profit
  });

  if (profit >= 0) {
    wins++;
  } else {
    losses++;
  }

  position = null;

  render();
}

function manualTrade(direction) {
  if (position) {
    $("connection").textContent =
      "Close current position first";

    return;
  }

  openPosition(direction);
}

function resetBot() {
  stopBot();

  balance = 1000;
  initialBalance = 1000;

  position = null;
  history = [];

  wins = 0;
  losses = 0;

  prices = [];
  m5Candles = [];
  h1Candles = [];

  price = 2650;
  demoDirection = 1;

  buildInitialData();

  $("connection").textContent =
    "Paper account reset";

  updateMarketAnalysis();
  render();
  drawChart();
}

function render() {
  $("price").textContent =
    "$" + price.toFixed(2);

  $("botStatus").textContent =
    running ? "RUNNING" : "STOPPED";

  $("balance").textContent =
    "$" + balance.toFixed(2);

  const openPnl = position
    ? (position.direction === "BUY"
        ? price - position.entry
        : position.entry - price) * position.size
    : 0;

  const totalPnl =
    balance - initialBalance + openPnl;

  $("pnl").textContent =
    (totalPnl >= 0 ? "+$" : "-$") +
    Math.abs(totalPnl).toFixed(2);

  $("pnl").className =
    "metric " + (totalPnl >= 0 ? "green" : "red");

  $("equity").textContent =
    "$" + (balance + openPnl).toFixed(2);

  $("position").textContent =
    position ? position.direction : "NONE";

  $("positionInfo").textContent =
    position
      ? "Entry $" + position.entry.toFixed(2) +
        " | SL $" + position.stop.toFixed(2) +
        " | TP $" + position.target.toFixed(2)
      : "No open trade";

  $("trades").textContent = history.length;
  $("wins").textContent = wins;
  $("losses").textContent = losses;

  $("winrate").textContent =
    history.length
      ? (wins / history.length * 100).toFixed(1) + "%"
      : "0%";

  $("history").innerHTML = history.length
    ? history.map(t =>
      `<tr>
        <td>${t.time}</td>
        <td>${t.direction}</td>
        <td>$${t.entry.toFixed(2)}</td>
        <td>$${t.exit.toFixed(2)}</td>
        <td class="${t.profit >= 0 ? "green" : "red"}">
          ${t.profit >= 0 ? "+" : ""}$${t.profit.toFixed(2)}
        </td>
        <td>${t.profit >= 0 ? "WIN" : "LOSS"}</td>
      </tr>`
    ).join("")
    : '<tr><td colspan="6">No trades yet</td></tr>';
}

function drawChart() {
  const canvas = $("chart");
  const ctx = canvas.getContext("2d");

  const w = canvas.width;
  const h = canvas.height;

  ctx.clearRect(0, 0, w, h);

  if (prices.length < 2) return;

  const min = Math.min(...prices) - 1;
  const max = Math.max(...prices) + 1;

  const range = max - min || 1;

  ctx.strokeStyle = "#31415e";

  for (let i = 1; i < 5; i++) {
    const y = i * h / 5;

    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  ctx.strokeStyle = "#f6c453";
  ctx.lineWidth = 3;

  ctx.beginPath();

  prices.forEach((p, i) => {
    const x = i * w / (prices.length - 1);
    const y = h - ((p - min) / range) * h;

    if (i === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  });

  ctx.stroke();
}

// Connect dashboard buttons.
$("startButton").addEventListener("click", startBot);
$("stopButton").addEventListener("click", stopBot);
$("resetButton").addEventListener("click", resetBot);

$("buyButton").addEventListener("click", () => {
  manualTrade("BUY");
});

$("sellButton").addEventListener("click", () => {
  manualTrade("SELL");
});

// This version intentionally uses simulated prices only.
$("mode").addEventListener("change", () => {
  $("mode").value = "demo";
  $("modeStatus").textContent = "SIMULATED PRICES";
  $("modeNote").textContent =
    "This development version uses simulated prices only.";
  $("priceSource").textContent = "DEMO PRICE";
  $("connection").textContent =
    "Live feed disabled during engine testing.";
});

resetBot();
