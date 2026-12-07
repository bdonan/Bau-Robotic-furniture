# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Clients ordering a robot-printed piece of furniture. They shape it themselves in the browser (stool, side table, lamp shade, bench or C table) and the studio prints it. They are not expected to know robotics or extrusion printing.

## Product Purpose

A browser configurator for robot-printed furniture. The visitor picks a model, reshapes it with sliders, sees a live 3D preview with visible print layers, and gets print-job figures (layer count, toolpath length, material weight, print time) and checks (bed fit, build height, 45° overhang, layer height against bead width). It also produces a KUKA KRL program and a toolpath CSV that print the piece as one continuous spiral with a pellet extruder.

Right now it serves mainly as a portfolio piece and demo of robotic printing work.

## Positioning

What you see is what the robot prints: every output (3D view, figures, checks, KRL program, CSV) reads the same toolpath points, so the preview is the actual print path, layer by layer, not an illustration of it.

## Operating Context

- The studio prints the pieces on a KUKA arm with a pellet extruder, in vase mode (one continuous spiral).
- The KRL program is checked against the real cell (tool and base frames, home position, extruder I/O), simulated (KUKA.Sim, KUKA|prc or RoboDK) and first run in T1 at reduced speed with an operator.
- The CSV imports into Grasshopper.

## Capabilities and Constraints

- Plain HTML, CSS and JavaScript ES modules; no build step and no npm dependencies. Three.js r128 loads from a CDN for the 3D view; everything else works offline.
- Every layer has exactly 160 points and z never decreases along the toolpath; geometry and KRL modules stay pure so Node tests can run them.
- Starting values (bed size, bead width, speed, densities) are typical examples, not a specific shop's setup.
- Decided (2026-12-06): the page shows an estimated price in USD, worked out from example rates (material per kg, robot time per hour, a setup fee) kept in one place in `src/models.js`. Rates are examples, not the studio's real prices, and the page labels the figure an estimate.
- Decided (2026-12-06): checkout is a short planner-style flow (review, delivery, payment). Real card payment is not connected yet; the payment step hands off to a hosted payment page (such as Stripe Checkout) through one function once a small server exists. No card details are ever collected on this page.
- Decided (2026-12-06): client-facing sizes are US units (feet and inches to the eighth, pounds); the studio section and robot program stay metric. The 3D view shows planner-style width, depth and height rulers, which the client can switch off.
- Decided (2026-12-06): side-printed pieces (bench, C table) have completely flat, solid closed ends (`cap: 8`), with continuous serpentine flat closing layers at both ends and untapered crisp walls so the piece looks like a finished solid product with zero end bevel.
- Decided (2026-12-06): until payment is connected, checkout ends with "Send order request": the client's own email app opens with the design, delivery details and design link filled in, and the client pays once the studio confirms the price. The studio's order address is still a placeholder (`ORDER.email` in src/checkout.js).
- Decided (2026-12-06): the page is client-facing. Clients shape and send a design; robot-level output (KRL program, CSV, robot cell settings) moves into a studio section, with its safety notes kept.

## Brand Commitments

- Light and dark themes both stay supported.
- User direction (2026-12-06): the feel of a furniture retailer's room planner tool (stepped, friendly, big canvas, running price and an easy checkout) with Bauhaus inspiration. The planner is the experience reference only; no retailer's name, logo or brand colours.
- No name, logo or voice commitments beyond that.

## Evidence on Hand

No photos of printed pieces, client testimonials or case studies are in the project. Future work must not invent them.

## Product Principles

1. The preview is the print: never show a shape the toolpath does not produce.
2. Robot programs are a starting point, never presented as ready to run unchecked; the safety notes stay.
3. Clients shape freely; the checks explain limits in plain words rather than blocking.
4. Stay light: no build step, minimal network dependencies.
