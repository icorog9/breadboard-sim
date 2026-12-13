/**
 * Waveform signal analysis & automatic measurement utilities
 * (Vpp, Vrms, Vmax, Vmin, Frequency, Fundamental Phase CH1->CH2, Voltage Gain).
 */

export interface ChannelMeasurements {
  vMax: number;
  vMin: number;
  vPp: number;
  vAvg: number;
  vRmsDc: number;
  vRmsAc: number;
  frequencyHz: number | null;
}

export interface DualChannelMetrics {
  ch1: ChannelMeasurements | null;
  ch2: ChannelMeasurements | null;
  phaseDeg: number | null;
  gainRatio: number | null;
}

/** Extracts steady-state portion (default: second half of transient window) */
function sliceSteadyState(
  time: number[],
  values: number[],
  skipRatio = 0.4,
): { t: number[]; v: number[] } {
  if (time.length < 8) return { t: time, v: values };
  const startIdx = Math.floor(time.length * skipRatio);
  return {
    t: time.slice(startIdx),
    v: values.slice(startIdx),
  };
}

/** Trapezoidal time-weighted mean and RMS over non-uniform SPICE time steps */
export function measureChannel(
  time: number[],
  values: number[],
  skipRatio = 0.4,
): ChannelMeasurements | null {
  if (time.length < 2 || time.length !== values.length) return null;
  const { t, v } = sliceSteadyState(time, values, skipRatio);
  if (t.length < 2) return null;

  let vMax = -Infinity;
  let vMin = Infinity;
  let sumArea = 0;
  let sumSqArea = 0;
  const totalT = t[t.length - 1] - t[0];

  for (let i = 0; i < t.length; i++) {
    if (v[i] > vMax) vMax = v[i];
    if (v[i] < vMin) vMin = v[i];
    if (i > 0) {
      const dt = t[i] - t[i - 1];
      sumArea += 0.5 * (v[i] + v[i - 1]) * dt;
      sumSqArea += 0.5 * (v[i] * v[i] + v[i - 1] * v[i - 1]) * dt;
    }
  }

  const vAvg = totalT > 0 ? sumArea / totalT : v[0];
  const vRmsDc = totalT > 0 ? Math.sqrt(Math.max(0, sumSqArea / totalT)) : Math.abs(v[0]);

  // AC-coupled RMS
  let sumAcSq = 0;
  for (let i = 1; i < t.length; i++) {
    const dt = t[i] - t[i - 1];
    const a = v[i - 1] - vAvg;
    const b = v[i] - vAvg;
    sumAcSq += 0.5 * (a * a + b * b) * dt;
  }
  const vRmsAc = totalT > 0 ? Math.sqrt(Math.max(0, sumAcSq / totalT)) : 0;
  const vPp = vMax - vMin;

  // Rising zero-crossing frequency detection (with hysteresis to ignore tiny noise)
  let frequencyHz: number | null = null;
  if (vPp > 1e-4) {
    const mid = (vMax + vMin) / 2;
    const crossings: number[] = [];
    let armed = v[0] < mid - vPp * 0.1;
    for (let i = 1; i < t.length; i++) {
      if (!armed && v[i] < mid - vPp * 0.1) {
        armed = true;
      } else if (armed && v[i - 1] <= mid && v[i] > mid) {
        const frac = (mid - v[i - 1]) / Math.max(1e-15, v[i] - v[i - 1]);
        crossings.push(t[i - 1] + frac * (t[i] - t[i - 1]));
        armed = false;
      }
    }
    if (crossings.length >= 2) {
      const avgPeriod =
        (crossings[crossings.length - 1] - crossings[0]) / (crossings.length - 1);
      if (avgPeriod > 0) {
        frequencyHz = 1 / avgPeriod;
      }
    }
  }

  return { vMax, vMin, vPp, vAvg, vRmsDc, vRmsAc, frequencyHz };
}

