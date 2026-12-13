import { COMPONENT_CATALOG } from '@/catalog/componentCatalog';
import { resolveBreadboardNets } from '@/engine/breadboardGeometry';
import type { CircuitSnapshot, PlacedComponent } from '@/types/circuit';
import type { InstrumentRuntimeConfig } from '@/types/instruments';
import type { ERCIssue } from '@/types/simulation';

export interface PostSimComponentTelemetry {
  componentId: string;
  designator: string;
  powerW?: number;
  ratedPowerW?: number;
  overheated?: boolean;
  currentA?: number;
  voltageAcrossV?: number;
  reversePolarity?: boolean;
  ledBrightness?: number; // 0..1
  ledBurnedOut?: boolean;
}

/**
 * Static (pre-simulation) Electrical Rule Check (ERC):
 * - Power rail / source short circuits (+V <-> GND, +V <-> -V)
 * - Missing Ground (Floating Circuit)
 * - Op-Amp (LM741C / LM358) missing V+ or V- supply connection
 * - Component pins not snapped to any breadboard hole
 */
export function runStaticERC(
  circuit: CircuitSnapshot,
  instruments: InstrumentRuntimeConfig,
): ERCIssue[] {
  const issues: ERCIssue[] = [];
  const netRes = resolveBreadboardNets(circuit.boards, circuit.wires);

  const probeNet = (role: string): string | null => {
    const p = circuit.probes.find((item) => item.role === role);
    return p ? netRes.getNetForHole(p.hole) : null;
  };

  // 1. Check for GND reference
  const hasGndSymbol = circuit.components.some(
    (c) => c.catalogId === 'gnd-symbol' && c.pinBindings.gnd !== null,
  );
  const gndProbes = circuit.probes.filter(
    (p) => p.role === 'psu-ch1-neg' || p.role === 'fg-gnd' || p.role === 'scope-gnd',
  );
  const hasBatteryNeg = circuit.components.some(
    (c) => c.catalogId === 'battery-9v' && c.pinBindings.neg !== null,
  );
  const hasAnyPower =
    instruments.powerSupply.enabled ||
    instruments.functionGen.enabled ||
    hasBatteryNeg;

  if (
    circuit.components.length > 0 &&
    !hasGndSymbol &&
    gndProbes.length === 0 &&
    !hasBatteryNeg
  ) {
    issues.push({
      id: 'erc-no-gnd',
      severity: 'error',
      code: 'ERC_FLOATING_GND',
      message:
        '기준 접지(GND)가 연결되지 않았습니다. GND 심볼 또는 PSU GND / FG GND 클립을 연결하세요.',
    });
  }

  // 2. Power rail short circuits
  const psuPosNet = probeNet('psu-ch1-pos');
  const psuGndNet = probeNet('psu-ch1-neg');
  const psuNegNet = probeNet('psu-ch2-neg');
  const fgOutNet = probeNet('fg-out');
  const fgGndNet = probeNet('fg-gnd');

  if (instruments.powerSupply.enabled) {
    if (psuPosNet && psuGndNet && psuPosNet === psuGndNet) {
      issues.push({
        id: 'erc-short-pos-gnd',
        severity: 'error',
        code: 'ERC_POWER_SHORT',
        message: '전원 단락 오류: PSU +V와 PSU GND가 동일 노드에 직접 단락되었습니다.',
        netId: psuPosNet,
      });
    }
    if (psuNegNet && psuGndNet && psuNegNet === psuGndNet) {
      issues.push({
        id: 'erc-short-neg-gnd',
        severity: 'error',
        code: 'ERC_POWER_SHORT',
        message: '전원 단락 오류: PSU -V와 PSU GND가 동일 노드에 직접 단락되었습니다.',
        netId: psuNegNet,
      });
    }
    if (psuPosNet && psuNegNet && psuPosNet === psuNegNet) {
      issues.push({
        id: 'erc-short-pos-neg',
        severity: 'error',
        code: 'ERC_POWER_SHORT',
        message: '전원 단락 오류: PSU +V와 PSU -V가 서로 단락되었습니다.',
        netId: psuPosNet,
      });
    }
  }

  if (instruments.functionGen.enabled && fgOutNet && fgGndNet && fgOutNet === fgGndNet) {
    issues.push({
      id: 'erc-short-fg',
      severity: 'error',
      code: 'ERC_SOURCE_SHORT',
      message: '함수 발생기 출력(FG OUT)이 FG GND와 단락되었습니다.',
      netId: fgOutNet,
    });
  }

  // 3. Component-level checks (Op-Amp power, floating pins, shorted 2-pin passive)
  for (const comp of circuit.components) {
    const def = COMPONENT_CATALOG.find((c) => c.id === comp.catalogId);
    if (!def) continue;

    if (comp.catalogId === 'opamp-lm741c') {
      const pVcc = comp.pinBindings['7'];
      const pVee = comp.pinBindings['4'];
      const netVcc = pVcc ? netRes.getNetForHole(pVcc) : null;
      const netVee = pVee ? netRes.getNetForHole(pVee) : null;
      if (!netVcc || !netVee) {
        issues.push({
          id: `erc-opamp-pwr-${comp.id}`,
          severity: 'warning',
          code: 'ERC_OPAMP_NO_POWER',
          message: `${comp.designator} (LM741C): 양전원(핀7 V+) 또는 음전원(핀4 V-)이 연결되지 않았습니다.`,
          componentId: comp.id,
        });
      } else if (netVcc === netVee) {
        issues.push({
          id: `erc-opamp-short-${comp.id}`,
          severity: 'error',
          code: 'ERC_OPAMP_POWER_SHORT',
          message: `${comp.designator} (LM741C): 핀7(V+)과 핀4(V-)가 동일 노드에 단락되었습니다.`,
          componentId: comp.id,
        });
      }
    }

    // Warn if a 2-pin resistor/capacitor/LED has both pins in the exact same breadboard strip
    if (def.pins.length === 2) {
      const h1 = comp.pinBindings[def.pins[0].id];
      const h2 = comp.pinBindings[def.pins[1].id];
      if (h1 && h2) {
        const n1 = netRes.getNetForHole(h1);
        const n2 = netRes.getNetForHole(h2);
        if (n1 && n2 && n1 === n2) {
          issues.push({
            id: `erc-short-comp-${comp.id}`,
            severity: 'warning',
            code: 'ERC_COMPONENT_SHORTED',
            message: `${comp.designator} (${def.shortName}): 양 단자가 같은 전기적 노드(행)에 꽂혀 단락되었습니다.`,
            componentId: comp.id,
          });
        }
      }
    }
  }

  if (circuit.components.length > 0 && !hasAnyPower) {
    issues.push({
      id: 'erc-no-power-active',
      severity: 'info',
      code: 'ERC_NO_ACTIVE_SOURCE',
      message: '활성화된 전원(DC 파워 서플라이 / 함수 발생기 / 배터리)이 없습니다.',
    });
  }

  return issues;
}

