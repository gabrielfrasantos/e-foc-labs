export type FaultName = 'offset' | 'gain' | 'deadTime';

// How often each fault repeats in one electrical turn
export const rippleOrder: Readonly<Record<FaultName, number>> = { offset: 1, gain: 2, deadTime: 6 };

export const bumpsPerTurn = (fault: FaultName, polePairs: number) => rippleOrder[fault] * polePairs;

// Hz
export const rippleFrequency = (fault: FaultName, polePairs: number, rpm: number) => (bumpsPerTurn(fault, polePairs) * rpm) / 60;
