
const MASKO_ENGINE = (() => {
  "use strict";

  const SETTINGS = {
    fastEMA: 9,
    slowEMA: 21,
    londonStartUTC: 7,
    londonEndUTC: 12,
    sweepLookback: 10
  };

  function ema(values, period) {
    if (values.length < period) return null;

    const k = 2 / (period + 1);

    let result = values
      .slice(0, period)
      .reduce((a, b) => a + b, 0) / period;

    for (let i = period; i < values.length; i++) {
      result = values[i] * k + result * (1 - k);
    }

    return result;
  }

  function getTrend(candles) {
    if (!Array.isArray(candles) || candles.length < 21) {
      return "WAITING";
    }

    const closes = candles.map(c => c.close);

    const fast = ema(closes, 9);
    const slow = ema(closes, 21);

    const last = closes[closes.length - 1];

    if (fast > slow && last > fast) return "BULLISH";
    if (fast < slow && last < fast) return "BEARISH";

    return "NEUTRAL";
  }

  function getLondonLevels(candles) {
    const london = candles.filter(c => {
      const hour = new Date(c.time).getUTCHours();

      return hour >= SETTINGS.londonStartUTC &&
             hour < SETTINGS.londonEndUTC;
    });

    if (!london.length) {
      return { high: null, low: null };
    }

    return {
      high: Math.max(...london.map(c => c.high)),
      low: Math.min(...london.map(c => c.low))
    };
  }

  function getLiquiditySweep(candles, levels) {
    if (candles.length < 2 || levels.high === null) {
      return "NONE";
    }

    const previous = candles[candles.length - 2];
    const current = candles[candles.length - 1];

    if (
      previous.high <= levels.high &&
      current.high > levels.high &&
      current.close < levels.high
    ) {
      return "BUY-SIDE SWEEP";
    }

    if (
      previous.low >= levels.low &&
      current.low < levels.low &&
      current.close > levels.low
    ) {
      return "SELL-SIDE SWEEP";
    }

    return "NONE";
  }

  function getCandleConfirmation(candle) {
    if (!candle) return "WAITING";

    const body = Math.abs(candle.close - candle.open);
    const upperWick = candle.high - Math.max(candle.open, candle.close);
    const lowerWick = Math.min(candle.open, candle.close) - candle.low;

    const totalRange = candle.high - candle.low;

    if (totalRange <= 0) return "NONE";

    if (
      lowerWick >= body * 2 &&
      lowerWick > upperWick &&
      candle.close > candle.open
    ) {
      return "BULLISH REJECTION";
    }

    if (
      upperWick >= body * 2 &&
      upperWick > lowerWick &&
      candle.close < candle.open
    ) {
      return "BEARISH REJECTION";
    }

    return "NONE";
  }

  function analyse(h1Candles, m5Candles) {
    const trend = getTrend(h1Candles);

    const closes = m5Candles.map(c => c.close);

    const fast = ema(closes, 9);
    const slow = ema(closes, 21);

    const levels = getLondonLevels(m5Candles);

    const sweep = getLiquiditySweep(m5Candles, levels);

    const last = m5Candles[m5Candles.length - 1];

    const candle = getCandleConfirmation(last);

    let entry = "WAITING";
    let signal = "WAIT";

    if (fast !== null && slow !== null && last) {
      if (fast > slow && last.close > fast) {
        entry = "BULLISH";
      } else if (fast < slow && last.close < fast) {
        entry = "BEARISH";
      } else {
        entry = "NEUTRAL";
      }

      if (
        trend === "BULLISH" &&
        entry === "BULLISH" &&
        sweep === "SELL-SIDE SWEEP" &&
        candle === "BULLISH REJECTION"
      ) {
        signal = "BUY";
      }

      if (
        trend === "BEARISH" &&
        entry === "BEARISH" &&
        sweep === "BUY-SIDE SWEEP" &&
        candle === "BEARISH REJECTION"
      ) {
        signal = "SELL";
      }
    }

    return {
      trend,
      entry,
      signal,
      fastEMA: fast,
      slowEMA: slow,
      londonHigh: levels.high,
      londonLow: levels.low,
      liquidity: sweep,
      candleConfirmation: candle
    };
  }

  return {
    ema,
    getTrend,
    getLondonLevels,
    getLiquiditySweep,
    getCandleConfirmation,
    analyse
  };
})();
