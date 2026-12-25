# e-foc labs

Interactive labs that teach field-oriented control. Each lab has three steps: predict a number, measure it on a
simulated motor in 3D, then break something on purpose.

**Open the labs: [foc.gfdossantos.com](https://foc.gfdossantos.com)**

| Lab | Status |
|---|---|
| 1. Transforms: three currents, two steady numbers | Ready |
| 2. Alignment: standing still is not the same as settled | Ready |
| 3. Current step: the good controller fails, the bad one passes | Ready |
| 4. Delay and margin: every correction arrives late | Ready |
| 5. True against measured: the log is perfect and the torque is wrong | Ready |
| 6. Offset, gain and dead time: count the bumps to find the fault | Ready |
| 7. Load step: a recovery test that cannot fail | Ready |
| 8. Saturation: hold the wheel, let go, and watch the integral pay back | Ready |
| 9. Identification: one winding, three meters, and the factors 2 and √3 | Ready |
| 10. Torque, speed or position: push the wheel and feel the mode | Ready |
| 11. Probe the board: gates, phase, shunt and the moment to sample | Ready |
| 12. Position step: brake in time, or plan the move | Ready |

## Run

```bash
npm ci
npm run dev
```

`npm test` runs the tests. `npm run build` checks the types and writes a static site to `dist/`.

Cloudflare tests, builds and deploys each push to `main`: build command `npm test && npm run build`, deploy command
`npx cf deploy ./dist`.

## Structure

- `src/sim/`: motor, inverter and controllers, copied in TypeScript from [e-foc](https://github.com/embedded-pro/e-foc).
- `src/metrics/`: what a lab measures, and the pass or fail decision.
- `src/theory/`: the closed forms a learner predicts with.
- `src/scene/`: the 3D scenes (Three.js).
- `src/ui/`: charts, playback and labels.
- `src/labs/`, `labs/`: one folder and one page per lab.

## Reference traces

`test/reference/*.csv` are runs of e-foc's own C++ controller and motor model, recorded with its model-in-the-loop
tests at commit `d1f2f32d`. Each file holds 750 ms at 1 ms. The speed reference is 20 rad/s and the load arrives at
300 ms. The simulator must follow them within 0.005 rad/s (0.01 rad/s for the 0.5 N·m load).

## Limits

The inverter applies one average voltage per PWM period, so there is no switching ripple. Each lab lists what else it
leaves out.

## Licence

The simulator derives from e-foc, so this repository uses the same [e-foc Non-Commercial License](LICENSE).