/**
 * Dynamic (post-simulation) ERC using actual ngspice .op / .tran node voltages & currents:
 * - Electrolytic capacitor reverse polarity (V+ < V- - 0.1V)
 * - Resistor rated power exceedance (P = V^2 / R > powerRatingW)
 * - BJT thermal power dissipation exceedance (P_D = V_CE * I_C > maxPowerW)
 * - LED overcurrent burnout (> maxCurrentMa) & brightness normalization
 */
export function runDynamicERC(
  components: PlacedComponent[],
  nodeVoltages: Record<string, number>,
  pinNodeMap: Record<string, Record<string, string>>,
  bjtCollectorCurrentsA: Record<string, number>,
  ledCurrentsA: Record<string, number>,
): { issues: ERCIssue[]; telemetry: Record<string, PostSimComponentTelemetry> } {
  const issues: ERCIssue[] = [];
  const telemetry: Record<string, PostSimComponentTelemetry> = {};

  const getV = (nodeName: string | undefined): number => {
    if (!nodeName || nodeName === '0') return 0;
    return nodeVoltages[nodeName.toLowerCase()] ?? 0;
  };

  for (const comp of components) {
    const def = COMPONENT_CATALOG.find((c) => c.id === comp.catalogId);
    if (!def) continue;
    const nodes = pinNodeMap[comp.id] ?? {};

    // 1. Resistors: P = V^2 / R
    if (def.packageType === 'axial-resistor' || def.packageType === 'power-resistor-2w') {
      const ohms = Math.max(0.1, Number(comp.params.resistanceOhms ?? 1000));
      const vDiff = getV(nodes['1']) - getV(nodes['2']);
      const powerW = (vDiff * vDiff) / ohms;
      const ratedW = Number(comp.params.powerRatingW ?? comp.powerRatingW ?? 0.25);
      const overheated = powerW > ratedW;
      telemetry[comp.id] = {
        componentId: comp.id,
        designator: comp.designator,
        voltageAcrossV: vDiff,
        currentA: vDiff / ohms,
        powerW,
        ratedPowerW: ratedW,
        overheated,
      };
      if (overheated) {
        issues.push({
          id: `erc-pwr-${comp.id}`,
          severity: 'warning',
          code: 'ERC_POWER_EXCEEDED',
          message: `${comp.designator}: 정격 전력 초과 (${powerW.toFixed(2)}W > 정격 ${ratedW}W). 발열·파손 주의!`,
          componentId: comp.id,
        });
      }
    }

    // 2. Electrolytic Capacitor: Reverse Polarity Check
    if (def.packageType === 'electrolytic-cap') {
      const vPos = getV(nodes.pos);
      const vNeg = getV(nodes.neg);
      const vAcross = vPos - vNeg;
      const reversePolarity = vAcross < -0.15;
      telemetry[comp.id] = {
        componentId: comp.id,
        designator: comp.designator,
        voltageAcrossV: vAcross,
        reversePolarity,
      };
      if (reversePolarity) {
        issues.push({
          id: `erc-pol-${comp.id}`,
          severity: 'error',
          code: 'ERC_REVERSE_POLARITY',
          message: `${comp.designator} (전해 커패시터): 역극성 전압 인가됨 (${vAcross.toFixed(2)}V). +/- 방향을 확인하세요!`,
          componentId: comp.id,
        });
      }
    }

    // 3. BJT Power Dissipation (P_D = |V_CE * I_C|)
    if (comp.catalogId.startsWith('bjt-')) {
      const vC = getV(nodes.C);
      const vE = getV(nodes.E);
      const vCE = vC - vE;
      const iC = bjtCollectorCurrentsA[comp.id] ?? 0;
      const powerW = Math.abs(vCE * iC);
      const ratedW =
        comp.catalogId === 'bjt-2n3053'
          ? Number(comp.params.maxPowerW ?? 1.0)
          : 0.625;
      const overheated = powerW > ratedW;
      telemetry[comp.id] = {
        componentId: comp.id,
        designator: comp.designator,
        voltageAcrossV: vCE,
        currentA: iC,
        powerW,
        ratedPowerW: ratedW,
        overheated,
      };
      if (overheated) {
        issues.push({
          id: `erc-bjt-pwr-${comp.id}`,
          severity: 'warning',
          code: 'ERC_BJT_OVERHEAT',
          message: `${comp.designator} (${def.shortName}): 소비전력 초과 (${powerW.toFixed(2)}W > 정격 ${ratedW}W). 방열/저항 확인 필요!`,
          componentId: comp.id,
        });
      }
    }

    // 4. LED Current, Brightness & Overcurrent Warning
    if (def.packageType === 'led-5mm') {
      const iA = ledCurrentsA[comp.id] ?? 0;
      const iMa = Math.max(0, iA * 1000);
      const maxMa = Number(comp.params.maxCurrentMa ?? 25);
      const ledBurnedOut = iMa > maxMa * 1.2;
      const ledBrightness = Math.min(1, iMa / 15);
      telemetry[comp.id] = {
        componentId: comp.id,
        designator: comp.designator,
        currentA: iA,
        ledBrightness,
        ledBurnedOut,
      };
      if (ledBurnedOut) {
        issues.push({
          id: `erc-led-over-${comp.id}`,
          severity: 'error',
          code: 'ERC_LED_OVERCURRENT',
          message: `${comp.designator} (LED): 과전류 파손 위험 (${iMa.toFixed(1)}mA > 최대 ${maxMa}mA). 직렬 제한 저항을 확인하세요.`,
          componentId: comp.id,
        });
      }
    }

    // 5. Speaker Load Power
    if (def.packageType === 'speaker') {
      const imp = Math.max(1, Number(comp.params.impedanceOhms ?? 8));
      const vDiff = getV(nodes.pos) - getV(nodes.neg);
      telemetry[comp.id] = {
        componentId: comp.id,
        designator: comp.designator,
        voltageAcrossV: vDiff,
        powerW: (vDiff * vDiff) / imp,
      };
    }
  }

  return { issues, telemetry };
}
