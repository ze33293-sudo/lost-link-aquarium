(function initializeAquariumScene(globalObject) {
  "use strict";

  const core = globalObject.AquariumCore;
  const ecosystemCore = globalObject.AquariumEcosystem;
  const TAU = Math.PI * 2;
  const DRAG_THRESHOLD = 8;
  const LONG_PRESS_MS = 460;
  const OVERSCROLL = 48;
  const OBSIDIAN = 0x05070b;
  const PEARL = 0xf4f1ea;
  const CYAN = 0x65f1e1;
  const VIOLET = 0x8d7dff;
  const CORAL = 0xff806a;

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function lerp(from, to, amount) {
    return from + (to - from) * amount;
  }

  function colorNumber(value, fallback = CYAN) {
    const parsed = Number.parseInt(String(value || "").replace("#", ""), 16);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  function seededUnit(label) {
    return core.hashString(label) / 4294967295;
  }

  function isMobileViewport() {
    return globalObject.matchMedia("(max-width: 720px), (pointer: coarse)").matches;
  }

  function worldMetrics(width, height) {
    return {
      width: Math.max(width * 2, 720),
      height: Math.max(height * 1.35, 520),
    };
  }

  function createMotionState(fish, worldWidth, worldHeight) {
    const hash = core.hashString(`${fish.seed}-position`);
    const traits = core.deriveVisualTraits(fish.seed);
    const direction = fish.direction || 1;
    const baseSpeed = 25 + fish.speed * 38;
    const x = worldWidth * (0.1 + ((hash >>> 3) % 80) / 100);
    const y = worldHeight * (0.18 + ((hash >>> 11) % 59) / 100);
    return {
      baseSpeed,
      direction,
      dragOffsetX: 0,
      dragOffsetY: 0,
      dragging: false,
      ecoState: "cruise",
      ecoTimer: 0,
      id: fish.id,
      patrolY: y,
      phase: traits.phase,
      releaseTimer: 0,
      traits,
      visualDirection: direction,
      vx: direction * baseSpeed * (0.62 + traits.depth * 0.32),
      vy: 0,
      x,
      y,
    };
  }

  function buildEnvironmentData(worldWidth, worldHeight, mobile) {
    const far = [];
    const mid = [];
    const front = [];
    const obstacles = [];
    const counts = mobile
      ? { farKelp: 4, farRock: 2, midKelp: 7, midRock: 3, coral: 2, frontKelp: 3, frontRock: 1 }
      : { farKelp: 7, farRock: 3, midKelp: 12, midRock: 5, coral: 3, frontKelp: 7, frontRock: 3 };

    function addKelp(target, count, prefix, baseRatio, minHeight, maxHeight, alpha, color) {
      for (let index = 0; index < count; index += 1) {
        const key = `${prefix}-${index}`;
        target.push({
          alpha,
          color,
          height: lerp(minHeight, maxHeight, seededUnit(`${key}-height`)),
          id: key,
          kind: "kelp",
          phase: seededUnit(`${key}-phase`) * TAU,
          sway: lerp(0.025, 0.075, seededUnit(`${key}-sway`)),
          width: lerp(7, 15, seededUnit(`${key}-width`)),
          x: worldWidth * seededUnit(`${key}-x`),
          y: worldHeight * (baseRatio + seededUnit(`${key}-y`) * 0.045),
        });
      }
    }

    function addRocks(target, count, prefix, baseRatio, minRadius, maxRadius, alpha, color, collidable) {
      for (let index = 0; index < count; index += 1) {
        const key = `${prefix}-${index}`;
        const radius = lerp(minRadius, maxRadius, seededUnit(`${key}-radius`));
        const rock = {
          alpha,
          color,
          id: key,
          kind: "rock",
          radius,
          skew: lerp(0.68, 1.32, seededUnit(`${key}-skew`)),
          x: worldWidth * seededUnit(`${key}-x`),
          y: worldHeight * (baseRatio + seededUnit(`${key}-y`) * 0.035),
        };
        target.push(rock);
        if (collidable) obstacles.push({ x: rock.x, y: rock.y - radius * 0.25, radius: radius * 0.88 });
      }
    }

    addKelp(far, counts.farKelp, "far-kelp", 0.83, worldHeight * 0.08, worldHeight * 0.22, 0.16, 0x154b50);
    addRocks(far, counts.farRock, "far-rock", 0.9, 45, 110, 0.22, 0x18323c, false);
    addKelp(mid, counts.midKelp, "mid-kelp", 0.88, worldHeight * 0.12, worldHeight * 0.31, 0.36, 0x24766f);
    addRocks(mid, counts.midRock, "mid-rock", 0.925, 50, 125, 0.68, 0x1d3238, true);
    addKelp(front, counts.frontKelp, "front-kelp", 0.94, worldHeight * 0.16, worldHeight * 0.38, 0.48, 0x286961);
    addRocks(front, counts.frontRock, "front-rock", 0.968, 70, 155, 0.86, 0x14262c, false);

    for (let index = 0; index < counts.coral; index += 1) {
      const key = `coral-${index}`;
      mid.push({
        alpha: 0.32,
        color: index % 2 ? VIOLET : CORAL,
        height: lerp(54, 112, seededUnit(`${key}-height`)),
        id: key,
        kind: "coral",
        phase: seededUnit(`${key}-phase`) * TAU,
        width: lerp(30, 60, seededUnit(`${key}-width`)),
        x: worldWidth * seededUnit(`${key}-x`),
        y: worldHeight * (0.9 + seededUnit(`${key}-y`) * 0.035),
      });
    }

    return { far, front, mid, obstacles };
  }

  function buildWildlifeData(worldWidth, worldHeight, mobile) {
    const wildlife = [];
    const counts = mobile
      ? { crab: 1, jelly: 2, plankton: 1, ray: 1, school: 1, seahorse: 1, shrimp: 1 }
      : { crab: 1, jelly: 3, plankton: 1, ray: 1, school: 2, seahorse: 2, shrimp: 3 };

    for (let index = 0; index < counts.jelly; index += 1) {
      const key = `moon-jelly-${index}`;
      wildlife.push({
        alpha: lerp(0.28, 0.44, seededUnit(`${key}-alpha`)),
        id: key,
        kind: "jelly",
        phase: seededUnit(`${key}-phase`) * TAU,
        size: lerp(0.72, 1.16, seededUnit(`${key}-size`)),
        speed: lerp(0.22, 0.36, seededUnit(`${key}-speed`)),
        x: worldWidth * lerp(0.12, 0.88, seededUnit(`${key}-x`)),
        y: worldHeight * lerp(0.16, 0.5, seededUnit(`${key}-y`)),
      });
    }

    for (let index = 0; index < counts.ray; index += 1) {
      const key = `pelagic-ray-${index}`;
      wildlife.push({
        alpha: 0.2,
        direction: seededUnit(`${key}-direction`) > 0.5 ? 1 : -1,
        id: key,
        kind: "ray",
        phase: seededUnit(`${key}-phase`) * TAU,
        size: lerp(0.86, 1.14, seededUnit(`${key}-size`)),
        speed: lerp(11, 16, seededUnit(`${key}-speed`)),
        y: worldHeight * lerp(0.28, 0.52, seededUnit(`${key}-y`)),
      });
    }

    for (let index = 0; index < counts.school; index += 1) {
      const key = `glass-school-${index}`;
      wildlife.push({
        alpha: lerp(0.18, 0.28, seededUnit(`${key}-alpha`)),
        count: mobile ? 5 : 7,
        direction: index % 2 ? -1 : 1,
        id: key,
        kind: "school",
        phase: seededUnit(`${key}-phase`) * TAU,
        size: lerp(0.72, 1.06, seededUnit(`${key}-size`)),
        speed: lerp(16, 24, seededUnit(`${key}-speed`)),
        y: worldHeight * lerp(0.2, 0.62, seededUnit(`${key}-y`)),
      });
    }

    for (let index = 0; index < counts.seahorse; index += 1) {
      const key = `kelp-seahorse-${index}`;
      wildlife.push({
        alpha: lerp(0.3, 0.42, seededUnit(`${key}-alpha`)),
        id: key,
        kind: "seahorse",
        phase: seededUnit(`${key}-phase`) * TAU,
        size: lerp(0.7, 1.04, seededUnit(`${key}-size`)),
        x: worldWidth * lerp(0.14, 0.86, seededUnit(`${key}-x`)),
        y: worldHeight * lerp(0.67, 0.82, seededUnit(`${key}-y`)),
      });
    }

    for (let index = 0; index < counts.shrimp; index += 1) {
      const key = `cleaner-shrimp-${index}`;
      wildlife.push({
        alpha: lerp(0.34, 0.5, seededUnit(`${key}-alpha`)),
        id: key,
        kind: "shrimp",
        phase: seededUnit(`${key}-phase`) * TAU,
        size: lerp(0.74, 1.04, seededUnit(`${key}-size`)),
        x: worldWidth * lerp(0.12, 0.88, seededUnit(`${key}-x`)),
        y: worldHeight * lerp(0.7, 0.86, seededUnit(`${key}-y`)),
      });
    }

    for (let index = 0; index < counts.crab; index += 1) {
      const key = `abyssal-crab-${index}`;
      wildlife.push({
        alpha: 0.42,
        direction: seededUnit(`${key}-direction`) > 0.5 ? 1 : -1,
        id: key,
        kind: "crab",
        phase: seededUnit(`${key}-phase`) * TAU,
        size: lerp(0.8, 1.08, seededUnit(`${key}-size`)),
        speed: lerp(4, 8, seededUnit(`${key}-speed`)),
        x: worldWidth * lerp(0.16, 0.84, seededUnit(`${key}-x`)),
        y: worldHeight * 0.9,
      });
    }

    for (let index = 0; index < counts.plankton; index += 1) {
      const key = `plankton-cloud-${index}`;
      wildlife.push({
        alpha: 0.34,
        count: mobile ? 12 : 20,
        id: key,
        kind: "plankton",
        phase: seededUnit(`${key}-phase`) * TAU,
        size: lerp(0.82, 1.12, seededUnit(`${key}-size`)),
        x: worldWidth * lerp(0.2, 0.8, seededUnit(`${key}-x`)),
        y: worldHeight * lerp(0.24, 0.62, seededUnit(`${key}-y`)),
      });
    }

    return wildlife;
  }

  function wildlifePose(item, elapsed, worldWidth, worldHeight, reducedMotion, ecosystem) {
    const time = elapsed * (reducedMotion ? 0.14 : 1);
    let pose;
    if (item.kind === "jelly") {
      pose = {
        pulse: 0.94 + Math.sin(time * 0.82 + item.phase) * 0.06,
        rotation: Math.sin(time * 0.17 + item.phase) * 0.055,
        x: item.x + Math.sin(time * 0.11 + item.phase) * worldWidth * 0.026,
        y: item.y + Math.sin(time * item.speed + item.phase) * worldHeight * 0.025,
      };
    } else if (item.kind === "ray" || item.kind === "school") {
      const margin = item.kind === "ray" ? 210 : 140;
      const span = worldWidth + margin * 2;
      const travel = (time * item.speed + item.phase / TAU * span) % span - margin;
      const x = item.direction > 0 ? travel : worldWidth - travel;
      pose = {
        pulse: 1,
        rotation: Math.sin(time * 0.21 + item.phase) * (item.kind === "ray" ? 0.06 : 0.025),
        x,
        y: item.y + Math.sin(time * 0.3 + item.phase) * worldHeight * (item.kind === "ray" ? 0.045 : 0.025),
      };
    } else if (item.kind === "crab") {
      const span = worldWidth * 0.22;
      pose = {
        pulse: 1,
        rotation: Math.sin(time * 0.7 + item.phase) * 0.025,
        x: item.x + Math.sin(time * item.speed / 44 + item.phase) * span,
        y: item.y + Math.abs(Math.sin(time * 1.2 + item.phase)) * 3,
      };
    } else if (item.kind === "shrimp") {
      pose = {
        pulse: 1 + Math.sin(time * 1.7 + item.phase) * 0.035,
        rotation: Math.sin(time * 0.7 + item.phase) * 0.12,
        x: item.x + Math.sin(time * 0.46 + item.phase) * 26,
        y: item.y + Math.sin(time * 0.83 + item.phase) * 13,
      };
    } else if (item.kind === "plankton") {
      pose = {
        pulse: 0.96 + Math.sin(time * 0.36 + item.phase) * 0.08,
        rotation: time * 0.018,
        x: item.x + Math.sin(time * 0.17 + item.phase) * worldWidth * 0.035,
        y: item.y + Math.cos(time * 0.13 + item.phase) * worldHeight * 0.035,
      };
    } else {
      pose = {
        pulse: 1,
        rotation: Math.sin(time * 0.24 + item.phase) * 0.08,
        x: item.x + Math.sin(time * 0.19 + item.phase) * 9,
        y: item.y + Math.sin(time * 0.27 + item.phase) * 7,
      };
    }

    const flow = ecosystem ? ecosystem.sampleFlow(pose.x, pose.y) : { x: 0, y: 0 };
    const reaction = ecosystem ? ecosystem.getWildlifeReaction(item.id) : 0;
    const reactionDirection = item.direction || (seededUnit(`${item.id}-reaction`) > 0.5 ? 1 : -1);
    pose.x += flow.x * (item.kind === "plankton" ? 0.9 : 0.16) + reaction * reactionDirection * 46;
    pose.y += flow.y * (item.kind === "plankton" ? 0.9 : 0.16) - reaction * (item.kind === "crab" ? 2 : 18);
    pose.rotation += reaction * reactionDirection * (item.kind === "school" ? 0.08 : 0.22);
    pose.reaction = reaction;
    return pose;
  }

  function updateFishMotion({ ecosystem, fish, states, obstacles, worldWidth, worldHeight, selectedId, elapsed, dt, reducedMotion, camera, viewportWidth, viewportHeight, mobile }) {
    const margin = 94;
    const maxDt = Math.min(dt, 0.045);

    fish.forEach((item) => {
      const state = states.get(item.id);
      if (!state || state.dragging) return;

      if (state.releaseTimer > 0) {
        state.releaseTimer = Math.max(0, state.releaseTimer - maxDt);
        const releaseDamping = reducedMotion ? 0.7 : Math.pow(0.965, maxDt * 60);
        state.vx *= releaseDamping;
        state.vy *= releaseDamping;
      } else {
        const selectedFactor = item.id === selectedId ? 0.34 : 1;
        const desiredSpeed = state.baseSpeed * selectedFactor;
        let ax = 0;
        let ay = 0;
        const profile = reducedMotion ? "cruise" : state.traits.swimProfile;

        if (profile === "wander") {
          const heading = Math.atan2(state.vy, state.vx || state.direction) + Math.sin(elapsed * state.traits.turnRate + state.phase) * 0.42;
          ax += Math.cos(heading) * desiredSpeed * 0.7 - state.vx * 0.52;
          ay += Math.sin(heading) * desiredSpeed * 0.46 - state.vy * 0.48;
        } else {
          const desiredVx = state.direction * desiredSpeed;
          ax += (desiredVx - state.vx) * (profile === "cruise" ? 0.72 : 0.48);
          const verticalStrength = state.traits.verticalRange * worldHeight * (profile === "dive" ? 0.26 : 0.08);
          const waveSpeed = profile === "dive" ? 0.62 : 0.34;
          const targetY = state.patrolY + Math.sin(elapsed * waveSpeed + state.phase) * verticalStrength;
          ay += (targetY - state.y) * (profile === "dive" ? 0.2 : 0.11) - state.vy * 0.54;
        }

        if (ecosystem) {
          const flow = ecosystem.sampleFlow(state.x, state.y);
          const pulse = ecosystem.rippleForce(state.x, state.y);
          const nearbyFood = ecosystem.nearestFood(state.x, state.y, 420);
          state.ecoTimer = Math.max(0, state.ecoTimer - maxDt);
          ax += flow.x * 0.38;
          ay += flow.y * 0.32;

          if (pulse.strength > 0.025) {
            state.ecoState = "flee";
            state.ecoTimer = Math.max(state.ecoTimer, reducedMotion ? 0.28 : 1.2);
            ax += pulse.x * 260;
            ay += pulse.y * 220;
          } else if (item.id === selectedId) {
            state.ecoState = "inspect";
          } else if (state.ecoTimer > 0 && state.ecoState === "flee") {
            ax += state.direction * desiredSpeed * 0.34;
          } else if (nearbyFood) {
            state.ecoState = "forage";
            const foodDx = nearbyFood.x - state.x;
            const foodDy = nearbyFood.y - state.y;
            const foodDistance = Math.max(nearbyFood.distance, 1);
            ax += foodDx / foodDistance * desiredSpeed * 1.18 - state.vx * 0.12;
            ay += foodDy / foodDistance * desiredSpeed * 1.08 - state.vy * 0.12;
            if (foodDistance < 25 + item.size * 9) {
              ecosystem.consumeFood(nearbyFood.id, item.id);
              state.ecoState = "rejoin";
              state.ecoTimer = reducedMotion ? 0.18 : 0.72;
            }
          } else if (ecosystem.getTwilight() > 0.74) {
            const shelter = ecosystem.nearestPlant(state.x, state.y, 460);
            if (shelter) {
              state.ecoState = "shelter";
              const shelterDistance = Math.max(shelter.distance, 1);
              ax += (shelter.x - state.x) / shelterDistance * desiredSpeed * 0.22;
              ay += (shelter.y + 34 - state.y) / shelterDistance * desiredSpeed * 0.18;
            } else {
              state.ecoState = "cruise";
            }
          } else if (state.ecoTimer > 0) {
            state.ecoState = "rejoin";
          } else {
            state.ecoState = "cruise";
          }
        }

        if (profile === "school" && fish.length > 1) {
          let neighbors = 0;
          let centerX = 0;
          let centerY = 0;
          let alignX = 0;
          let alignY = 0;
          let separateX = 0;
          let separateY = 0;
          fish.forEach((other) => {
            if (other.id === item.id) return;
            const otherState = states.get(other.id);
            if (!otherState) return;
            const dx = otherState.x - state.x;
            const dy = otherState.y - state.y;
            const distance = Math.hypot(dx, dy);
            if (distance > 250 || distance < 0.1) return;
            neighbors += 1;
            centerX += otherState.x;
            centerY += otherState.y;
            alignX += otherState.vx;
            alignY += otherState.vy;
            if (distance < 115) {
              separateX -= dx / distance * (115 - distance) / 115;
              separateY -= dy / distance * (115 - distance) / 115;
            }
          });
          if (neighbors > 0) {
            centerX /= neighbors;
            centerY /= neighbors;
            alignX /= neighbors;
            alignY /= neighbors;
            const affinity = state.traits.schoolAffinity;
            ax += (centerX - state.x) * 0.018 * affinity + (alignX - state.vx) * 0.16 * affinity + separateX * 46;
            ay += (centerY - state.y) * 0.018 * affinity + (alignY - state.vy) * 0.16 * affinity + separateY * 46;
          }
        }

        obstacles.forEach((obstacle) => {
          const dx = state.x - obstacle.x;
          const dy = state.y - obstacle.y;
          const distance = Math.hypot(dx, dy);
          const safeRadius = obstacle.radius + 82;
          if (distance >= safeRadius || distance < 0.1) return;
          const force = (safeRadius - distance) / safeRadius;
          ax += dx / distance * force * 96;
          ay += dy / distance * force * 82;
        });

        if (state.x < margin) ax += (margin - state.x) * 0.86;
        if (state.x > worldWidth - margin) ax -= (state.x - (worldWidth - margin)) * 0.86;
        if (state.y < margin) ay += (margin - state.y) * 0.9;
        if (state.y > worldHeight - margin) ay -= (state.y - (worldHeight - margin)) * 0.9;

        if (state.x < margin * 0.66 && state.direction < 0) state.direction = 1;
        if (state.x > worldWidth - margin * 0.66 && state.direction > 0) state.direction = -1;

        state.vx += ax * maxDt;
        state.vy += ay * maxDt;
        const velocity = Math.hypot(state.vx, state.vy);
        const maxSpeed = Math.max(desiredSpeed * 1.65, 28);
        if (velocity > maxSpeed) {
          state.vx = state.vx / velocity * maxSpeed;
          state.vy = state.vy / velocity * maxSpeed;
        }
      }

      state.x = clamp(state.x + state.vx * maxDt, 28, worldWidth - 28);
      state.y = clamp(state.y + state.vy * maxDt, 28, worldHeight - 28);
      if (item.id === selectedId && camera && viewportWidth && viewportHeight) {
        const sideMargin = Math.min(78, viewportWidth * 0.24);
        const minX = camera.x + sideMargin;
        const maxX = camera.x + viewportWidth - sideMargin;
        const minY = camera.y + 54;
        const maxY = camera.y + viewportHeight * (mobile ? 0.39 : 0.84);
        if (state.x < minX) state.vx = Math.abs(state.vx);
        if (state.x > maxX) state.vx = -Math.abs(state.vx);
        if (state.y < minY) state.vy = Math.abs(state.vy);
        if (state.y > maxY) state.vy = -Math.abs(state.vy);
        state.x = clamp(state.x, minX, maxX);
        state.y = clamp(state.y, minY, maxY);
      }
      if (Math.abs(state.vx) > 3) state.visualDirection = lerp(state.visualDirection, state.vx < 0 ? -1 : 1, 0.08);
    });
  }

  function createGlassFish(PIXI, fish) {
    const container = new PIXI.Container();
    const primary = colorNumber(fish.primary);
    const secondary = colorNumber(fish.secondary, VIOLET);
    const traits = core.deriveVisualTraits(fish.seed);
    const size = 0.72 + fish.size * 0.38;
    const bodyHeight = 18 + fish.body * 2.8;
    const bodyLength = 50 + fish.body * 3.5;
    const tailLength = 31 + fish.tail * 6;
    const outlineAlpha = 0.5 + traits.iridescence * 0.34;

    const aura = new PIXI.Graphics()
      .ellipse(2, 2, bodyLength * 1.14, bodyHeight * 1.48)
      .fill({ color: primary, alpha: 0.075 });
    aura.filters = [new PIXI.BlurFilter({ strength: 12, quality: 2 })];

    const tail = new PIXI.Container();
    tail.addChild(
      new PIXI.Graphics()
        .poly([-bodyLength + 5, 0, -bodyLength - tailLength, -bodyHeight * 1.18, -bodyLength - tailLength * 0.76, 0])
        .fill({ color: secondary, alpha: 0.2 })
        .stroke({ color: VIOLET, width: 0.8, alpha: 0.5 }),
      new PIXI.Graphics()
        .poly([-bodyLength + 5, 0, -bodyLength - tailLength * 0.76, 0, -bodyLength - tailLength, bodyHeight * 1.18])
        .fill({ color: primary, alpha: 0.16 })
        .stroke({ color: CYAN, width: 0.8, alpha: 0.42 }),
    );

    const fins = new PIXI.Container();
    fins.addChild(
      new PIXI.Graphics()
        .poly([-16, -bodyHeight + 2, 6, -bodyHeight - 15 - traits.finAmplitude * 20, 25, -bodyHeight + 4])
        .fill({ color: secondary, alpha: 0.17 })
        .stroke({ color: VIOLET, width: 0.7, alpha: 0.45 }),
      new PIXI.Graphics()
        .poly([-5, 3, 20, 8, -3, bodyHeight + 16 + traits.finAmplitude * 12])
        .fill({ color: primary, alpha: 0.16 })
        .stroke({ color: CYAN, width: 0.75, alpha: 0.44 }),
    );

    const body = new PIXI.Graphics();
    body.ellipse(0, 0, bodyLength, bodyHeight)
      .fill({ color: primary, alpha: 0.14 })
      .stroke({ color: PEARL, width: 1.05, alpha: outlineAlpha });
    body.poly([-bodyLength + 1, 0, -18, -bodyHeight + 1, 2, 0, -15, bodyHeight - 1])
      .fill({ color: secondary, alpha: 0.17 });
    body.poly([-18, -bodyHeight + 1, 23, -bodyHeight * 0.75, 2, 0])
      .fill({ color: primary, alpha: 0.26 });
    body.poly([2, 0, 23, -bodyHeight * 0.75, bodyLength - 2, 0, 21, 4])
      .fill({ color: PEARL, alpha: 0.1 });
    body.poly([-15, bodyHeight - 1, 2, 0, 21, 4, 18, bodyHeight * 0.82])
      .fill({ color: secondary, alpha: 0.24 });
    body.moveTo(-bodyLength * 0.54, -bodyHeight * 0.62)
      .lineTo(bodyLength * 0.62, bodyHeight * 0.48)
      .stroke({ color: CYAN, width: 0.75, alpha: 0.27 + traits.iridescence * 0.25 });

    for (let index = 0; index < traits.facetCount - 5; index += 1) {
      const offset = -18 + index * 15;
      body.moveTo(offset, -bodyHeight * 0.8)
        .lineTo(offset + 16, bodyHeight * 0.72)
        .stroke({ color: index % 2 ? VIOLET : CYAN, width: 0.55, alpha: 0.2 });
    }

    const eyeAura = new PIXI.Graphics().circle(bodyLength * 0.61, -3, 7).fill({ color: CYAN, alpha: 0.18 });
    eyeAura.filters = [new PIXI.BlurFilter({ strength: 7, quality: 2 })];
    const eye = new PIXI.Graphics()
      .circle(bodyLength * 0.61, -3, 3.2)
      .fill({ color: PEARL, alpha: 0.98 })
      .circle(bodyLength * 0.61 + 0.8, -3, 1.1)
      .fill({ color: OBSIDIAN, alpha: 0.95 });

    if (fish.rarity === "传说") {
      container.addChild(new PIXI.Graphics()
        .poly([12, -bodyHeight - 5, 18, -bodyHeight - 17, 24, -bodyHeight - 8, 31, -bodyHeight - 18, 36, -bodyHeight - 4])
        .stroke({ color: CORAL, width: 1.25, alpha: 0.86 }));
    }

    container.addChild(aura, tail, fins, body, eyeAura, eye);
    container.eventMode = "none";
    container.scale.set(size);
    return { aura, baseScale: size, container, fins, tail, traits };
  }

  function createKelpGraphic(PIXI, item) {
    const container = new PIXI.Container();
    const segments = [];
    const segmentCount = 5;
    const segmentHeight = item.height / segmentCount;
    let parent = container;
    for (let index = 0; index < segmentCount; index += 1) {
      const segment = new PIXI.Container();
      const graphic = new PIXI.Graphics()
        .moveTo(0, 2)
        .bezierCurveTo(-item.width * 0.18, -segmentHeight * 0.36, item.width * 0.2, -segmentHeight * 0.7, 0, -segmentHeight)
        .stroke({ color: item.color, width: item.width * (1 - index * 0.07), alpha: item.alpha, cap: "round" });
      if (index > 0) {
        const side = index % 2 ? -1 : 1;
        const leafLength = item.width * (3.7 - index * 0.35);
        graphic.poly([0, -segmentHeight * 0.42, side * leafLength, -segmentHeight * 0.62, side * item.width * 0.45, -segmentHeight * 0.22])
          .fill({ color: item.color, alpha: Math.min(0.72, item.alpha * 1.25) });
      }
      segment.addChild(graphic);
      parent.addChild(segment);
      segments.push(segment);
      parent = segment;
      if (index < segmentCount - 1) {
        const joint = new PIXI.Container();
        joint.position.set(0, -segmentHeight);
        segment.addChild(joint);
        parent = joint;
      }
    }
    container.ecoSegments = segments;
    container.position.set(item.x, item.y);
    return container;
  }

  function createRockGraphic(PIXI, item) {
    const graphic = new PIXI.Graphics();
    const r = item.radius;
    graphic.poly([-r * 1.05, 0, -r * 0.72, -r * 0.58, -r * 0.18, -r * 0.82, r * 0.58, -r * 0.62, r * 1.05, 0])
      .fill({ color: item.color, alpha: item.alpha })
      .stroke({ color: 0x4a6265, width: 0.8, alpha: item.alpha * 0.45 });
    graphic.poly([-r * 0.72, -r * 0.57, -r * 0.18, -r * 0.82, r * 0.04, -r * 0.18])
      .fill({ color: 0x466267, alpha: item.alpha * 0.16 });
    graphic.position.set(item.x, item.y);
    graphic.scale.x = item.skew;
    return graphic;
  }

  function createCoralGraphic(PIXI, item) {
    const container = new PIXI.Container();
    const graphic = new PIXI.Graphics();
    const half = item.width * 0.5;
    graphic.moveTo(0, 0).lineTo(0, -item.height).stroke({ color: item.color, width: 4, alpha: item.alpha, cap: "round" });
    graphic.moveTo(0, -item.height * 0.42).lineTo(-half, -item.height * 0.72).stroke({ color: item.color, width: 3, alpha: item.alpha * 0.9, cap: "round" });
    graphic.moveTo(0, -item.height * 0.58).lineTo(half * 0.86, -item.height * 0.84).stroke({ color: item.color, width: 3, alpha: item.alpha * 0.9, cap: "round" });
    graphic.moveTo(-half, -item.height * 0.72).lineTo(-half * 1.14, -item.height * 0.91).stroke({ color: item.color, width: 2, alpha: item.alpha * 0.76, cap: "round" });
    container.addChild(graphic);
    container.position.set(item.x, item.y);
    return container;
  }

  function createJellyGraphic(PIXI, item) {
    const container = new PIXI.Container();
    const aura = new PIXI.Graphics()
      .ellipse(0, -9, 45, 34)
      .fill({ color: VIOLET, alpha: 0.055 });
    const bell = new PIXI.Graphics()
      .poly([-38, 0, -32, -19, -17, -33, 0, -39, 17, -33, 32, -19, 38, 0, 19, 7, 0, 3, -19, 7])
      .fill({ color: 0xb8f6ee, alpha: item.alpha * 0.5 })
      .stroke({ color: PEARL, width: 0.8, alpha: item.alpha * 1.3 });
    bell.poly([-32, -18, 0, -39, 0, 3]).fill({ color: CYAN, alpha: item.alpha * 0.22 });
    bell.poly([0, -39, 32, -18, 0, 3]).fill({ color: VIOLET, alpha: item.alpha * 0.24 });
    bell.moveTo(-27, -8).bezierCurveTo(-12, -2, 12, -2, 27, -8)
      .stroke({ color: PEARL, width: 0.7, alpha: item.alpha * 0.8 });

    const tentacles = new PIXI.Graphics();
    [-22, -8, 8, 22].forEach((x, index) => {
      const length = 42 + (index % 2) * 16;
      const bend = index % 2 ? 9 : -9;
      tentacles.moveTo(x, 5)
        .bezierCurveTo(x + bend, 18, x - bend, length * 0.7, x + bend * 0.5, length)
        .stroke({ color: index % 2 ? VIOLET : CYAN, width: 0.8, alpha: item.alpha * 0.7 });
    });
    container.addChild(aura, tentacles, bell);
    container.alpha = item.alpha + 0.28;
    return { container, detail: tentacles, kind: item.kind };
  }

  function createRayGraphic(PIXI, item) {
    const container = new PIXI.Container();
    const tail = new PIXI.Graphics()
      .moveTo(-35, 0).bezierCurveTo(-72, 6, -106, -12, -146, 2)
      .stroke({ color: CYAN, width: 0.75, alpha: 0.3 });
    const body = new PIXI.Graphics()
      .poly([-42, 0, -13, -17, 0, -31, 13, -17, 47, 0, 13, 13, 0, 21, -13, 13])
      .fill({ color: 0x7cc7c0, alpha: item.alpha })
      .stroke({ color: PEARL, width: 0.75, alpha: 0.34 });
    body.poly([-42, 0, 0, -31, 0, 21]).fill({ color: VIOLET, alpha: 0.07 });
    body.poly([0, -31, 47, 0, 0, 21]).fill({ color: CYAN, alpha: 0.06 });
    const coreLine = new PIXI.Graphics()
      .moveTo(-31, 0).bezierCurveTo(-5, -4, 20, -4, 39, 0)
      .stroke({ color: PEARL, width: 0.6, alpha: 0.28 });
    container.addChild(tail, body, coreLine);
    container.alpha = item.alpha + 0.2;
    return { container, detail: body, kind: item.kind };
  }

  function createSchoolGraphic(PIXI, item) {
    const container = new PIXI.Container();
    const members = [];
    for (let index = 0; index < item.count; index += 1) {
      const row = index % 3;
      const member = new PIXI.Graphics()
        .poly([-8, 0, -15, -5, -13, 0, -15, 5])
        .fill({ color: index % 2 ? VIOLET : CYAN, alpha: item.alpha * 0.72 })
        .poly([-8, 0, 0, -4, 9, 0, 0, 4])
        .fill({ color: PEARL, alpha: item.alpha * 0.62 });
      member.position.set(index * 22 - item.count * 11, (row - 1) * 14 + (index % 2 ? 4 : -3));
      member.ecologyBaseY = member.y;
      member.scale.set(0.72 + (index % 4) * 0.08);
      members.push(member);
      container.addChild(member);
    }
    container.alpha = 0.72;
    return { container, detail: members, kind: item.kind };
  }

  function createSeahorseGraphic(PIXI, item) {
    const container = new PIXI.Container();
    const body = new PIXI.Graphics()
      .moveTo(2, -32).bezierCurveTo(-12, -23, -10, 2, 1, 13)
      .bezierCurveTo(12, 24, 8, 39, -5, 42)
      .bezierCurveTo(-18, 45, -19, 34, -11, 30)
      .stroke({ color: CYAN, width: 4.2, alpha: item.alpha, cap: "round" })
      .circle(4, -35, 10)
      .fill({ color: 0x8fc8b4, alpha: item.alpha * 0.58 })
      .moveTo(10, -37).lineTo(23, -33)
      .stroke({ color: PEARL, width: 1.1, alpha: item.alpha * 0.9 });
    const fins = new PIXI.Graphics()
      .poly([-5, -13, -21, -21, -17, -5])
      .fill({ color: VIOLET, alpha: item.alpha * 0.38 })
      .stroke({ color: PEARL, width: 0.55, alpha: item.alpha * 0.55 });
    const eye = new PIXI.Graphics().circle(7, -38, 1.6).fill({ color: PEARL, alpha: 0.8 });
    container.addChild(body, fins, eye);
    container.alpha = 0.76;
    return { container, detail: fins, kind: item.kind };
  }

  function createShrimpGraphic(PIXI, item) {
    const container = new PIXI.Container();
    const antennae = new PIXI.Graphics()
      .moveTo(9, -4).bezierCurveTo(32, -19, 46, -12, 58, -23)
      .stroke({ color: CYAN, width: 0.7, alpha: item.alpha * 0.72 })
      .moveTo(8, 0).bezierCurveTo(34, 7, 46, 1, 62, 9)
      .stroke({ color: VIOLET, width: 0.65, alpha: item.alpha * 0.64 });
    const body = new PIXI.Graphics()
      .poly([-30, 2, -21, -10, 2, -13, 18, -6, 9, 8, -14, 12])
      .fill({ color: 0xc6fff5, alpha: item.alpha * 0.34 })
      .stroke({ color: PEARL, width: 0.75, alpha: item.alpha })
      .poly([-30, 2, -43, -8, -40, 4, -46, 14])
      .fill({ color: VIOLET, alpha: item.alpha * 0.25 });
    const legs = new PIXI.Graphics();
    [-13, -4, 5].forEach((x, index) => {
      legs.moveTo(x, 8).lineTo(x - 4 + index * 3, 20).stroke({ color: CYAN, width: 0.7, alpha: item.alpha * 0.68 });
    });
    const eye = new PIXI.Graphics().circle(12, -8, 1.7).fill({ color: PEARL, alpha: 0.9 });
    container.addChild(antennae, legs, body, eye);
    container.alpha = 0.82;
    return { container, detail: antennae, kind: item.kind };
  }

  function createCrabGraphic(PIXI, item) {
    const container = new PIXI.Container();
    const legs = new PIXI.Graphics();
    [-1, 1].forEach((side) => {
      [0, 1, 2].forEach((index) => {
        const y = -3 + index * 6;
        legs.moveTo(side * 17, y).lineTo(side * (29 + index * 4), y + 8).lineTo(side * (38 + index * 3), y + 5)
          .stroke({ color: side > 0 ? CORAL : VIOLET, width: 1.1, alpha: item.alpha * 0.72 });
      });
    });
    const body = new PIXI.Graphics()
      .ellipse(0, 0, 24, 14)
      .fill({ color: 0x7f615f, alpha: item.alpha * 0.66 })
      .stroke({ color: PEARL, width: 0.7, alpha: item.alpha * 0.7 });
    const claws = new PIXI.Graphics()
      .poly([-20, -5, -38, -17, -47, -9, -39, 0])
      .fill({ color: VIOLET, alpha: item.alpha * 0.42 })
      .poly([20, -5, 38, -17, 47, -9, 39, 0])
      .fill({ color: CORAL, alpha: item.alpha * 0.42 });
    const eyes = new PIXI.Graphics()
      .moveTo(-8, -10).lineTo(-10, -17).moveTo(8, -10).lineTo(10, -17)
      .stroke({ color: PEARL, width: 0.8, alpha: 0.7 })
      .circle(-10, -18, 1.6).circle(10, -18, 1.6)
      .fill({ color: CYAN, alpha: 0.85 });
    container.addChild(legs, claws, body, eyes);
    return { container, detail: claws, kind: item.kind };
  }

  function createPlanktonGraphic(PIXI, item) {
    const container = new PIXI.Container();
    const members = [];
    for (let index = 0; index < item.count; index += 1) {
      const angle = seededUnit(`${item.id}-dot-${index}-angle`) * TAU;
      const radius = 12 + seededUnit(`${item.id}-dot-${index}-radius`) * 58;
      const dot = new PIXI.Graphics()
        .circle(0, 0, 0.8 + (index % 4) * 0.35)
        .fill({ color: index % 5 ? CYAN : VIOLET, alpha: item.alpha * (0.46 + (index % 3) * 0.12) });
      dot.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius * 0.58);
      dot.ecologyBaseX = dot.x;
      dot.ecologyBaseY = dot.y;
      members.push(dot);
      container.addChild(dot);
    }
    return { container, detail: members, kind: item.kind };
  }

  function createWildlifeGraphic(PIXI, item) {
    if (item.kind === "jelly") return createJellyGraphic(PIXI, item);
    if (item.kind === "ray") return createRayGraphic(PIXI, item);
    if (item.kind === "school") return createSchoolGraphic(PIXI, item);
    if (item.kind === "seahorse") return createSeahorseGraphic(PIXI, item);
    if (item.kind === "shrimp") return createShrimpGraphic(PIXI, item);
    if (item.kind === "crab") return createCrabGraphic(PIXI, item);
    return createPlanktonGraphic(PIXI, item);
  }

  async function createPixiRenderer(options, onContextLost) {
    const PIXI = globalObject.PIXI;
    if (!PIXI || !PIXI.Application) throw new Error("PixiJS 不可用");
    if (!ecosystemCore || typeof ecosystemCore.create !== "function") throw new Error("生态仿真模块不可用");

    const { host, onEcoEvent, onSelect, reducedMotion } = options;
    const mobile = isMobileViewport();
    const interactionTarget = host.closest(".aquarium-panel") || host;
    const app = new PIXI.Application();
    await app.init({
      antialias: !mobile,
      autoDensity: true,
      backgroundAlpha: 0,
      preference: "webgl",
      powerPreference: "high-performance",
      resolution: Math.min(globalObject.devicePixelRatio || 1, mobile ? 1.5 : 2),
      resizeTo: host,
    });

    app.canvas.className = "aquarium-surface";
    app.canvas.setAttribute("aria-hidden", "true");
    host.replaceChildren(app.canvas);
    app.stage.sortableChildren = true;
    app.ticker.maxFPS = mobile ? 40 : 60;

    const backdrop = new PIXI.Graphics();
    const rayLayer = new PIXI.Graphics();
    const waterBaseLayer = new PIXI.Container();
    const farLayer = new PIXI.Container();
    const midLayer = new PIXI.Container();
    const wildlifeLayer = new PIXI.Container();
    const fishLayer = new PIXI.Container();
    const foodLayer = new PIXI.Graphics();
    const frontLayer = new PIXI.Container();
    const particleLayer = new PIXI.Container();
    const rippleLayer = new PIXI.Graphics();
    const waterOverlayLayer = new PIXI.Container();
    backdrop.zIndex = 0;
    rayLayer.zIndex = 1;
    farLayer.zIndex = 2;
    midLayer.zIndex = 3;
    wildlifeLayer.zIndex = 3.5;
    fishLayer.zIndex = 4;
    foodLayer.zIndex = 4.5;
    frontLayer.zIndex = 5;
    particleLayer.zIndex = 6;
    rippleLayer.zIndex = 7;
    waterBaseLayer.zIndex = 0;
    waterOverlayLayer.zIndex = 2;
    waterBaseLayer.sortableChildren = true;
    waterOverlayLayer.sortableChildren = true;
    fishLayer.sortableChildren = true;
    fishLayer.zIndex = 1;
    waterBaseLayer.addChild(backdrop, rayLayer, farLayer, midLayer, wildlifeLayer);
    waterOverlayLayer.addChild(foodLayer, frontLayer, particleLayer, rippleLayer);
    app.stage.addChild(waterBaseLayer, fishLayer, waterOverlayLayer);

    let fish = options.fish || [];
    let selectedId = options.selectedId || null;
    let destroyed = false;
    let width = Math.max(host.clientWidth, 1);
    let height = Math.max(host.clientHeight, 1);
    let metrics = worldMetrics(width, height);
    let environment = buildEnvironmentData(metrics.width, metrics.height, mobile);
    let wildlife = buildWildlifeData(metrics.width, metrics.height, mobile);
    const ecosystem = ecosystemCore.create({
      height: metrics.height,
      mobile,
      onEvent: onEcoEvent,
      reducedMotion,
      width: metrics.width,
    });
    let elapsed = 0;
    const camera = {
      vx: 0,
      vy: 0,
      x: (metrics.width - width) * 0.5,
      y: (metrics.height - height) * 0.5,
    };
    const views = new Map();
    const states = new Map();
    const plants = [];
    const particles = [];
    const wildlifeViews = [];
    let gesture = null;
    let holdTimer = 0;
    let displacementTexture = null;
    let displacementSprite = null;
    let displacementFilter = null;
    let displacementContext = null;
    let displacementImage = null;
    let filterAccumulator = 0;

    function setupWaterFilter() {
      if (reducedMotion || !PIXI.DisplacementFilter || !PIXI.Texture || !PIXI.Sprite) return;
      try {
        const mapCanvas = document.createElement("canvas");
        mapCanvas.width = mobile ? 40 : 64;
        mapCanvas.height = mobile ? 24 : 36;
        displacementContext = mapCanvas.getContext("2d", { alpha: false });
        if (!displacementContext) return;
        displacementImage = displacementContext.createImageData(mapCanvas.width, mapCanvas.height);
        displacementTexture = PIXI.Texture.from(mapCanvas);
        displacementSprite = new PIXI.Sprite(displacementTexture);
        displacementSprite.position.set(0, 0);
        displacementSprite.width = width;
        displacementSprite.height = height;
        app.stage.addChild(displacementSprite);
        displacementFilter = new PIXI.DisplacementFilter({
          resolution: mobile ? 0.5 : 0.75,
          scale: { x: mobile ? 2.6 : 4.2, y: mobile ? 2.1 : 3.4 },
          sprite: displacementSprite,
        });
        const filterArea = new PIXI.Rectangle(0, 0, width, height);
        waterBaseLayer.filterArea = filterArea;
        waterOverlayLayer.filterArea = filterArea;
        waterBaseLayer.filters = [displacementFilter];
        waterOverlayLayer.filters = [displacementFilter];
      } catch {
        displacementFilter = null;
      }
    }

    function updateWaterFilter(dt) {
      if (!displacementFilter || !displacementContext || !displacementImage || !displacementTexture) return;
      filterAccumulator += dt;
      if (filterAccumulator < 0.05) return;
      filterAccumulator = 0;
      const imageWidth = displacementImage.width;
      const imageHeight = displacementImage.height;
      const data = displacementImage.data;
      const twilight = ecosystem.getTwilight();
      for (let row = 0; row < imageHeight; row += 1) {
        for (let column = 0; column < imageWidth; column += 1) {
          const worldX = camera.x + column / Math.max(imageWidth - 1, 1) * width;
          const worldY = camera.y + row / Math.max(imageHeight - 1, 1) * height;
          const flow = ecosystem.sampleFlow(worldX, worldY);
          const caustic = Math.sin(column * 0.46 + elapsed * 0.68) * Math.cos(row * 0.51 - elapsed * 0.42) * (2.8 + twilight * 2.2);
          const pixel = (row * imageWidth + column) * 4;
          data[pixel] = clamp(128 + flow.x * 1.9 + caustic, 0, 255);
          data[pixel + 1] = clamp(128 + flow.y * 2.2 - caustic, 0, 255);
          data[pixel + 2] = 128 + Math.round(caustic * 0.5);
          data[pixel + 3] = 255;
        }
      }
      displacementContext.putImageData(displacementImage, 0, 0);
      displacementTexture.source.update();
    }

    function drawBackdrop() {
      backdrop.clear()
        .rect(0, 0, width, height).fill({ color: 0x041019 })
        .ellipse(width * 0.7, height * 0.12, width * 0.72, height * 0.48).fill({ color: 0x174b55, alpha: 0.12 })
        .ellipse(width * 0.22, height * 0.62, width * 0.62, height * 0.58).fill({ color: VIOLET, alpha: 0.045 })
        .rect(0, height * 0.72, width, height * 0.28).fill({ color: 0x02090d, alpha: 0.32 });
      rayLayer.clear();
      const rayCount = mobile ? 3 : 6;
      for (let index = 0; index < rayCount; index += 1) {
        const start = width * (0.03 + index * 0.17);
        rayLayer.poly([start, -20, start + width * 0.045, -20, start + width * 0.2, height, start - width * 0.05, height])
          .fill({ color: index % 2 ? VIOLET : CYAN, alpha: 0.012 + index * 0.002 });
      }
    }

    function clearLayer(layer) {
      layer.removeChildren().forEach((child) => child.destroy({ children: true }));
    }

    function populateEnvironmentLayer(layer, items, groundColor, groundY, parallax) {
      const ground = new PIXI.Graphics()
        .rect(0, groundY, metrics.width, metrics.height - groundY + 60)
        .fill({ color: groundColor, alpha: 0.78 });
      layer.addChild(ground);
      items.forEach((item) => {
        let display;
        if (item.kind === "kelp") display = createKelpGraphic(PIXI, item);
        else if (item.kind === "coral") display = createCoralGraphic(PIXI, item);
        else display = createRockGraphic(PIXI, item);
        layer.addChild(display);
        if (item.kind === "kelp") plants.push({ display, item, parallax });
      });
    }

    function buildEnvironment() {
      plants.length = 0;
      clearLayer(farLayer);
      clearLayer(midLayer);
      clearLayer(frontLayer);
      populateEnvironmentLayer(farLayer, environment.far, 0x07161b, metrics.height * 0.9, 0.24);
      populateEnvironmentLayer(midLayer, environment.mid, 0x071115, metrics.height * 0.94, 0.63);
      populateEnvironmentLayer(frontLayer, environment.front, 0x03090c, metrics.height * 0.975, 1.04);
      ecosystem.setPlants([...environment.far, ...environment.mid, ...environment.front]);
    }

    function buildWildlife() {
      clearLayer(wildlifeLayer);
      wildlifeViews.length = 0;
      wildlife.forEach((item) => {
        const view = createWildlifeGraphic(PIXI, item);
        view.item = item;
        wildlifeViews.push(view);
        wildlifeLayer.addChild(view.container);
      });
      host.dataset.wildlifeCount = String(wildlife.length);
      host.dataset.wildlifeKinds = [...new Set(wildlife.map((item) => item.kind))].join(",");
    }

    function seedParticles() {
      clearLayer(particleLayer);
      particles.length = 0;
      const count = reducedMotion ? 12 : mobile ? 32 : 64;
      for (let index = 0; index < count; index += 1) {
        const hash = core.hashString(`eco-particle-${index}`);
        const radius = 0.6 + (hash % 22) / 10;
        const graphic = new PIXI.Graphics().circle(0, 0, radius)
          .fill({ color: index % 7 === 0 ? VIOLET : CYAN, alpha: radius > 2 ? 0.13 : 0.28 });
        const particle = {
          drift: ((hash >>> 8) % 12) / 10,
          graphic,
          phase: (hash % 628) / 100,
          speed: 5 + ((hash >>> 21) % 18),
          x: ((hash >>> 3) % 1000) / 1000 * width,
          y: ((hash >>> 13) % 1000) / 1000 * height,
        };
        graphic.position.set(particle.x, particle.y);
        particles.push(particle);
        particleLayer.addChild(graphic);
      }
    }

    function drawEcosystemLayers() {
      foodLayer.clear();
      ecosystem.getFood().forEach((item, index) => {
        const life = Math.max(0, 1 - item.age / item.maxAge);
        const color = index % 3 === 0 ? VIOLET : index % 2 ? CYAN : PEARL;
        foodLayer.circle(item.x, item.y, item.radius * (0.88 + Math.sin(elapsed * 2.1 + index) * 0.12))
          .fill({ color, alpha: 0.28 + life * 0.48 });
        foodLayer.circle(item.x, item.y, item.radius * 2.7)
          .stroke({ color, width: 0.45, alpha: life * 0.18 });
      });

      rippleLayer.clear();
      ecosystem.getRipples().forEach((ripple) => {
        const progress = clamp(ripple.age / ripple.maxAge, 0, 1);
        const radius = ripple.maxRadius * progress;
        const alpha = (1 - progress) * ripple.strength;
        rippleLayer.circle(ripple.x, ripple.y, radius)
          .stroke({ color: CYAN, width: 1.1, alpha: alpha * 0.32 });
        rippleLayer.circle(ripple.x, ripple.y, Math.max(0, radius - 12))
          .stroke({ color: VIOLET, width: 0.65, alpha: alpha * 0.18 });
      });
    }

    function rebuildFish() {
      const previousStates = new Map(states);
      clearLayer(fishLayer);
      views.clear();
      states.clear();
      fish.forEach((item) => {
        const view = createGlassFish(PIXI, item);
        const state = previousStates.get(item.id) || createMotionState(item, metrics.width, metrics.height);
        state.x = clamp(state.x, 28, metrics.width - 28);
        state.y = clamp(state.y, 28, metrics.height - 28);
        state.patrolY = clamp(state.patrolY, metrics.height * 0.14, metrics.height * 0.82);
        view.container.position.set(state.x, state.y);
        view.container.zIndex = Math.round(state.traits.depth * 100);
        views.set(item.id, view);
        states.set(item.id, state);
        fishLayer.addChild(view.container);
      });
    }

    function applyCamera() {
      farLayer.position.set(-camera.x * 0.24, -camera.y * 0.18);
      midLayer.position.set(-camera.x * 0.63, -camera.y * 0.58);
      wildlifeLayer.position.set(-camera.x * 0.82, -camera.y * 0.78);
      fishLayer.position.set(-camera.x, -camera.y);
      foodLayer.position.set(-camera.x, -camera.y);
      frontLayer.position.set(-camera.x * 1.04, -camera.y * 1.02);
      rippleLayer.position.set(-camera.x, -camera.y);
      const cameraX = String(Math.round(camera.x));
      const cameraY = String(Math.round(camera.y));
      if (host.dataset.cameraX !== cameraX) host.dataset.cameraX = cameraX;
      if (host.dataset.cameraY !== cameraY) host.dataset.cameraY = cameraY;
      host.dataset.worldWidth = String(Math.round(metrics.width));
      host.dataset.worldHeight = String(Math.round(metrics.height));
      host.dataset.environmentCount = String(environment.far.length + environment.mid.length + environment.front.length);
    }

    function updateCamera(dt) {
      const maxX = Math.max(0, metrics.width - width);
      const maxY = Math.max(0, metrics.height - height);
      if (!gesture || gesture.type !== "camera") {
        if (reducedMotion) {
          camera.vx = 0;
          camera.vy = 0;
        } else {
          camera.x += camera.vx * dt;
          camera.y += camera.vy * dt;
          const damping = Math.pow(0.9, dt * 60);
          camera.vx *= damping;
          camera.vy *= damping;
        }
      }
      const targetX = clamp(camera.x, 0, maxX);
      const targetY = clamp(camera.y, 0, maxY);
      if (!gesture || gesture.type !== "camera") {
        camera.x = lerp(camera.x, targetX, Math.min(1, dt * 8.5));
        camera.y = lerp(camera.y, targetY, Math.min(1, dt * 8.5));
      }
      camera.x = clamp(camera.x, -OVERSCROLL, maxX + OVERSCROLL);
      camera.y = clamp(camera.y, -OVERSCROLL, maxY + OVERSCROLL);
    }

    function update(ticker) {
      if (destroyed || document.hidden) return;
      const dt = Math.min(ticker.deltaMS, 45) / 1000;
      elapsed += dt;
      ecosystem.step(dt);
      updateCamera(dt);
      updateFishMotion({
        camera,
        dt,
        elapsed,
        ecosystem,
        fish,
        mobile,
        obstacles: environment.obstacles,
        reducedMotion,
        selectedId,
        states,
        viewportHeight: height,
        viewportWidth: width,
        worldHeight: metrics.height,
        worldWidth: metrics.width,
      });

      plants.forEach(({ display, item }) => {
        const pose = ecosystem.getPlantPose(item.id);
        const totalAngle = Math.atan2(pose.bendX, Math.max(item.height - pose.bendY, 1));
        const segments = display.ecoSegments || [];
        segments.forEach((segment, segmentIndex) => {
          const ratio = (segmentIndex + 1) / Math.max(segments.length, 1);
          segment.rotation = totalAngle / Math.max(segments.length, 1) * (0.7 + ratio * 0.8);
        });
        display.scale.y = 1 - clamp(pose.bendY / Math.max(item.height, 1), -0.2, 0.24) * 0.12;
        display.alpha = pose.dragging ? 1 : 0.88;
      });

      wildlifeViews.forEach((view) => {
        const pose = wildlifePose(view.item, elapsed, metrics.width, metrics.height, reducedMotion, ecosystem);
        view.pose = pose;
        const direction = view.item.direction || 1;
        const scale = view.item.size * pose.pulse;
        view.container.position.set(pose.x, pose.y);
        view.container.rotation = pose.rotation;
        view.container.scale.set(scale * direction, scale);
        if (view.kind === "jelly") {
          view.detail.scale.y = 0.9 + Math.sin(elapsed * 0.82 + view.item.phase) * (reducedMotion ? 0.015 : 0.08);
        } else if (view.kind === "ray") {
          view.detail.scale.y = 0.9 + Math.sin(elapsed * 0.72 + view.item.phase) * (reducedMotion ? 0.02 : 0.16);
        } else if (view.kind === "school") {
          view.detail.forEach((member, index) => {
            member.y = member.ecologyBaseY + Math.sin(elapsed * 1.1 + view.item.phase + index * 0.8) * (reducedMotion ? 0.35 : 2.4);
          });
        } else if (view.kind === "seahorse" || view.kind === "shrimp") {
          view.detail.rotation = Math.sin(elapsed * 1.5 + view.item.phase) * (reducedMotion ? 0.015 : 0.12);
        } else if (view.kind === "crab") {
          view.detail.rotation = Math.sin(elapsed * 2.4 + view.item.phase) * 0.05 + pose.reaction * 0.12;
        } else if (view.kind === "plankton") {
          view.detail.forEach((member, index) => {
            const spread = 1 + pose.reaction * 0.85;
            member.x = member.ecologyBaseX * spread + Math.sin(elapsed * 0.8 + index) * 1.6;
            member.y = member.ecologyBaseY * spread + Math.cos(elapsed * 0.7 + index * 0.6) * 1.4;
          });
        }
        view.container.alpha = clamp(0.42 + ecosystem.getTwilight() * 0.28 + pose.reaction * 0.3, 0.32, 1);
      });

      particles.forEach((particle) => {
        const flow = ecosystem.sampleFlow(camera.x + particle.x, camera.y + particle.y);
        particle.y -= particle.speed * dt;
        particle.x += Math.sin(elapsed * 0.44 + particle.phase) * particle.drift * dt + flow.x * dt * 0.055;
        particle.y += flow.y * dt * 0.035;
        if (particle.y < -8) {
          particle.y = height + 8;
          particle.x = (particle.x + width * 0.31) % width;
        }
        particle.graphic.position.set(particle.x, particle.y);
      });

      fish.forEach((item) => {
        const view = views.get(item.id);
        const state = states.get(item.id);
        if (!view || !state) return;
        const isSelected = item.id === selectedId;
        if (isSelected) {
          const selectedX = String(Math.round(state.x - camera.x));
          const selectedY = String(Math.round(state.y - camera.y));
          if (host.dataset.selectedFishX !== selectedX) host.dataset.selectedFishX = selectedX;
          if (host.dataset.selectedFishY !== selectedY) host.dataset.selectedFishY = selectedY;
          host.dataset.selectedFishId = item.id;
          host.dataset.selectedFishEcoState = state.ecoState || "cruise";
        }
        const depthScale = 0.62 + state.traits.depth * 0.54;
        const velocityRatio = clamp(Math.hypot(state.vx, state.vy) / Math.max(state.baseSpeed, 1), 0.25, 1.8);
        const dragScale = state.dragging ? 1.13 : 1;
        const scale = view.baseScale * depthScale * dragScale;
        view.container.position.set(state.x, state.y);
        view.container.scale.set(scale * (state.visualDirection < 0 ? -1 : 1), scale);
        view.container.rotation = clamp(state.vy / Math.max(Math.abs(state.vx), 20) * 0.16, -0.2, 0.2) * (state.visualDirection < 0 ? -1 : 1);
        view.container.alpha = selectedId && !isSelected ? 0.48 : 0.74 + state.traits.depth * 0.26;
        view.tail.rotation = Math.sin(elapsed * (2.4 + item.speed * 1.7) + state.phase) * state.traits.finAmplitude * (0.38 + velocityRatio * 0.34);
        view.fins.rotation = Math.sin(elapsed * 1.35 + state.phase) * state.traits.finAmplitude * 0.14;
        view.aura.alpha = state.dragging ? 1 : isSelected ? 0.72 : 0.32;
      });
      drawEcosystemLayers();
      host.dataset.ecoFoodCount = String(ecosystem.getFood().length);
      host.dataset.ecoRippleCount = String(ecosystem.getRipples().length);
      host.dataset.ecoTwilight = ecosystem.getTwilight().toFixed(3);
      rayLayer.alpha = 0.54 + (1 - ecosystem.getTwilight()) * 0.46;
      updateWaterFilter(dt);
      applyCamera();
    }

    function screenPoint(event) {
      const bounds = host.getBoundingClientRect();
      return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    }

    function fishAtPoint(point) {
      const worldX = point.x + camera.x;
      const worldY = point.y + camera.y;
      const candidates = [...fish].sort((a, b) => core.deriveVisualTraits(b.seed).depth - core.deriveVisualTraits(a.seed).depth);
      return candidates.find((item) => {
        const state = states.get(item.id);
        if (!state) return false;
        const radius = 68 * item.size * (0.62 + state.traits.depth * 0.54);
        return Math.hypot(state.x - worldX, state.y - worldY) <= radius;
      }) || null;
    }

    function plantAtPoint(point) {
      let nearest = null;
      let nearestDistance = 44;
      plants.forEach((entry) => {
        const pose = ecosystem.getPlantPose(entry.item.id);
        const tipX = entry.item.x - camera.x * entry.parallax + pose.bendX;
        const tipY = entry.item.y - camera.y * entry.parallax - entry.item.height + pose.bendY;
        const distance = Math.hypot(point.x - tipX, point.y - tipY);
        if (distance >= nearestDistance) return;
        nearest = entry;
        nearestDistance = distance;
      });
      return nearest;
    }

    function wildlifeAtPoint(point) {
      return [...wildlifeViews].reverse().find((view) => {
        const pose = view.pose || wildlifePose(view.item, elapsed, metrics.width, metrics.height, reducedMotion, ecosystem);
        const screenX = pose.x - camera.x * 0.82;
        const screenY = pose.y - camera.y * 0.78;
        const radius = view.kind === "ray" ? 78 : view.kind === "school" || view.kind === "plankton" ? 62 : 46;
        return Math.hypot(point.x - screenX, point.y - screenY) <= radius * view.item.size;
      }) || null;
    }

    function clearHoldTimer() {
      if (!holdTimer) return;
      globalObject.clearTimeout(holdTimer);
      holdTimer = 0;
    }

    function feedAt(nx = 0.5, ny = 0.18) {
      return ecosystem.feedAt(camera.x + clamp(nx, 0, 1) * width, camera.y + clamp(ny, 0, 1) * height, mobile ? 5 : 7);
    }

    function pulseAt(nx = 0.5, ny = 0.52) {
      return ecosystem.pulseAt(camera.x + clamp(nx, 0, 1) * width, camera.y + clamp(ny, 0, 1) * height, 1);
    }

    function handlePointerDown(event) {
      if (event.button !== 0 || gesture) return;
      const point = screenPoint(event);
      const hit = fishAtPoint(point);
      const plantHit = hit ? null : plantAtPoint(point);
      const wildlifeHit = hit || plantHit ? null : wildlifeAtPoint(point);
      const now = Date.now();
      const type = hit ? "fish" : plantHit ? "plant" : wildlifeHit ? "wildlife" : "camera";
      gesture = {
        fishId: hit?.id || null,
        plantId: plantHit?.item.id || null,
        plantParallax: plantHit?.parallax || 1,
        wildlifeId: wildlifeHit?.item.id || null,
        wildlifeKind: wildlifeHit?.item.kind || null,
        lastTime: now,
        lastX: point.x,
        lastY: point.y,
        longPressed: false,
        moved: false,
        pointerId: event.pointerId,
        startX: point.x,
        startY: point.y,
        type,
      };
      if (hit) {
        const state = states.get(hit.id);
        state.dragOffsetX = state.x - (point.x + camera.x);
        state.dragOffsetY = state.y - (point.y + camera.y);
        state.releaseTimer = 0;
        state.dragging = true;
        state.vx = 0;
        state.vy = 0;
      } else if (plantHit) {
        const pose = ecosystem.getPlantPose(plantHit.item.id);
        ecosystem.dragPlant(plantHit.item.id, pose.bendX, pose.bendY);
      } else {
        camera.vx = 0;
        camera.vy = 0;
      }
      if (type === "camera") {
        const pointerId = event.pointerId;
        holdTimer = globalObject.setTimeout(() => {
          if (!gesture || gesture.pointerId !== pointerId || gesture.moved) return;
          gesture.longPressed = true;
          ecosystem.feedAt(camera.x + gesture.startX, camera.y + gesture.startY, mobile ? 5 : 7);
          host.dataset.interaction = "feeding";
        }, LONG_PRESS_MS);
      }
      host.setPointerCapture(event.pointerId);
      interactionTarget.focus({ preventScroll: true });
      event.preventDefault();
    }

    function handlePointerMove(event) {
      if (!gesture || gesture.pointerId !== event.pointerId) return;
      const point = screenPoint(event);
      const totalDistance = Math.hypot(point.x - gesture.startX, point.y - gesture.startY);
      if (!gesture.moved && totalDistance >= DRAG_THRESHOLD) {
        gesture.moved = true;
        clearHoldTimer();
        if (gesture.type === "wildlife") gesture.type = "camera";
        host.dataset.interaction = gesture.type === "fish" ? "dragging-fish" : gesture.type === "plant" ? "dragging-plant" : "panning";
      }
      const now = Date.now();
      const dt = Math.max(16, now - gesture.lastTime) / 1000;
      const dx = point.x - gesture.lastX;
      const dy = point.y - gesture.lastY;
      if (gesture.moved) {
        if (gesture.type === "camera") {
          camera.x -= dx;
          camera.y -= dy;
          camera.vx = clamp(-dx / dt, -900, 900);
          camera.vy = clamp(-dy / dt, -900, 900);
          ecosystem.injectWake(camera.x + point.x, camera.y + point.y, dx / dt, dy / dt, mobile ? 112 : 158);
        } else if (gesture.type === "fish") {
          const state = states.get(gesture.fishId);
          if (state) {
            state.x = clamp(point.x + camera.x + state.dragOffsetX, 28, metrics.width - 28);
            state.y = clamp(point.y + camera.y + state.dragOffsetY, 28, metrics.height - 28);
            state.vx = clamp(dx / dt, -780, 780);
            state.vy = clamp(dy / dt, -780, 780);
            if (Math.abs(state.vx) > 2) state.visualDirection = state.vx < 0 ? -1 : 1;
          }
        } else if (gesture.type === "plant") {
          const plant = plants.find((entry) => entry.item.id === gesture.plantId);
          if (plant) {
            const rootX = plant.item.x - camera.x * plant.parallax;
            const idealTipY = plant.item.y - camera.y * plant.parallax - plant.item.height;
            ecosystem.dragPlant(plant.item.id, point.x - rootX, point.y - idealTipY);
          }
        }
      }
      gesture.lastX = point.x;
      gesture.lastY = point.y;
      gesture.lastTime = now;
      event.preventDefault();
    }

    function finishGesture(event, cancelled = false) {
      if (!gesture || gesture.pointerId !== event.pointerId) return;
      clearHoldTimer();
      const finished = gesture;
      host.dataset.lastGesture = finished.type;
      host.dataset.lastGestureMoved = String(finished.moved && !cancelled);
      if (finished.type === "fish") host.dataset.lastDraggedFish = finished.fishId;
      if (finished.type === "fish") {
        const state = states.get(finished.fishId);
        if (state) {
          state.dragging = false;
          if (finished.moved && !cancelled) {
            if (reducedMotion) {
              state.vx = state.direction * state.baseSpeed * 0.35;
              state.vy = 0;
            }
            state.releaseTimer = reducedMotion ? 0 : 0.9;
            state.patrolY = clamp(state.y, metrics.height * 0.14, metrics.height * 0.82);
          } else {
            state.vx = state.direction * state.baseSpeed * 0.55;
            state.vy = 0;
          }
        }
        if (!finished.moved && !cancelled) onSelect(finished.fishId);
      } else if (finished.type === "plant") {
        ecosystem.releasePlant(finished.plantId);
      } else if (finished.type === "wildlife") {
        if (!finished.moved && !cancelled) ecosystem.interactWildlife(finished.wildlifeId, finished.wildlifeKind);
      } else {
        if (!finished.moved && !finished.longPressed && !cancelled) {
          ecosystem.pulseAt(camera.x + finished.startX, camera.y + finished.startY, 1);
        }
        if (reducedMotion) {
          camera.vx = 0;
          camera.vy = 0;
        }
      }
      gesture = null;
      delete host.dataset.interaction;
      if (host.hasPointerCapture(event.pointerId)) host.releasePointerCapture(event.pointerId);
      event.preventDefault();
    }

    function handleKeyDown(event) {
      if (event.key === " " || event.code === "Space") {
        pulseAt();
        event.preventDefault();
        return;
      }
      if (event.key === "f" || event.key === "F") {
        feedAt();
        event.preventDefault();
        return;
      }
      const amount = event.shiftKey ? 160 : 64;
      const moves = {
        ArrowDown: [0, amount],
        ArrowLeft: [-amount, 0],
        ArrowRight: [amount, 0],
        ArrowUp: [0, -amount],
      };
      const move = moves[event.key];
      if (!move) return;
      panBy(move[0], move[1]);
      event.preventDefault();
    }

    function panBy(dx, dy) {
      const maxX = Math.max(0, metrics.width - width);
      const maxY = Math.max(0, metrics.height - height);
      camera.x = clamp(camera.x + dx, 0, maxX);
      camera.y = clamp(camera.y + dy, 0, maxY);
      camera.vx = 0;
      camera.vy = 0;
      applyCamera();
    }

    function resize() {
      if (destroyed) return;
      const nextWidth = Math.max(host.clientWidth, 1);
      const nextHeight = Math.max(host.clientHeight, 1);
      const nextMetrics = worldMetrics(nextWidth, nextHeight);
      const cameraRatioX = camera.x / Math.max(metrics.width - width, 1);
      const cameraRatioY = camera.y / Math.max(metrics.height - height, 1);
      const worldRatioX = nextMetrics.width / metrics.width;
      const worldRatioY = nextMetrics.height / metrics.height;
      states.forEach((state) => {
        state.x *= worldRatioX;
        state.y *= worldRatioY;
        state.patrolY *= worldRatioY;
      });
      width = nextWidth;
      height = nextHeight;
      metrics = nextMetrics;
      ecosystem.resize(metrics.width, metrics.height, isMobileViewport());
      camera.x = clamp(cameraRatioX * Math.max(metrics.width - width, 0), 0, Math.max(metrics.width - width, 0));
      camera.y = clamp(cameraRatioY * Math.max(metrics.height - height, 0), 0, Math.max(metrics.height - height, 0));
      environment = buildEnvironmentData(metrics.width, metrics.height, isMobileViewport());
      wildlife = buildWildlifeData(metrics.width, metrics.height, isMobileViewport());
      host.dataset.worldWidth = String(Math.round(metrics.width));
      host.dataset.worldHeight = String(Math.round(metrics.height));
      host.dataset.environmentCount = String(environment.far.length + environment.mid.length + environment.front.length);
      app.renderer.resize(width, height);
      if (displacementSprite) {
        displacementSprite.width = width;
        displacementSprite.height = height;
      }
      if (displacementFilter) {
        const filterArea = new PIXI.Rectangle(0, 0, width, height);
        waterBaseLayer.filterArea = filterArea;
        waterOverlayLayer.filterArea = filterArea;
      }
      drawBackdrop();
      buildEnvironment();
      buildWildlife();
      seedParticles();
      applyCamera();
    }

    function setFish(nextFish, nextSelectedId) {
      fish = Array.isArray(nextFish) ? nextFish.slice(0, 12) : [];
      selectedId = nextSelectedId || null;
      rebuildFish();
    }

    function focusFish(id) {
      selectedId = id || null;
      const state = states.get(selectedId);
      if (!state) return;
      const observationY = height * (isMobileViewport() ? 0.34 : 0.52);
      camera.x = clamp(state.x - width * 0.56, 0, Math.max(metrics.width - width, 0));
      camera.y = clamp(state.y - observationY, 0, Math.max(metrics.height - height, 0));
      if (isMobileViewport()) {
        state.y = clamp(camera.y + observationY, 28, metrics.height - 28);
        state.patrolY = state.y;
      }
      camera.vx = 0;
      camera.vy = 0;
      applyCamera();
    }

    function pauseWhenHidden() {
      if (document.hidden) app.ticker.stop();
      else app.ticker.start();
    }

    function contextLost(event) {
      event.preventDefault();
      onContextLost();
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      clearHoldTimer();
      host.removeEventListener("pointerdown", handlePointerDown);
      host.removeEventListener("pointermove", handlePointerMove);
      host.removeEventListener("pointerup", finishGesture);
      host.removeEventListener("pointercancel", handlePointerCancel);
      interactionTarget.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("visibilitychange", pauseWhenHidden);
      globalObject.removeEventListener("resize", resize);
      app.canvas.removeEventListener("webglcontextlost", contextLost);
      if (displacementTexture && !displacementTexture.destroyed) displacementTexture.destroy(true);
      app.destroy(true, { children: true });
    }

    function handlePointerCancel(event) {
      finishGesture(event, true);
    }

    drawBackdrop();
    buildEnvironment();
    buildWildlife();
    seedParticles();
    rebuildFish();
    applyCamera();
    setupWaterFilter();
    host.addEventListener("pointerdown", handlePointerDown);
    host.addEventListener("pointermove", handlePointerMove);
    host.addEventListener("pointerup", finishGesture);
    host.addEventListener("pointercancel", handlePointerCancel);
    interactionTarget.addEventListener("keydown", handleKeyDown);
    document.addEventListener("visibilitychange", pauseWhenHidden);
    globalObject.addEventListener("resize", resize, { passive: true });
    app.canvas.addEventListener("webglcontextlost", contextLost);
    app.ticker.add(update);

    return { destroy, feedAt, focusFish, mode: "webgl", panBy, pulseAt, resize, setFish };
  }

  function createCanvasRenderer(options) {
    if (!ecosystemCore || typeof ecosystemCore.create !== "function") throw new Error("生态仿真模块不可用");
    const { host, onEcoEvent, onSelect, reducedMotion } = options;
    const interactionTarget = host.closest(".aquarium-panel") || host;
    const canvas = document.createElement("canvas");
    canvas.className = "aquarium-surface fallback-canvas";
    canvas.setAttribute("aria-hidden", "true");
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("Canvas 2D 不可用");
    host.replaceChildren(canvas);

    let fish = (options.fish || []).slice(0, 12);
    let selectedId = options.selectedId || null;
    let width = 1;
    let height = 1;
    let dpr = 1;
    let metrics = worldMetrics(width, height);
    let environment = buildEnvironmentData(metrics.width, metrics.height, isMobileViewport());
    let wildlife = buildWildlifeData(metrics.width, metrics.height, isMobileViewport());
    const ecosystem = ecosystemCore.create({
      height: metrics.height,
      mobile: isMobileViewport(),
      onEvent: onEcoEvent,
      reducedMotion,
      width: metrics.width,
    });
    let lastFrame = 0;
    let elapsed = 0;
    let frameId = 0;
    let destroyed = false;
    let gesture = null;
    let holdTimer = 0;
    const camera = { vx: 0, vy: 0, x: 0, y: 0 };
    const states = new Map();
    const bubbles = Array.from({ length: reducedMotion ? 10 : isMobileViewport() ? 20 : 38 }, (_, index) => {
      const hash = core.hashString(`fallback-bubble-${index}`);
      return {
        phase: (hash % 628) / 100,
        r: 0.7 + (hash % 24) / 10,
        speed: 0.004 + ((hash >>> 21) % 14) / 1000,
        x: ((hash >>> 4) % 1000) / 1000,
        y: ((hash >>> 14) % 1000) / 1000,
      };
    });

    function syncStates() {
      const validIds = new Set(fish.map((item) => item.id));
      states.forEach((_, id) => {
        if (!validIds.has(id)) states.delete(id);
      });
      fish.forEach((item) => {
        if (!states.has(item.id)) states.set(item.id, createMotionState(item, metrics.width, metrics.height));
      });
    }

    function resize() {
      const previousWidth = width;
      const previousHeight = height;
      const previousMetrics = metrics;
      width = Math.max(host.clientWidth, 1);
      height = Math.max(host.clientHeight, 1);
      metrics = worldMetrics(width, height);
      ecosystem.resize(metrics.width, metrics.height, isMobileViewport());
      dpr = Math.min(globalObject.devicePixelRatio || 1, isMobileViewport() ? 1.5 : 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      states.forEach((state) => {
        state.x *= metrics.width / Math.max(previousMetrics.width, 1);
        state.y *= metrics.height / Math.max(previousMetrics.height, 1);
        state.patrolY *= metrics.height / Math.max(previousMetrics.height, 1);
      });
      camera.x *= Math.max(metrics.width - width, 1) / Math.max(previousMetrics.width - previousWidth, 1);
      camera.y *= Math.max(metrics.height - height, 1) / Math.max(previousMetrics.height - previousHeight, 1);
      camera.x = clamp(camera.x || (metrics.width - width) * 0.5, 0, Math.max(metrics.width - width, 0));
      camera.y = clamp(camera.y || (metrics.height - height) * 0.5, 0, Math.max(metrics.height - height, 0));
      environment = buildEnvironmentData(metrics.width, metrics.height, isMobileViewport());
      wildlife = buildWildlifeData(metrics.width, metrics.height, isMobileViewport());
      ecosystem.setPlants([...environment.far, ...environment.mid, ...environment.front]);
      host.dataset.worldWidth = String(Math.round(metrics.width));
      host.dataset.worldHeight = String(Math.round(metrics.height));
      host.dataset.environmentCount = String(environment.far.length + environment.mid.length + environment.front.length);
      host.dataset.wildlifeCount = String(wildlife.length);
      host.dataset.wildlifeKinds = [...new Set(wildlife.map((item) => item.kind))].join(",");
    }

    function updateCamera(dt) {
      const maxX = Math.max(0, metrics.width - width);
      const maxY = Math.max(0, metrics.height - height);
      if (!gesture || gesture.type !== "camera") {
        if (reducedMotion) {
          camera.vx = 0;
          camera.vy = 0;
        } else {
          camera.x += camera.vx * dt;
          camera.y += camera.vy * dt;
          const damping = Math.pow(0.9, dt * 60);
          camera.vx *= damping;
          camera.vy *= damping;
        }
        camera.x = lerp(camera.x, clamp(camera.x, 0, maxX), Math.min(1, dt * 8.5));
        camera.y = lerp(camera.y, clamp(camera.y, 0, maxY), Math.min(1, dt * 8.5));
      }
      camera.x = clamp(camera.x, -OVERSCROLL, maxX + OVERSCROLL);
      camera.y = clamp(camera.y, -OVERSCROLL, maxY + OVERSCROLL);
    }

    function polygon(points, fill, stroke, alpha = 1) {
      context.beginPath();
      context.moveTo(points[0][0], points[0][1]);
      points.slice(1).forEach(([x, y]) => context.lineTo(x, y));
      context.closePath();
      context.globalAlpha = alpha;
      context.fillStyle = fill;
      context.fill();
      if (stroke) {
        context.strokeStyle = stroke;
        context.lineWidth = 0.8;
        context.stroke();
      }
      context.globalAlpha = 1;
    }

    function drawKelp(item, parallax) {
      const x = item.x - camera.x * parallax;
      const y = item.y - camera.y * parallax;
      const pose = ecosystem.getPlantPose(item.id);
      const tipX = x + pose.bendX;
      const tipY = y - item.height + pose.bendY;
      context.globalAlpha = pose.dragging ? Math.min(1, item.alpha * 1.55) : item.alpha;
      context.strokeStyle = `#${item.color.toString(16).padStart(6, "0")}`;
      context.lineWidth = item.width;
      context.lineCap = "round";
      context.beginPath();
      context.moveTo(x, y);
      context.bezierCurveTo(x - pose.bendX * 0.12, y - item.height * 0.34, x + pose.bendX * 0.56, y - item.height * 0.7 + pose.bendY * 0.35, tipX, tipY);
      context.stroke();
      context.globalAlpha = 1;
    }

    function drawRock(item, parallax) {
      const x = item.x - camera.x * parallax;
      const y = item.y - camera.y * parallax;
      context.save();
      context.translate(x, y);
      context.scale(item.skew, 1);
      const color = `#${item.color.toString(16).padStart(6, "0")}`;
      polygon([[-item.radius, 0], [-item.radius * 0.65, -item.radius * 0.55], [-item.radius * 0.12, -item.radius * 0.8], [item.radius * 0.62, -item.radius * 0.58], [item.radius, 0]], color, "#3d5559", item.alpha);
      context.restore();
    }

    function drawCoral(item, parallax) {
      const x = item.x - camera.x * parallax;
      const y = item.y - camera.y * parallax;
      context.globalAlpha = item.alpha;
      context.strokeStyle = `#${item.color.toString(16).padStart(6, "0")}`;
      context.lineWidth = 3;
      context.lineCap = "round";
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x, y - item.height);
      context.moveTo(x, y - item.height * 0.42);
      context.lineTo(x - item.width * 0.5, y - item.height * 0.72);
      context.moveTo(x, y - item.height * 0.58);
      context.lineTo(x + item.width * 0.43, y - item.height * 0.84);
      context.stroke();
      context.globalAlpha = 1;
    }

    function drawEnvironmentLayer(items, parallax, groundRatio, groundColor) {
      const groundY = metrics.height * groundRatio - camera.y * parallax;
      context.fillStyle = groundColor;
      context.fillRect(-camera.x * parallax, groundY, metrics.width, metrics.height - groundY + 100);
      items.forEach((item) => {
        if (item.kind === "kelp") drawKelp(item, parallax);
        else if (item.kind === "coral") drawCoral(item, parallax);
        else drawRock(item, parallax);
      });
    }

    function drawWildlife() {
      wildlife.forEach((item) => {
        const pose = wildlifePose(item, elapsed, metrics.width, metrics.height, reducedMotion, ecosystem);
        const x = pose.x - camera.x * 0.82;
        const y = pose.y - camera.y * 0.78;
        const direction = item.direction || 1;
        context.save();
        context.translate(x, y);
        context.rotate(pose.rotation);
        context.scale(item.size * pose.pulse * direction, item.size * pose.pulse);
        context.globalAlpha = clamp(0.52 + ecosystem.getTwilight() * 0.28 + pose.reaction * 0.2, 0.42, 1);
        context.lineCap = "round";
        context.lineJoin = "round";

        if (item.kind === "jelly") {
          context.shadowColor = "rgba(141,125,255,.16)";
          context.shadowBlur = 15;
          polygon([[-38, 0], [-32, -19], [-17, -33], [0, -39], [17, -33], [32, -19], [38, 0], [19, 7], [0, 3], [-19, 7]], "rgba(184,246,238,.14)", "rgba(244,241,234,.42)", item.alpha + 0.18);
          context.shadowBlur = 0;
          [-22, -8, 8, 22].forEach((offset, index) => {
            const length = 42 + (index % 2) * 16;
            const bend = index % 2 ? 9 : -9;
            context.beginPath();
            context.moveTo(offset, 5);
            context.bezierCurveTo(offset + bend, 18, offset - bend, length * 0.7, offset + bend * 0.5, length);
            context.strokeStyle = index % 2 ? "rgba(141,125,255,.28)" : "rgba(101,241,225,.28)";
            context.lineWidth = 0.8;
            context.stroke();
          });
        } else if (item.kind === "ray") {
          context.beginPath();
          context.moveTo(-35, 0);
          context.bezierCurveTo(-72, 6, -106, -12, -146, 2);
          context.strokeStyle = "rgba(101,241,225,.24)";
          context.lineWidth = 0.8;
          context.stroke();
          context.scale(1, 0.9 + Math.sin(elapsed * 0.72 + item.phase) * (reducedMotion ? 0.02 : 0.16));
          polygon([[-42, 0], [-13, -17], [0, -31], [13, -17], [47, 0], [13, 13], [0, 21], [-13, 13]], "rgba(124,199,192,.17)", "rgba(244,241,234,.28)", item.alpha + 0.22);
        } else if (item.kind === "school") {
          for (let index = 0; index < item.count; index += 1) {
            const row = index % 3;
            const memberX = index * 22 - item.count * 11;
            const memberY = (row - 1) * 14 + (index % 2 ? 4 : -3) + Math.sin(elapsed * 1.1 + item.phase + index * 0.8) * (reducedMotion ? 0.35 : 2.4);
            context.save();
            context.translate(memberX, memberY);
            context.scale(0.72 + (index % 4) * 0.08, 0.72 + (index % 4) * 0.08);
            polygon([[-8, 0], [-15, -5], [-13, 0], [-15, 5]], index % 2 ? "#8d7dff" : "#65f1e1", null, item.alpha * 0.48);
            polygon([[-8, 0], [0, -4], [9, 0], [0, 4]], "#f4f1ea", null, item.alpha * 0.42);
            context.restore();
          }
        } else if (item.kind === "seahorse") {
          context.beginPath();
          context.moveTo(2, -32);
          context.bezierCurveTo(-12, -23, -10, 2, 1, 13);
          context.bezierCurveTo(12, 24, 8, 39, -5, 42);
          context.bezierCurveTo(-18, 45, -19, 34, -11, 30);
          context.strokeStyle = "rgba(101,241,225,.38)";
          context.lineWidth = 4.2;
          context.stroke();
          context.beginPath();
          context.arc(4, -35, 10, 0, TAU);
          context.fillStyle = "rgba(143,200,180,.28)";
          context.fill();
          context.beginPath();
          context.moveTo(10, -37);
          context.lineTo(23, -33);
          context.strokeStyle = "rgba(244,241,234,.5)";
          context.lineWidth = 1;
          context.stroke();
        } else if (item.kind === "shrimp") {
          polygon([[-30, 2], [-21, -10], [2, -13], [18, -6], [9, 8], [-14, 12]], "rgba(198,255,245,.26)", "rgba(244,241,234,.62)", item.alpha + 0.26);
          context.beginPath();
          context.moveTo(9, -4);
          context.bezierCurveTo(32, -19, 46, -12, 58, -23);
          context.moveTo(8, 0);
          context.bezierCurveTo(34, 7, 46, 1, 62, 9);
          context.strokeStyle = "rgba(101,241,225,.52)";
          context.lineWidth = 0.7;
          context.stroke();
        } else if (item.kind === "crab") {
          [-1, 1].forEach((side) => {
            [0, 1, 2].forEach((legIndex) => {
              const legY = -3 + legIndex * 6;
              context.beginPath();
              context.moveTo(side * 17, legY);
              context.lineTo(side * (29 + legIndex * 4), legY + 8);
              context.lineTo(side * (38 + legIndex * 3), legY + 5);
              context.strokeStyle = side > 0 ? "rgba(255,128,106,.48)" : "rgba(141,125,255,.48)";
              context.lineWidth = 1.1;
              context.stroke();
            });
          });
          context.beginPath();
          context.ellipse(0, 0, 24, 14, 0, 0, TAU);
          context.fillStyle = "rgba(127,97,95,.46)";
          context.fill();
          context.strokeStyle = "rgba(244,241,234,.48)";
          context.stroke();
        } else if (item.kind === "plankton") {
          for (let index = 0; index < item.count; index += 1) {
            const angle = seededUnit(`${item.id}-dot-${index}-angle`) * TAU;
            const radius = (12 + seededUnit(`${item.id}-dot-${index}-radius`) * 58) * (1 + pose.reaction * 0.85);
            context.beginPath();
            context.arc(Math.cos(angle) * radius, Math.sin(angle) * radius * 0.58, 0.9 + (index % 4) * 0.35, 0, TAU);
            context.fillStyle = index % 5 ? "rgba(101,241,225,.42)" : "rgba(141,125,255,.5)";
            context.fill();
          }
        }
        context.restore();
      });
    }

    function drawFish(item, state) {
      const selected = item.id === selectedId;
      const depthScale = 0.62 + state.traits.depth * 0.54;
      const scale = item.size * depthScale * (state.dragging ? 1.14 : 1);
      const flip = state.visualDirection < 0 ? -1 : 1;
      const x = state.x - camera.x;
      const y = state.y - camera.y;
      context.save();
      context.translate(x, y);
      context.rotate(clamp(state.vy / Math.max(Math.abs(state.vx), 20) * 0.16, -0.2, 0.2) * (flip < 0 ? -1 : 1));
      context.scale(scale * flip, scale);
      context.globalAlpha = selectedId && !selected ? 0.48 : 0.92;
      context.shadowColor = state.dragging || selected ? item.primary : "transparent";
      context.shadowBlur = state.dragging ? 24 : selected ? 15 : 0;
      const tailWave = Math.sin(elapsed * (2.4 + item.speed) + state.phase) * 8;
      polygon([[-44, 0], [-76, -23 + tailWave], [-66, 0]], item.secondary, "#8d7dff", 0.24);
      polygon([[-44, 0], [-66, 0], [-76, 23 - tailWave]], item.primary, "#65f1e1", 0.2);
      context.beginPath();
      context.ellipse(0, 0, 48, 19 + item.body * 2, 0, 0, TAU);
      context.fillStyle = `${item.primary}38`;
      context.fill();
      context.strokeStyle = "rgba(244,241,234,.72)";
      context.lineWidth = 1;
      context.stroke();
      polygon([[-46, 0], [-15, -18], [2, 0], [-13, 18]], item.secondary, null, 0.23);
      polygon([[-15, -18], [22, -14], [2, 0]], item.primary, null, 0.34);
      polygon([[2, 0], [22, -14], [47, 0], [18, 5]], "#f4f1ea", null, 0.12);
      context.globalAlpha = 1;
      context.fillStyle = "#f4f1ea";
      context.beginPath();
      context.arc(30, -3, 3.2, 0, TAU);
      context.fill();
      context.fillStyle = "#05070b";
      context.beginPath();
      context.arc(31, -3, 1.1, 0, TAU);
      context.fill();
      context.restore();
    }

    function drawCaustics() {
      const twilight = ecosystem.getTwilight();
      context.save();
      context.globalCompositeOperation = "screen";
      context.globalAlpha = reducedMotion ? 0.025 : 0.025 + (1 - twilight) * 0.035;
      context.strokeStyle = "#65f1e1";
      context.lineWidth = 1;
      const count = isMobileViewport() ? 4 : 7;
      for (let index = 0; index < count; index += 1) {
        const x = (index + 0.5) / count * width + Math.sin(elapsed * 0.18 + index) * 42;
        const y = height * (0.16 + (index % 3) * 0.18) + Math.cos(elapsed * 0.21 + index) * 24;
        context.beginPath();
        context.ellipse(x, y, 82 + index * 9, 18 + (index % 2) * 8, Math.sin(elapsed * 0.08 + index) * 0.22, 0, TAU);
        context.stroke();
      }
      context.restore();
    }

    function drawFood() {
      ecosystem.getFood().forEach((item, index) => {
        const x = item.x - camera.x;
        const y = item.y - camera.y;
        const life = Math.max(0, 1 - item.age / item.maxAge);
        context.globalAlpha = 0.28 + life * 0.52;
        context.fillStyle = index % 3 === 0 ? "#8d7dff" : index % 2 ? "#65f1e1" : "#f4f1ea";
        context.beginPath();
        context.arc(x, y, item.radius, 0, TAU);
        context.fill();
      });
      context.globalAlpha = 1;
    }

    function drawRipples() {
      ecosystem.getRipples().forEach((ripple) => {
        const progress = clamp(ripple.age / ripple.maxAge, 0, 1);
        const radius = ripple.maxRadius * progress;
        const alpha = (1 - progress) * ripple.strength;
        context.beginPath();
        context.arc(ripple.x - camera.x, ripple.y - camera.y, radius, 0, TAU);
        context.strokeStyle = `rgba(101,241,225,${alpha * 0.34})`;
        context.lineWidth = 1.1;
        context.stroke();
        context.beginPath();
        context.arc(ripple.x - camera.x, ripple.y - camera.y, Math.max(0, radius - 12), 0, TAU);
        context.strokeStyle = `rgba(141,125,255,${alpha * 0.2})`;
        context.lineWidth = 0.7;
        context.stroke();
      });
    }

    function render(timestamp) {
      if (destroyed) return;
      frameId = globalObject.requestAnimationFrame(render);
      if (document.hidden) return;
      const frameInterval = 1000 / (isMobileViewport() ? 40 : 60);
      if (timestamp - lastFrame < frameInterval) return;
      const dt = Math.min(timestamp - lastFrame || 16.67, 45) / 1000;
      lastFrame = timestamp;
      elapsed += dt;
      ecosystem.step(dt);
      updateCamera(dt);
      const cameraX = String(Math.round(camera.x));
      const cameraY = String(Math.round(camera.y));
      if (host.dataset.cameraX !== cameraX) host.dataset.cameraX = cameraX;
      if (host.dataset.cameraY !== cameraY) host.dataset.cameraY = cameraY;
      updateFishMotion({
        camera,
        dt,
        elapsed,
        ecosystem,
        fish,
        mobile: isMobileViewport(),
        obstacles: environment.obstacles,
        reducedMotion,
        selectedId,
        states,
        viewportHeight: height,
        viewportWidth: width,
        worldHeight: metrics.height,
        worldWidth: metrics.width,
      });

      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      const gradient = context.createRadialGradient(width * 0.68, height * 0.1, 0, width * 0.5, height * 0.52, width * 0.9);
      gradient.addColorStop(0, "#123643");
      gradient.addColorStop(0.42, "#081923");
      gradient.addColorStop(1, "#03090d");
      context.fillStyle = gradient;
      context.fillRect(0, 0, width, height);
      drawCaustics();
      drawEnvironmentLayer(environment.far, 0.24, 0.9, "#07161b");
      drawEnvironmentLayer(environment.mid, 0.63, 0.94, "#071115");
      drawWildlife();
      fish.forEach((item) => {
        const state = states.get(item.id);
        if (!state) return;
        if (item.id === selectedId) {
          const selectedX = String(Math.round(state.x - camera.x));
          const selectedY = String(Math.round(state.y - camera.y));
          if (host.dataset.selectedFishX !== selectedX) host.dataset.selectedFishX = selectedX;
          if (host.dataset.selectedFishY !== selectedY) host.dataset.selectedFishY = selectedY;
          host.dataset.selectedFishId = item.id;
          host.dataset.selectedFishEcoState = state.ecoState || "cruise";
        }
        drawFish(item, state);
      });
      drawFood();
      drawEnvironmentLayer(environment.front, 1.04, 0.975, "#03090c");

      bubbles.forEach((bubble) => {
        const flow = ecosystem.sampleFlow(camera.x + bubble.x * width, camera.y + bubble.y * height);
        bubble.y -= bubble.speed * dt * 60;
        bubble.x = (bubble.x + flow.x * dt / Math.max(width, 1) * 0.08 + 1) % 1;
        if (bubble.y < -0.03) bubble.y = 1.03;
        context.globalAlpha = 0.16;
        context.fillStyle = bubble.r > 2 ? "#8d7dff" : "#65f1e1";
        context.beginPath();
        context.arc(bubble.x * width + Math.sin(elapsed + bubble.phase) * 7, bubble.y * height, bubble.r, 0, TAU);
        context.fill();
      });
      drawRipples();
      host.dataset.ecoFoodCount = String(ecosystem.getFood().length);
      host.dataset.ecoRippleCount = String(ecosystem.getRipples().length);
      host.dataset.ecoTwilight = ecosystem.getTwilight().toFixed(3);
      context.globalAlpha = 1;
    }

    function screenPoint(event) {
      const bounds = canvas.getBoundingClientRect();
      return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    }

    function fishAtPoint(point) {
      const worldX = point.x + camera.x;
      const worldY = point.y + camera.y;
      return [...fish].reverse().find((item) => {
        const state = states.get(item.id);
        return state && Math.hypot(state.x - worldX, state.y - worldY) < 70 * item.size;
      }) || null;
    }

    function plantEntries() {
      return [
        ...environment.far.filter((item) => item.kind === "kelp").map((item) => ({ item, parallax: 0.24 })),
        ...environment.mid.filter((item) => item.kind === "kelp").map((item) => ({ item, parallax: 0.63 })),
        ...environment.front.filter((item) => item.kind === "kelp").map((item) => ({ item, parallax: 1.04 })),
      ];
    }

    function plantAtPoint(point) {
      let nearest = null;
      let nearestDistance = 44;
      plantEntries().forEach((entry) => {
        const pose = ecosystem.getPlantPose(entry.item.id);
        const tipX = entry.item.x - camera.x * entry.parallax + pose.bendX;
        const tipY = entry.item.y - camera.y * entry.parallax - entry.item.height + pose.bendY;
        const distance = Math.hypot(point.x - tipX, point.y - tipY);
        if (distance >= nearestDistance) return;
        nearest = entry;
        nearestDistance = distance;
      });
      return nearest;
    }

    function wildlifeAtPoint(point) {
      return [...wildlife].reverse().find((item) => {
        const pose = wildlifePose(item, elapsed, metrics.width, metrics.height, reducedMotion, ecosystem);
        const screenX = pose.x - camera.x * 0.82;
        const screenY = pose.y - camera.y * 0.78;
        const radius = item.kind === "ray" ? 78 : item.kind === "school" || item.kind === "plankton" ? 62 : 46;
        return Math.hypot(point.x - screenX, point.y - screenY) <= radius * item.size;
      }) || null;
    }

    function clearHoldTimer() {
      if (!holdTimer) return;
      globalObject.clearTimeout(holdTimer);
      holdTimer = 0;
    }

    function feedAt(nx = 0.5, ny = 0.18) {
      return ecosystem.feedAt(camera.x + clamp(nx, 0, 1) * width, camera.y + clamp(ny, 0, 1) * height, isMobileViewport() ? 5 : 7);
    }

    function pulseAt(nx = 0.5, ny = 0.52) {
      return ecosystem.pulseAt(camera.x + clamp(nx, 0, 1) * width, camera.y + clamp(ny, 0, 1) * height, 1);
    }

    function handlePointerDown(event) {
      if (event.button !== 0 || gesture) return;
      const point = screenPoint(event);
      const hit = fishAtPoint(point);
      const plantHit = hit ? null : plantAtPoint(point);
      const wildlifeHit = hit || plantHit ? null : wildlifeAtPoint(point);
      const type = hit ? "fish" : plantHit ? "plant" : wildlifeHit ? "wildlife" : "camera";
      gesture = {
        fishId: hit?.id || null,
        plantId: plantHit?.item.id || null,
        wildlifeId: wildlifeHit?.id || null,
        wildlifeKind: wildlifeHit?.kind || null,
        lastTime: Date.now(),
        lastX: point.x,
        lastY: point.y,
        longPressed: false,
        moved: false,
        pointerId: event.pointerId,
        startX: point.x,
        startY: point.y,
        type,
      };
      if (hit) {
        const state = states.get(hit.id);
        state.dragOffsetX = state.x - (point.x + camera.x);
        state.dragOffsetY = state.y - (point.y + camera.y);
        state.dragging = true;
        state.releaseTimer = 0;
        state.vx = 0;
        state.vy = 0;
      } else if (plantHit) {
        const pose = ecosystem.getPlantPose(plantHit.item.id);
        ecosystem.dragPlant(plantHit.item.id, pose.bendX, pose.bendY);
      } else {
        camera.vx = 0;
        camera.vy = 0;
      }
      if (type === "camera") {
        const pointerId = event.pointerId;
        holdTimer = globalObject.setTimeout(() => {
          if (!gesture || gesture.pointerId !== pointerId || gesture.moved) return;
          gesture.longPressed = true;
          ecosystem.feedAt(camera.x + gesture.startX, camera.y + gesture.startY, isMobileViewport() ? 5 : 7);
          host.dataset.interaction = "feeding";
        }, LONG_PRESS_MS);
      }
      canvas.setPointerCapture(event.pointerId);
      interactionTarget.focus({ preventScroll: true });
      event.preventDefault();
    }

    function handlePointerMove(event) {
      if (!gesture || gesture.pointerId !== event.pointerId) return;
      const point = screenPoint(event);
      if (!gesture.moved && Math.hypot(point.x - gesture.startX, point.y - gesture.startY) >= DRAG_THRESHOLD) {
        gesture.moved = true;
        clearHoldTimer();
        if (gesture.type === "wildlife") gesture.type = "camera";
        host.dataset.interaction = gesture.type === "fish" ? "dragging-fish" : gesture.type === "plant" ? "dragging-plant" : "panning";
      }
      const now = Date.now();
      const dt = Math.max(16, now - gesture.lastTime) / 1000;
      const dx = point.x - gesture.lastX;
      const dy = point.y - gesture.lastY;
      if (gesture.moved) {
        if (gesture.type === "camera") {
          camera.x -= dx;
          camera.y -= dy;
          camera.vx = clamp(-dx / dt, -900, 900);
          camera.vy = clamp(-dy / dt, -900, 900);
          ecosystem.injectWake(camera.x + point.x, camera.y + point.y, dx / dt, dy / dt, isMobileViewport() ? 112 : 158);
        } else if (gesture.type === "fish") {
          const state = states.get(gesture.fishId);
          if (state) {
            state.x = clamp(point.x + camera.x + state.dragOffsetX, 28, metrics.width - 28);
            state.y = clamp(point.y + camera.y + state.dragOffsetY, 28, metrics.height - 28);
            state.vx = clamp(dx / dt, -780, 780);
            state.vy = clamp(dy / dt, -780, 780);
            if (Math.abs(state.vx) > 2) state.visualDirection = state.vx < 0 ? -1 : 1;
          }
        } else if (gesture.type === "plant") {
          const plant = plantEntries().find((entry) => entry.item.id === gesture.plantId);
          if (plant) {
            const rootX = plant.item.x - camera.x * plant.parallax;
            const idealTipY = plant.item.y - camera.y * plant.parallax - plant.item.height;
            ecosystem.dragPlant(plant.item.id, point.x - rootX, point.y - idealTipY);
          }
        }
      }
      gesture.lastX = point.x;
      gesture.lastY = point.y;
      gesture.lastTime = now;
      event.preventDefault();
    }

    function finishGesture(event, cancelled = false) {
      if (!gesture || gesture.pointerId !== event.pointerId) return;
      clearHoldTimer();
      const finished = gesture;
      host.dataset.lastGesture = finished.type;
      host.dataset.lastGestureMoved = String(finished.moved && !cancelled);
      if (finished.type === "fish") host.dataset.lastDraggedFish = finished.fishId;
      if (finished.type === "fish") {
        const state = states.get(finished.fishId);
        if (state) {
          state.dragging = false;
          state.releaseTimer = finished.moved && !reducedMotion ? 0.9 : 0;
          state.patrolY = clamp(state.y, metrics.height * 0.14, metrics.height * 0.82);
        }
        if (!finished.moved && !cancelled) onSelect(finished.fishId);
      } else if (finished.type === "plant") {
        ecosystem.releasePlant(finished.plantId);
      } else if (finished.type === "wildlife") {
        if (!finished.moved && !cancelled) ecosystem.interactWildlife(finished.wildlifeId, finished.wildlifeKind);
      } else {
        if (!finished.moved && !finished.longPressed && !cancelled) {
          ecosystem.pulseAt(camera.x + finished.startX, camera.y + finished.startY, 1);
        }
        if (reducedMotion) {
          camera.vx = 0;
          camera.vy = 0;
        }
      }
      gesture = null;
      delete host.dataset.interaction;
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
      event.preventDefault();
    }

    function handlePointerCancel(event) {
      finishGesture(event, true);
    }

    function panBy(dx, dy) {
      camera.x = clamp(camera.x + dx, 0, Math.max(metrics.width - width, 0));
      camera.y = clamp(camera.y + dy, 0, Math.max(metrics.height - height, 0));
      camera.vx = 0;
      camera.vy = 0;
    }

    function handleKeyDown(event) {
      if (event.key === " " || event.code === "Space") {
        pulseAt();
        event.preventDefault();
        return;
      }
      if (event.key === "f" || event.key === "F") {
        feedAt();
        event.preventDefault();
        return;
      }
      const amount = event.shiftKey ? 160 : 64;
      const moves = { ArrowDown: [0, amount], ArrowLeft: [-amount, 0], ArrowRight: [amount, 0], ArrowUp: [0, -amount] };
      if (!moves[event.key]) return;
      panBy(...moves[event.key]);
      event.preventDefault();
    }

    function setFish(nextFish, nextSelectedId) {
      fish = Array.isArray(nextFish) ? nextFish.slice(0, 12) : [];
      selectedId = nextSelectedId || null;
      syncStates();
    }

    function focusFish(id) {
      selectedId = id || null;
      const state = states.get(selectedId);
      if (!state) return;
      const observationY = height * (isMobileViewport() ? 0.34 : 0.52);
      camera.x = clamp(state.x - width * 0.56, 0, Math.max(metrics.width - width, 0));
      camera.y = clamp(state.y - observationY, 0, Math.max(metrics.height - height, 0));
      if (isMobileViewport()) {
        state.y = clamp(camera.y + observationY, 28, metrics.height - 28);
        state.patrolY = state.y;
      }
      camera.vx = 0;
      camera.vy = 0;
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      clearHoldTimer();
      globalObject.cancelAnimationFrame(frameId);
      globalObject.removeEventListener("resize", resize);
      canvas.removeEventListener("pointerdown", handlePointerDown);
      canvas.removeEventListener("pointermove", handlePointerMove);
      canvas.removeEventListener("pointerup", finishGesture);
      canvas.removeEventListener("pointercancel", handlePointerCancel);
      interactionTarget.removeEventListener("keydown", handleKeyDown);
      canvas.remove();
    }

    resize();
    camera.x = (metrics.width - width) * 0.5;
    camera.y = (metrics.height - height) * 0.5;
    syncStates();
    globalObject.addEventListener("resize", resize, { passive: true });
    canvas.addEventListener("pointerdown", handlePointerDown);
    canvas.addEventListener("pointermove", handlePointerMove);
    canvas.addEventListener("pointerup", finishGesture);
    canvas.addEventListener("pointercancel", handlePointerCancel);
    interactionTarget.addEventListener("keydown", handleKeyDown);
    frameId = globalObject.requestAnimationFrame(render);
    return { destroy, feedAt, focusFish, mode: "canvas", panBy, pulseAt, resize, setFish };
  }

  async function mount(options) {
    if (!options || !options.host) throw new TypeError("AquariumScene.mount 需要 host 元素");
    if (!ecosystemCore || typeof ecosystemCore.create !== "function") throw new Error("生态仿真模块不可用");
    const normalized = {
      fish: Array.isArray(options.fish) ? options.fish.slice(0, 12) : [],
      forceCanvas: Boolean(options.forceCanvas),
      host: options.host,
      onEcoEvent: typeof options.onEcoEvent === "function" ? options.onEcoEvent : () => {},
      onSelect: typeof options.onSelect === "function" ? options.onSelect : () => {},
      reducedMotion: Boolean(options.reducedMotion),
      selectedId: options.selectedId || null,
    };

    let active = null;
    let destroyed = false;
    let fallbackReason = "";

    function announceMode() {
      normalized.host.dispatchEvent(new CustomEvent("aquariummodechange", {
        detail: { mode: active.mode, reason: fallbackReason },
      }));
    }

    function switchToFallback(reason) {
      if (destroyed || (active && active.mode === "canvas")) return;
      fallbackReason = reason || "fallback";
      if (active) active.destroy();
      active = createCanvasRenderer(normalized);
      announceMode();
    }

    if (normalized.forceCanvas) {
      fallbackReason = "forced-canvas";
      active = createCanvasRenderer(normalized);
      announceMode();
    } else try {
      const pixiPromise = createPixiRenderer(normalized, () => switchToFallback("context-lost"));
      let timeoutId = 0;
      const winner = await Promise.race([
        pixiPromise.then((renderer) => ({ renderer, timedOut: false })),
        new Promise((resolve) => {
          timeoutId = globalObject.setTimeout(() => resolve({ renderer: null, timedOut: true }), 4000);
        }),
      ]);
      globalObject.clearTimeout(timeoutId);
      if (winner.timedOut) {
        fallbackReason = "WebGL 初始化超时";
        active = createCanvasRenderer(normalized);
        announceMode();
        pixiPromise.then((lateRenderer) => {
          lateRenderer.destroy();
          if (destroyed || !active || active.mode !== "canvas") return;
          active.destroy();
          active = createCanvasRenderer(normalized);
          announceMode();
        }).catch(() => {});
      } else {
        active = winner.renderer;
        announceMode();
      }
    } catch (error) {
      fallbackReason = error instanceof Error ? error.message : "WebGL 初始化失败";
      active = createCanvasRenderer(normalized);
      announceMode();
    }

    return {
      destroy() {
        destroyed = true;
        if (active) active.destroy();
      },
      feedAt(nx, ny) {
        if (active) return active.feedAt(nx, ny);
        return 0;
      },
      focusFish(id) {
        normalized.selectedId = id || null;
        if (active) active.focusFish(normalized.selectedId);
      },
      get mode() {
        return active ? active.mode : "pending";
      },
      panBy(dx, dy) {
        if (active) active.panBy(dx, dy);
      },
      pulseAt(nx, ny) {
        if (active) return active.pulseAt(nx, ny);
        return null;
      },
      resize() {
        if (active) active.resize();
      },
      setFish(nextFish, selectedId) {
        normalized.fish = Array.isArray(nextFish) ? nextFish.slice(0, 12) : [];
        normalized.selectedId = selectedId || null;
        if (active) active.setFish(normalized.fish, normalized.selectedId);
      },
    };
  }

  globalObject.AquariumScene = { deriveAmbientWildlife: buildWildlifeData, mount };
})(globalThis);
