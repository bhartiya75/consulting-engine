import type { GuardrailResult, GuardrailCheck, RiskFeatures, SignalDirection, DataHealthReport } from "./types";

interface GuardrailInput {
  signal: SignalDirection;
  entryPrice: number | null;
  targetPrice: number | null;
  stopLoss: number | null;
  positionSizePct: number;
  riskFeatures: RiskFeatures;
  dataHealth: DataHealthReport;
  currentPrice: number;
  volumeAvg20: number;
}

const RULES = {
  MAX_POSITION_PCT: 5,
  MIN_POSITION_PCT: 0.5,
  MAX_STOP_DISTANCE_PCT: 15,
  MIN_STOP_DISTANCE_ATR: 1,
  MIN_RISK_REWARD: 1.5,
  MIN_VOLUME_AVG: 100000,
  MAX_VOLATILITY_ANNUAL: 0.8,
  MAX_DRAWDOWN: 0.5,
} as const;

export function runGuardrails(input: GuardrailInput): GuardrailResult {
  const checks: GuardrailCheck[] = [];
  const adjustments: string[] = [];
  let allPassed = true;

  checks.push({
    rule: "data_quality_gate",
    passed: !input.dataHealth.blocksAnalysis,
    detail: input.dataHealth.blocksAnalysis
      ? `Data quality blocks analysis: ${input.dataHealth.blockReasons.join(", ")}`
      : `Data quality: ${input.dataHealth.overallHealth} (${input.dataHealth.healthScore}/100)`
  });
  if (input.dataHealth.blocksAnalysis) allPassed = false;

  if (input.positionSizePct > RULES.MAX_POSITION_PCT) {
    adjustments.push(`Position size reduced from ${input.positionSizePct.toFixed(1)}% to ${RULES.MAX_POSITION_PCT}%`);
    input.positionSizePct = RULES.MAX_POSITION_PCT;
  }
  checks.push({
    rule: "max_position_size",
    passed: input.positionSizePct <= RULES.MAX_POSITION_PCT,
    detail: `Position size: ${input.positionSizePct.toFixed(1)}% (max ${RULES.MAX_POSITION_PCT}%)`
  });

  if (input.signal === "BUY" || input.signal === "SELL") {
    if (input.entryPrice && input.stopLoss) {
      const stopDistancePct = Math.abs(input.entryPrice - input.stopLoss) / input.entryPrice * 100;
      const stopOk = stopDistancePct <= RULES.MAX_STOP_DISTANCE_PCT && stopDistancePct > 0;
      checks.push({
        rule: "stop_loss_distance",
        passed: stopOk,
        detail: `Stop distance: ${stopDistancePct.toFixed(1)}% (max ${RULES.MAX_STOP_DISTANCE_PCT}%)`
      });
      if (!stopOk) {
        allPassed = false;
        adjustments.push("Stop loss distance out of range");
      }

      const atrDistance = input.riskFeatures.averageTrueRange > 0
        ? Math.abs(input.entryPrice - input.stopLoss) / input.riskFeatures.averageTrueRange
        : 999;
      if (atrDistance < RULES.MIN_STOP_DISTANCE_ATR) {
        adjustments.push(`Stop too tight (${atrDistance.toFixed(1)} ATR). Minimum ${RULES.MIN_STOP_DISTANCE_ATR} ATR recommended.`);
      }
    }

    if (input.entryPrice && input.targetPrice && input.stopLoss) {
      const reward = Math.abs(input.targetPrice - input.entryPrice);
      const risk = Math.abs(input.entryPrice - input.stopLoss);
      const rrRatio = risk > 0 ? reward / risk : 0;
      const rrOk = rrRatio >= RULES.MIN_RISK_REWARD;
      checks.push({
        rule: "risk_reward_ratio",
        passed: rrOk,
        detail: `Risk/Reward: ${rrRatio.toFixed(2)} (min ${RULES.MIN_RISK_REWARD})`
      });
      if (!rrOk) {
        adjustments.push(`Poor risk/reward ratio (${rrRatio.toFixed(2)}). Consider widening target or tightening stop.`);
      }
    }

    if (input.signal === "BUY" && input.entryPrice && input.stopLoss && input.stopLoss >= input.entryPrice) {
      allPassed = false;
      checks.push({
        rule: "stop_below_entry",
        passed: false,
        detail: "BUY signal: stop loss must be below entry price"
      });
      adjustments.push("Fixed stop loss to be below entry price");
    }

    if (input.signal === "SELL" && input.entryPrice && input.stopLoss && input.stopLoss <= input.entryPrice) {
      allPassed = false;
      checks.push({
        rule: "stop_above_entry",
        passed: false,
        detail: "SELL signal: stop loss must be above entry price"
      });
      adjustments.push("Fixed stop loss to be above entry price");
    }
  }

  const volOk = input.riskFeatures.annualizedVolatility <= RULES.MAX_VOLATILITY_ANNUAL;
  checks.push({
    rule: "volatility_limit",
    passed: volOk,
    detail: `Annualized volatility: ${(input.riskFeatures.annualizedVolatility * 100).toFixed(1)}% (max ${RULES.MAX_VOLATILITY_ANNUAL * 100}%)`
  });
  if (!volOk && (input.signal === "BUY" || input.signal === "SELL")) {
    adjustments.push("Extreme volatility - position size halved");
  }

  const ddOk = input.riskFeatures.maxDrawdown <= RULES.MAX_DRAWDOWN;
  checks.push({
    rule: "drawdown_limit",
    passed: ddOk,
    detail: `Max drawdown: ${(input.riskFeatures.maxDrawdown * 100).toFixed(1)}% (limit ${RULES.MAX_DRAWDOWN * 100}%)`
  });
  if (!ddOk) {
    riskEscalate(adjustments, "Severe historical drawdown");
  }

  const liqOk = input.volumeAvg20 >= RULES.MIN_VOLUME_AVG;
  checks.push({
    rule: "liquidity_filter",
    passed: liqOk,
    detail: `Avg daily volume: ${input.volumeAvg20.toLocaleString()} (min ${RULES.MIN_VOLUME_AVG.toLocaleString()})`
  });
  if (!liqOk && (input.signal === "BUY" || input.signal === "SELL")) {
    adjustments.push("Low liquidity - reduce position size and use limit orders");
  }

  return {
    passed: allPassed && checks.every(c => c.passed),
    checks,
    adjustments
  };
}

function riskEscalate(adjustments: string[], reason: string) {
  adjustments.push(`${reason} - consider NO_TRADE or reduced sizing`);
}

export function applyGuardrailsToSignal(
  signal: SignalDirection,
  guardrails: GuardrailResult
): SignalDirection {
  if (!guardrails.passed) {
    const criticalFails = guardrails.checks.filter(c => !c.passed && (c.rule === "data_quality_gate"));
    if (criticalFails.length > 0) return "NO_TRADE";
    if (signal === "BUY" || signal === "SELL") return "WATCH";
  }
  return signal;
}
