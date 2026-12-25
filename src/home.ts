import '@fontsource-variable/literata';

interface Lab {
  readonly name: string;
  readonly teaches: string;
  readonly path: string;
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
  { name: 'Identification', teaches: 'Datasheet values are line to line. Miss a factor of 2 or √3 and the drive still seems to work.', path: 'labs/identification/index.html' },
  { name: 'Torque, speed or position', teaches: 'Push the same wheel in three modes. Each job needs one of them, and the strongest is not always right.', path: 'labs/modes/index.html' },
  { name: 'Probe the board', teaches: 'The shunt shows the current for only a part of each period. Sample a little late, and it still works on the bench.', path: 'labs/board/index.html' },
  { name: 'Position step', teaches: 'A gain that passes the short test runs a quarter turn too far on a long move. A plan fixes it.', path: 'labs/position/index.html' },
];

document.getElementById('labs')!.innerHTML = labs
  .map(({ name, teaches, path }, i) => `<li><b>${i + 1}. <a href="${path}">${name}</a></b><span>${teaches}</span></li>`)
  .join('');
