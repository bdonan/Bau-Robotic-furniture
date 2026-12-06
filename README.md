# Robotic Furniture Configurator

Shape a piece of furniture in the browser, check it fits a robot print cell, and copy a KUKA program that prints it as one continuous spiral with a pellet extruder.

Models: stool, side table, lamp shade, bench and C table. Each has sliders that reshape it live in a 3D preview with visible print layers. The print-job card shows layer count, toolpath length, material weight and print time, and checks bed fit, build height, overhang (45° rule) and layer height against bead width. The KRL program and a toolpath CSV (for Grasshopper) copy to the clipboard.

> **Safety:** generated robot programs are a starting point. Check tool and base frames, home position and extruder I/O against the real cell, simulate first (KUKA iiQWorks.Sim / KUKA.Sim, KUKA|prc or RoboDK), and run the first print in T1 at reduced speed with the operator.

## Run it on a Mac

You need [Node.js](https://nodejs.org) 18 or newer (`node --version` to check). No packages to install.

```bash
cd robotic-furniture-configurator
npm run dev      # opens a local server at http://localhost:5173
npm test         # runs the geometry and KRL tests
```

The 3D view loads Three.js from the internet; offline, everything except the 3D view still works.

## Edit it with Claude Code

```bash
cd robotic-furniture-configurator
git init && git add -A && git commit -m "Initial import"
claude
```

Claude Code reads `CLAUDE.md` automatically, so it knows the architecture, the rules that keep the 3D mesh and robot program valid, and how to add models. Example requests:

- "Add a planter preset based on the stool with a wider top."
- "Add a new upright model: a ribbed vase whose ribs spiral twice."
- "Add a slider for the bench's seat sag."
- "Let me choose how many points per layer go into the KRL program."
- "Add an STL export of the surface mesh."

Commit after each change that works, so you can always go back.

## Project layout

```
index.html              page layout
css/styles.css          theme (light and dark)
src/models.js           models, sliders, print settings, materials, robot settings
src/shape-utils.js      N (points per layer) and resample()
src/geometry.js         default generators, build() measurements, checks()
src/generators/         one file per custom model generator
src/krl.js              KUKA KRL program and CSV export
src/state.js            saved settings and undo
src/viewer.js           Three.js 3D view
src/main.js             controls and page wiring
tests/                  Node tests (npm test)
docs/                   walkthroughs
```

## How it works

```
slider -> state -> build() -> generator -> loops (layers of 160 points) -> figures, checks, KRL, CSV, 3D view
```

Every output reads the same points, so what you see is what the program prints. See `docs/new-model-examples.md` to add your own model.

## Learning resources

- Shape maths: [The Nature of Code, ch. 3](https://natureofcode.com/oscillation/)
- 3D surface code: [Three.js manual, Custom BufferGeometry](https://threejs.org/manual/en/custom-buffergeometry.html)
- KRL basics: [KUKA robot programming tutorial](https://plcprogramming.io/blog/kuka-robot-programming-tutorial)
- Robot printing in Grasshopper: [KUKA|prc](https://www2.food4rhino.com/en/node/1780)
- Simulation: [KUKA iiQWorks.Sim](https://www.kuka.com/en-gb/products/robotics-system/software/simulation-planning-optimization/kuka_sim) (Basic edition free), [RoboDK](https://robodk.com/pricing) (academic licence for students)
