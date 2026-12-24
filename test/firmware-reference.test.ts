import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { measureDisturbance } from '../src/metrics/disturbance';
import { Drive, ticksPerMillisecond } from '../src/sim/drive';
import { teknicM2310 } from '../src/sim/motor';

interface Row {
  readonly speed: number;
  readonly currentQ: number;
}

const loadAtMs = 300;
const endMs = 750;

function readReference(name: string): Row[] {
  const text = readFileSync(new URL(`reference/${name}.csv`, import.meta.url), 'utf8');
  return text.trim().split('\n').slice(1).map((line) => {
    const [, speed, currentQ] = line.split(',').map(Number);
    return { speed: speed!, currentQ: currentQ! };
  });
}

// The firmware adds a ±0.5 A, 50 Hz square wave on the d axis for its online identification. The labs leave it out.
const excitation = (outerSample: number) => (Math.floor(outerSample / 10) % 2 === 0 ? 0.5 : -0.5);

function replay(loadTorque: number, speedBandwidth: number): Row[] {
  const drive = new Drive({ motor: teknicM2310, speedBandwidth, currentBandwidth: 2000, integral: true });
  drive.speedReference = 20;
  const rows: Row[] = [{ speed: 0, currentQ: 0 }];
  drive.tick(); // the firmware's control loop runs once in the tick that enables it
  for (let tick = 1; tick <= endMs * ticksPerMillisecond; tick += 1) {
    if (tick === loadAtMs * ticksPerMillisecond) drive.plant.loadTorque = loadTorque;
    drive.tick();
    if ((tick + 1) % ticksPerMillisecond === 0) drive.directCurrentReference = excitation((tick + 1) / ticksPerMillisecond);
    if (tick % ticksPerMillisecond === 0) rows.push({ speed: drive.plant.speed, currentQ: drive.currentQ });
  }
  return rows;
}

const largestGap = (left: Row[], right: Row[], key: keyof Row) => Math.max(...left.map((row, i) => Math.abs(row[key] - right[i]![key])));

const window = (rows: Row[]) => rows.slice(loadAtMs, loadAtMs + 400).map((row) => row.speed);

describe.each([
  { name: 'load-2mNm', loadTorque: 0.002, bandwidth: 100, speedGap: 0.005, currentGap: 0.001 },
  { name: 'load-minus-2mNm', loadTorque: -0.002, bandwidth: 100, speedGap: 0.005, currentGap: 0.001 },
  { name: 'load-2mNm-slow', loadTorque: 0.002, bandwidth: 50, speedGap: 0.005, currentGap: 0.001 },
  { name: 'load-500mNm', loadTorque: 0.5, bandwidth: 100, speedGap: 0.01, currentGap: 0.002 },
])('against the e-foc firmware, $name', ({ name, loadTorque, bandwidth, speedGap, currentGap }) => {
  const reference = readReference(name);
  const simulated = replay(loadTorque, bandwidth);

  test('follows the recorded speed and current', () => {
    expect(simulated).toHaveLength(reference.length);
    expect(largestGap(reference, simulated, 'speed')).toBeLessThan(speedGap);
    expect(largestGap(reference, simulated, 'currentQ')).toBeLessThan(currentGap);
  });

  test('measures the same deviation and recovery', () => {
    const expected = measureDisturbance(window(reference), 20, 0.25);
    const actual = measureDisturbance(window(simulated), 20, 0.25);
    expect(actual.maxDeviation / expected.maxDeviation).toBeCloseTo(1, 2);
    expect(Math.abs(actual.recoveryMs! - expected.recoveryMs!)).toBeLessThanOrEqual(1);
  });
});