/**
 * Computes fundamental-frequency phasor (Re, Im) at frequency `freqHz`
 * using exact trapezoidal integration over integer number of periods.
 */
function fundamentalPhasor(
  t: number[],
  v: number[],
  freqHz: number,
  vAvg: number,
): { re: number; im: number } {
  const period = 1 / freqHz;
  const totalSpan = t[t.length - 1] - t[0];
  const fullCycles = Math.max(1, Math.floor(totalSpan / period));
  const tEnd = t[0] + fullCycles * period;

  const omega = 2 * Math.PI * freqHz;
  let re = 0;
  let im = 0;

  for (let i = 1; i < t.length; i++) {
    if (t[i - 1] >= tEnd) break;
    const t0 = t[i - 1];
    const t1 = Math.min(t[i], tEnd);
    const dt = t1 - t0;
    if (dt <= 0) continue;

    const v0 = v[i - 1] - vAvg;
    const v1 = v[i] - vAvg;

    const c0 = Math.cos(omega * t0);
    const s0 = Math.sin(omega * t0);
    const c1 = Math.cos(omega * t1);
    const s1 = Math.sin(omega * t1);

    // X(f) = integral x(t) * exp(-j*w*t) dt
    re += 0.5 * (v0 * c0 + v1 * c1) * dt;
    im += 0.5 * (-v0 * s0 - v1 * s1) * dt;
  }

  return { re, im };
}

/**
 * Computes Phase(CH1 -> CH2) in degrees normalized to (-180°, +180°].
 * Positive means CH2 leads CH1; negative means CH2 lags CH1.
 * Example:
 * - Inverting amp (CE / CS / Op-Amp inverting): ±180°
 * - Non-inverting / follower (CC / CD): ~0°
 * - Inverting integrator with square wave input: +90° or -90° depending on sign convention
 */
export function computePhaseDifferenceDeg(
  time: number[],
  ch1Values: number[],
  ch2Values: number[],
  knownFreqHz?: number,
  skipRatio = 0.4,
): number | null {
  const m1 = measureChannel(time, ch1Values, skipRatio);
  const m2 = measureChannel(time, ch2Values, skipRatio);
  if (!m1 || !m2 || m1.vPp < 1e-4 || m2.vPp < 1e-4) return null;

  const freq = knownFreqHz ?? m1.frequencyHz ?? m2.frequencyHz;
  if (!freq || freq <= 0) return null;

  const s1 = sliceSteadyState(time, ch1Values, skipRatio);
  const s2 = sliceSteadyState(time, ch2Values, skipRatio);

  const p1 = fundamentalPhasor(s1.t, s1.v, freq, m1.vAvg);
  const p2 = fundamentalPhasor(s2.t, s2.v, freq, m2.vAvg);

  if (Math.hypot(p1.re, p1.im) < 1e-12 || Math.hypot(p2.re, p2.im) < 1e-12) return null;

  const angle1 = Math.atan2(p1.im, p1.re);
  const angle2 = Math.atan2(p2.im, p2.re);
  let diffDeg = ((angle2 - angle1) * 180) / Math.PI;

  // Normalize to (-180, +180]
  while (diffDeg <= -180) diffDeg += 360;
  while (diffDeg > 180) diffDeg -= 360;
  return diffDeg;
}

export function computeDualChannelMetrics(
  time: number[],
  ch1Values: number[] | null,
  ch2Values: number[] | null,
  knownFreqHz?: number,
): DualChannelMetrics {
  const ch1 = ch1Values ? measureChannel(time, ch1Values) : null;
  const ch2 = ch2Values ? measureChannel(time, ch2Values) : null;
  const phaseDeg =
    ch1Values && ch2Values
      ? computePhaseDifferenceDeg(time, ch1Values, ch2Values, knownFreqHz)
      : null;
  const gainRatio =
    ch1 && ch2 && ch1.vPp > 1e-5 ? ch2.vPp / ch1.vPp : null;

  return { ch1, ch2, phaseDeg, gainRatio };
}
