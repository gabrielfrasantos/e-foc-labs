import '@fontsource-variable/literata';

interface Lab {
  readonly name: string;
  readonly teaches: string;
  readonly path?: string;
}

const labs: readonly Lab[] = [
  { name: 'Transforms', teaches: 'Three phase currents become two steady numbers, if you use the electrical angle.', path: 'labs/transforms/index.html' },
  { name: 'Alignment', teaches: 'A swinging rotor stands still twice per swing, exactly where it is most wrong.', path: 'labs/alignment/index.html' },
  { name: 'Current step', teaches: 'With a free rotor, the good controller fails its test and a bad one passes.', path: 'labs/current-step/index.html' },
  { name: 'Delay and margin', teaches: 'A simulation without the delay approves a loop that oscillates on the real drive.', path: 'labs/delay/index.html' },
  { name: 'True against measured', teaches: 'The controller can see a perfect current while the torque is wrong.', path: 'labs/true-torque/index.html' },
  { name: 'Offset, gain and dead time', teaches: 'Each hardware error leaves ripple at its own frequency. A faster loop cleans the log, not the torque.', path: 'labs/ripple/index.html' },
  { name: 'Load step', teaches: 'A recovery test that never leaves its band has measured nothing.', path: 'labs/load-step/index.html' },
  { name: 'Saturation', teaches: 'An integral that keeps adding at the limit makes the motor race afterwards.', path: 'labs/saturation/index.html' },
  { name: 'Identification', teaches: 'Datasheet values are line to line. The factors of 2 and √3 matter.' },
];

document.getElementById('labs')!.innerHTML = labs
  .map(({ name, teaches, path }, i) => `<li><b>${i + 1}. ${path ? `<a href="${path}">${name}</a>` : name}</b><span>${teaches}</span><span class="soft">${path ? 'Ready' : 'Planned'}</span></li>`)
  .join('');
