(function initializeAquariumScene(globalObject) {
  "use strict";

  const core = globalObject.AquariumCore;
  const TAU = Math.PI * 2;
  const DRAG_THRESHOLD = 8;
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
      ? { jelly: 2, ray: 1, school: 1, seahorse: 1 }
      : { jelly: 3, ray: 1, school: 2, seahorse: 2 };

    for (let index = 0; index < counts.jelly; index += 1) {
      const key = `moon-jelly-${index}`;
      wildlife.push({
        alpha: lerp(0.28, 0.44, seededUnit(`${key}-alpha`)),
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
        kind: "seahorse",
        phase: seededUnit(`${key}-phase`) * TAU,
        size: lerp(0.7, 1.04, seededUnit(`${key}-size`)),
        x: worldWidth * lerp(0.14, 0.86, seededUnit(`${key}-x`)),
        y: worldHeight * lerp(0.67, 0.82, seededUnit(`${key}-y`)),
      });
    }

    return wildlife;
  }

  function wildlifePose(item, elapsed, worldWidth, worldHeight, reducedMotion) {
    const time = elapsed * (reducedMotion ? 0.14 : 1);
    if (item.kind === "jelly") {
      return {
        pulse: 0.94 + Math.sin(time * 0.82 + item.phase) * 0.06,
        rotation: Math.sin(time * 0.17 + item.phase) * 0.055,
        x: item.x + Math.sin(time * 0.11 + item.phase) * worldWidth * 0.026,
        y: item.y + Math.sin(time * item.speed + item.phase) * worldHeight * 0.025,
      };
    }
    if (item.kind === "ray" || item.kind === "school") {
      const margin = item.kind === "ray" ? 210 : 140;
      const span = worldWidth + margin * 2;
      const travel = (time * item.speed + item.phase / TAU * span) % span - margin;
      const x = item.direction > 0 ? travel : worldWidth - travel;
      return {
        pulse: 1,
        rotation: Math.sin(time * 0.21 + item.phase) * (item.kind === "ray" ? 0.06 : 0.025),
        x,
        y: item.y + Math.sin(time * 0.3 + item.phase) * worldHeight * (item.kind === "ray" ? 0.045 : 0.025),
      };
    }
    return {
      pulse: 1,
      rotation: Math.sin(time * 0.24 + item.phase) * 0.08,
      x: item.x + Math.sin(time * 0.19 + item.phase) * 9,
      y: item.y + Math.sin(time * 0.27 + item.phase) * 7,
    };
  }

  function updateFishMotion({ fish, states, obstacles, worldWidth, worldHeight, selectedId, elapsed, dt, reducedMotion, camera, viewportWidth, viewportHeight, mobile }) {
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
      new PIX×~´ÚÚ$z{-®éÜj×ÒVÇ6R°¢6öçFW‡Bæ&Vv–åF‚‚“°¢6öçFW‡BæÖ÷fUFòƒ"ÂÓ3"“°¢6öçFW‡Bæ&W¦–W$7W'fUFò‚Ó"ÂÓ#2ÂÓÂ"ÂÂ2“°¢6öçFW‡Bæ&W¦–W$7W'fUFòƒ"Â#BÂ‚Â3’ÂÓRÂC"“°¢6öçFW‡Bæ&W¦–W$7W'fUFò‚Ó‚ÂCRÂÓ’Â3BÂÓÂ3“°¢6öçFW‡Bç7G&ö¶U7G–ÆRÒ'&v&ƒÃ#CÃ##RÂã3‚’#°¢6öçFW‡BæÆ–æUv–GF‚ÒBã#°¢6öçFW‡Bç7G&ö¶R‚“°¢6öçFW‡Bæ&Vv–åF‚‚“°¢6öçFW‡Bæ&2ƒBÂÓ3RÂÂÂDR“°¢6öçFW‡Bæf–ÆÅ7G–ÆRÒ'&v&ƒC2Ã#ÃƒÂã#‚’#°¢6öçFW‡Bæf–ÆÂ‚“°¢6öçFW‡Bæ&Vv–åF‚‚“°¢6öçFW‡BæÖ÷fUFòƒÂÓ3r“°¢6öçFW‡BæÆ–æUFòƒ#2ÂÓ32“°¢6öçFW‡Bç7G&ö¶U7G–ÆRÒ'&v&ƒ#CBÃ#CÃ#3BÂãR’#°¢6öçFW‡BæÆ–æUv–GF‚Ò°¢6öçFW‡Bç7G&ö¶R‚“°¢Ð¢6öçFW‡Bç&W7F÷&R‚“°¢Ò“°¢Ð ¢gVæ7F–öâG&tf—6‚†—FVÒÂ7FFR’°¢6öç7B6VÆV7FVBÒ—FVÒæ–BÓÓÒ6VÆV7FVD–C°¢6öç7BFWF…66ÆRÒãc"²7FFRçG&—G2æFWF‚¢ãSC°¢6öç7B66ÆRÒ—FVÒç6—¦R¢FWF…66ÆR¢‡7FFRæG&vv–æròãB¢“°¢6öç7BfÆ—Ò7FFRçf—7VÄF—&V7F–öâÂòÓ¢°¢6öç7B‚Ò7FFRç‚Ò6ÖW&çƒ°¢6öç7B’Ò7FFRç’Ò6ÖW&ç“°¢6öçFW‡Bç6fR‚“°¢6öçFW‡BçG&ç6ÆFR‡‚Â’“°¢6öçFW‡Bç&÷FFR†6Æ×‡7FFRçg’òÖF‚æÖ‚„ÖF‚æ'2‡7FFRçg‚’Â#’¢ãbÂÓã"Âã"’¢†fÆ—ÂòÓ¢’“°¢6öçFW‡Bç66ÆR‡66ÆR¢fÆ—Â66ÆR“°¢6öçFW‡BævÆö&ÄÇ†Ò6VÆV7FVD–Bbb6VÆV7FVBòãC‚¢ã“#°¢6öçFW‡Bç6†F÷t6öÆ÷"Ò7FFRæG&vv–ærÇÂ6VÆV7FVBò—FVÒç&–Ö'’¢'G&ç7&VçB#°¢6öçFW‡Bç6†F÷t&ÇW"Ò7FFRæG&vv–ærò#B¢6VÆV7FVBòR¢°¢6öç7BF–ÅvfRÒÖF‚ç6–â†VÆ6VB¢ƒ"ãB²—FVÒç7VVB’²7FFRç†6R’¢ƒ°¢öÇ–vöâ…µ²ÓCBÂÒÂ²ÓsbÂÓ#2²F–ÅvfUÒÂ²ÓcbÂÕÒÂ—FVÒç6V6öæF'’Â"3†CvFfb"Âã#B“°¢öÇ–vöâ…µ²ÓCBÂÒÂ²ÓcbÂÒÂ²ÓsbÂ#2ÒF–ÅvfUÕÒÂ—FVÒç&–Ö'’Â"3cVcS"Âã"“°¢6öçFW‡Bæ&Vv–åF‚‚“°¢6öçFW‡BæVÆÆ—6RƒÂÂC‚Â’²—FVÒæ&öG’¢"ÂÂÂDR“°¢6öçFW‡Bæf–ÆÅ7G–ÆRÒG¶—FVÒç&–Ö'—Ó3†°¢6öçFW‡Bæf–ÆÂ‚“°¢6öçFW‡Bç7G&ö¶U7G–ÆRÒ'&v&ƒ#CBÃ#CÃ#3BÂãs"’#°¢6öçFW‡BæÆ–æUv–GF‚Ò°¢6öçFW‡Bç7G&ö¶R‚“°¢öÇ–vöâ…µ²ÓCbÂÒÂ²ÓRÂÓ…ÒÂ³"ÂÒÂ²Ó2Â…ÕÒÂ—FVÒç6V6öæF'’ÂçVÆÂÂã#2“°¢öÇ–vöâ…µ²ÓRÂÓ…ÒÂ³#"ÂÓEÒÂ³"ÂÕÒÂ—FVÒç&–Ö'’ÂçVÆÂÂã3B“°¢öÇ–vöâ…µ³"ÂÒÂ³#"ÂÓEÒÂ³CrÂÒÂ³‚ÂUÕÒÂ"6cFcV"ÂçVÆÂÂã"“°¢6öçFW‡BævÆö&ÄÇ†Ò°¢6öçFW‡Bæf–ÆÅ7G–ÆRÒ"6cFcV#°¢6öçFW‡Bæ&Vv–åF‚‚“°¢6öçFW‡Bæ&2ƒ3ÂÓ2Â2ã"ÂÂDR“°¢6öçFW‡Bæf–ÆÂ‚“°¢6öçFW‡Bæf–ÆÅ7G–ÆRÒ"3Ss"#°¢6öçFW‡Bæ&Vv–åF‚‚“°¢6öçFW‡Bæ&2ƒ3ÂÓ2ÂãÂÂDR“°¢6öçFW‡Bæf–ÆÂ‚“°¢6öçFW‡Bç&W7F÷&R‚“°¢Ð ¢gVæ7F–öâ&VæFW"‡F–ÖW7F×’°¢–b†FW7G&÷–VB’&WGW&ã°¢g&ÖT–BÒvÆö&Äö&¦V7Bç&WVW7Dæ–ÖF–öäg&ÖR‡&VæFW"“°¢–b†Fö7VÖVçBæ†–FFVâ’&WGW&ã°¢6öç7Bg&ÖT–çFW'fÂÒò†—4Öö&–ÆUf–Ww÷'B‚’òC¢c“°¢–b‡F–ÖW7F×ÒÆ7Dg&ÖRÂg&ÖT–çFW'fÂ’&WGW&ã°¢6öç7BGBÒÖF‚æÖ–â‡F–ÖW7F×ÒÆ7Dg&ÖRÇÂbãcrÂCR’ò°¢Æ7Dg&ÖRÒF–ÖW7F×°¢VÆ6VB³ÒGC°¢WFFT6ÖW&†GB“°¢6öç7B6ÖW&‚Ò7G&–ær„ÖF‚ç&÷VæB†6ÖW&ç‚’“°¢6öç7B6ÖW&’Ò7G&–ær„ÖF‚ç&÷VæB†6ÖW&ç’’“°¢–b††÷7BæFF6WBæ6ÖW&‚ÓÒ6ÖW&‚’†÷7BæFF6WBæ6ÖW&‚Ò6ÖW&ƒ°¢–b††÷7BæFF6WBæ6ÖW&’ÓÒ6ÖW&’’†÷7BæFF6WBæ6ÖW&’Ò6ÖW&“°¢WFFTf—6„Ö÷F–öâ‡°¢6ÖW&À¢GBÀ¢VÆ6VBÀ¢f—6‚À¢Öö&–ÆS¢—4Öö&–ÆUf–Ww÷'B‚’À¢ö'7F6ÆW3¢Vçf—&öæÖVçBæö'7F6ÆW2À¢&VGV6VDÖ÷F–öâÀ¢6VÆV7FVD–BÀ¢7FFW2À¢f–Ww÷'D†V–v‡C¢†V–v‡BÀ¢f–Ww÷'Ev–GFƒ¢v–GF‚À¢v÷&ÆD†V–v‡C¢ÖWG&–72æ†V–v‡BÀ¢v÷&ÆEv–GFƒ¢ÖWG&–72çv–GF‚À¢Ò“° ¢6öçFW‡Bç6WEG&ç6f÷&Ò†G"ÂÂÂG"ÂÂ“°¢6öç7Bw&F–VçBÒ6öçFW‡Bæ7&VFU&F–Äw&F–VçB‡v–GF‚¢ãc‚Â†V–v‡B¢ãÂÂv–GF‚¢ãRÂ†V–v‡B¢ãS"Âv–GF‚¢ã’“°¢w&F–VçBæFD6öÆ÷%7F÷ƒÂ"3#3cC2"“°¢w&F–VçBæFD6öÆ÷%7F÷ƒãC"Â"3ƒ“#2"“°¢w&F–VçBæFD6öÆ÷%7F÷ƒÂ"33“B"“°¢6öçFW‡Bæf–ÆÅ7G–ÆRÒw&F–VçC°¢6öçFW‡Bæf–ÆÅ&V7BƒÂÂv–GF‚Â†V–v‡B“°¢G&tVçf—&öæÖVçDÆ–W"†Vçf—&öæÖVçBæf"Âã#BÂã’Â"3sc""“°¢G&tVçf—&öæÖVçDÆ–W"†Vçf—&öæÖVçBæÖ–BÂãc2Âã“BÂ"3sR"“°¢G&uv–ÆFÆ–fR‚“°¢f—6‚æf÷$V6‚‚†—FVÒ’Óâ°¢6öç7B7FFRÒ7FFW2ævWB†—FVÒæ–B“°¢–b‚7FFR’&WGW&ã°¢–b†—FVÒæ–BÓÓÒ6VÆV7FVD–B’°¢6öç7B6VÆV7FVE‚Ò7G&–ær„ÖF‚ç&÷VæB‡7FFRç‚Ò6ÖW&ç‚’“°¢6öç7B6VÆV7FVE’Ò7G&–ær„ÖF‚ç&÷VæB‡7FFRç’Ò6ÖW&ç’’“°¢–b††÷7BæFF6WBç6VÆV7FVDf—6…‚ÓÒ6VÆV7FVE‚’†÷7BæFF6WBç6VÆV7FVDf—6…‚Ò6VÆV7FVEƒ°¢–b††÷7BæFF6WBç6VÆV7FVDf—6…’ÓÒ6VÆV7FVE’’†÷7BæFF6WBç6VÆV7FVDf—6…’Ò6VÆV7FVE“°¢†÷7BæFF6WBç6VÆV7FVDf—6„–BÒ—FVÒæ–C°¢Ð¢G&tf—6‚†—FVÒÂ7FFR“°¢Ò“°¢G&tVçf—&öæÖVçDÆ–W"†Vçf—&öæÖVçBæg&öçBÂãBÂã“sRÂ"33“2"“° ¢'V&&ÆW2æf÷$V6‚‚†'V&&ÆR’Óâ°¢'V&&ÆRç’ÓÒ'V&&ÆRç7VVB¢GB¢c°¢–b†'V&&ÆRç’ÂÓã2’'V&&ÆRç’Òã3°¢6öçFW‡BævÆö&ÄÇ†Òãc°¢6öçFW‡Bæf–ÆÅ7G–ÆRÒ'V&&ÆRç"â"ò"3†CvFfb"¢"3cVcS#°¢6öçFW‡Bæ&Vv–åF‚‚“°¢6öçFW‡Bæ&2†'V&&ÆRç‚¢v–GF‚²ÖF‚ç6–â†VÆ6VB²'V&&ÆRç†6R’¢rÂ'V&&ÆRç’¢†V–v‡BÂ'V&&ÆRç"ÂÂDR“°¢6öçFW‡Bæf–ÆÂ‚“°¢Ò“°¢6öçFW‡BævÆö&ÄÇ†Ò°¢Ð ¢gVæ7F–öâ67&VVåö–çB†WfVçB’°¢6öç7B&÷VæG2Ò6çf2ævWD&÷VæF–æt6Æ–VçE&V7B‚“°¢&WGW&â²ƒ¢WfVçBæ6Æ–VçE‚Ò&÷VæG2æÆVgBÂ“¢WfVçBæ6Æ–VçE’Ò&÷VæG2çF÷Ó°¢Ð ¢gVæ7F–öâf—6„Eö–çB‡ö–çB’°¢6öç7Bv÷&ÆE‚Òö–çBç‚²6ÖW&çƒ°¢6öç7Bv÷&ÆE’Òö–çBç’²6ÖW&ç“°¢&WGW&â²ââæf—6…Òç&WfW'6R‚’æf–æB‚†—FVÒ’Óâ°¢6öç7B7FFRÒ7FFW2ævWB†—FVÒæ–B“°¢&WGW&â7FFRbbÖF‚æ‡—÷B‡7FFRç‚Òv÷&ÆE‚Â7FFRç’Òv÷&ÆE’’Âs¢—FVÒç6—¦S°¢Ò’ÇÂçVÆÃ°¢Ð ¢gVæ7F–öâ†æFÆUö–çFW$F÷vâ†WfVçB’°¢–b†WfVçBæ'WGFöâÓÒÇÂvW7GW&R’&WGW&ã°¢6öç7Bö–çBÒ67&VVåö–çB†WfVçB“°¢6öç7B†—BÒf—6„Eö–çB‡ö–çB“°¢vW7GW&RÒ°¢f—6„–C¢†—Còæ–BÇÂçVÆÂÀ¢Æ7EF–ÖS¢FFRææ÷r‚’À¢Æ7Eƒ¢ö–çBç‚À¢Æ7E“¢ö–çBç’À¢Ö÷fVC¢fÇ6RÀ¢ö–çFW$–C¢WfVçBçö–çFW$–BÀ¢7F'Eƒ¢ö–çBç‚À¢7F'E“¢ö–çBç’À¢G—S¢†—Bò&f—6‚"¢&6ÖW&"À¢Ó°¢–b††—B’°¢6öç7B7FFRÒ7FFW2ævWB††—Bæ–B“°¢7FFRæG&töfg6WE‚Ò7FFRç‚Ò‡ö–çBç‚²6ÖW&ç‚“°¢7FFRæG&töfg6WE’Ò7FFRç’Ò‡ö–çBç’²6ÖW&ç’“°¢7FFRæG&vv–ærÒG'VS°¢7FFRç&VÆV6UF–ÖW"Ò°¢7FFRçg‚Ò°¢7FFRçg’Ò°¢ÒVÇ6R°¢6ÖW&çg‚Ò°¢6ÖW&çg’Ò°¢Ð¢6çf2ç6WEö–çFW$6GW&R†WfVçBçö–çFW$–B“°¢–çFW&7F–öåF&vWBæfö7W2‡²&WfVçE67&öÆÃ¢G'VRÒ“°¢WfVçBç&WfVçDFVfVÇB‚“°¢Ð ¢gVæ7F–öâ†æFÆUö–çFW$Ö÷fR†WfVçB’°¢–b‚vW7GW&RÇÂvW7GW&Rçö–çFW$–BÓÒWfVçBçö–çFW$–B’&WGW&ã°¢6öç7Bö–çBÒ67&VVåö–çB†WfVçB“°¢–b‚vW7GW&RæÖ÷fVBbbÖF‚æ‡—÷B‡ö–çBç‚ÒvW7GW&Rç7F'E‚Âö–çBç’ÒvW7GW&Rç7F'E’’ãÒE$uõD…$U4„ôÄB’°¢vW7GW&RæÖ÷fVBÒG'VS°¢†÷7BæFF6WBæ–çFW&7F–öâÒvW7GW&RçG—RÓÓÒ&f—6‚"ò&G&vv–ærÖf—6‚"¢'ææ–ær#°¢Ð¢6öç7Bæ÷rÒFFRææ÷r‚“°¢6öç7BGBÒÖF‚æÖ‚ƒbÂæ÷rÒvW7GW&RæÆ7EF–ÖR’ò°¢6öç7BG‚Òö–çBç‚ÒvW7GW&RæÆ7Eƒ°¢6öç7BG’Òö–çBç’ÒvW7GW&RæÆ7E“°¢–b†vW7GW&RæÖ÷fVB’°¢–b†vW7GW&RçG—RÓÓÒ&6ÖW&"’°¢6ÖW&ç‚ÓÒGƒ°¢6ÖW&ç’ÓÒG“°¢6ÖW&çg‚Ò6Æ×‚ÖG‚òGBÂÓ“Â““°¢6ÖW&çg’Ò6Æ×‚ÖG’òGBÂÓ“Â““°¢ÒVÇ6R°¢6öç7B7FFRÒ7FFW2ævWB†vW7GW&Ræf—6„–B“°¢–b‡7FFR’°¢7FFRç‚Ò6Æ×‡ö–çBç‚²6ÖW&ç‚²7FFRæG&töfg6WE‚Â#‚ÂÖWG&–72çv–GF‚Ò#‚“°¢7FFRç’Ò6Æ×‡ö–çBç’²6ÖW&ç’²7FFRæG&töfg6WE’Â#‚ÂÖWG&–72æ†V–v‡BÒ#‚“°¢7FFRçg‚Ò6Æ×†G‚òGBÂÓsƒÂsƒ“°¢7FFRçg’Ò6Æ×†G’òGBÂÓsƒÂsƒ“°¢–b„ÖF‚æ'2‡7FFRçg‚’â"’7FFRçf—7VÄF—&V7F–öâÒ7FFRçg‚ÂòÓ¢°¢Ð¢Ð¢Ð¢vW7GW&RæÆ7E‚Òö–çBçƒ°¢vW7GW&RæÆ7E’Òö–çBç“°¢vW7GW&RæÆ7EF–ÖRÒæ÷s°¢WfVçBç&WfVçDFVfVÇB‚“°¢Ð ¢gVæ7F–öâf–æ—6„vW7GW&R†WfVçBÂ6æ6VÆÆVBÒfÇ6R’°¢–b‚vW7GW&RÇÂvW7GW&Rçö–çFW$–BÓÒWfVçBçö–çFW$–B’&WGW&ã°¢6öç7Bf–æ—6†VBÒvW7GW&S°¢†÷7BæFF6WBæÆ7DvW7GW&RÒf–æ—6†VBçG—S°¢†÷7BæFF6WBæÆ7DvW7GW&TÖ÷fVBÒ7G&–ær†f–æ—6†VBæÖ÷fVBbb6æ6VÆÆVB“°¢–b†f–æ—6†VBçG—RÓÓÒ&f—6‚"’†÷7BæFF6WBæÆ7DG&vvVDf—6‚Òf–æ—6†VBæf—6„–C°¢–b†f–æ—6†VBçG—RÓÓÒ&f—6‚"’°¢6öç7B7FFRÒ7FFW2ævWB†f–æ—6†VBæf—6„–B“°¢–b‡7FFR’°¢7FFRæG&vv–ærÒfÇ6S°¢7FFRç&VÆV6UF–ÖW"Òf–æ—6†VBæÖ÷fVBbb&VGV6VDÖ÷F–öâòã’¢°¢7FFRçG&öÅ’Ò6Æ×‡7FFRç’ÂÖWG&–72æ†V–v‡B¢ãBÂÖWG&–72æ†V–v‡B¢ãƒ"“°¢Ð¢–b‚f–æ—6†VBæÖ÷fVBbb6æ6VÆÆVB’öå6VÆV7B†f–æ—6†VBæf—6„–B“°¢ÒVÇ6R–b‡&VGV6VDÖ÷F–öâ’°¢6ÖW&çg‚Ò°¢6ÖW&çg’Ò°¢Ð¢vW7GW&RÒçVÆÃ°¢FVÆWFR†÷7BæFF6WBæ–çFW&7F–öã°¢–b†6çf2æ†5ö–çFW$6GW&R†WfVçBçö–çFW$–B’’6çf2ç&VÆV6Uö–çFW$6GW&R†WfVçBçö–çFW$–B“°¢WfVçBç&WfVçDFVfVÇB‚“°¢Ð ¢gVæ7F–öâ†æFÆUö–çFW$6æ6VÂ†WfVçB’°¢f–æ—6„vW7GW&R†WfVçBÂG'VR“°¢Ð ¢gVæ7F–öâä'’†G‚ÂG’’°¢6ÖW&ç‚Ò6Æ×†6ÖW&ç‚²G‚ÂÂÖF‚æÖ‚†ÖWG&–72çv–GF‚Òv–GF‚Â’“°¢6ÖW&ç’Ò6Æ×†6ÖW&ç’²G’ÂÂÖF‚æÖ‚†ÖWG&–72æ†V–v‡BÒ†V–v‡BÂ’“°¢6ÖW&çg‚Ò°¢6ÖW&çg’Ò°¢Ð ¢gVæ7F–öâ†æFÆT¶W”F÷vâ†WfVçB’°¢6öç7BÖ÷VçBÒWfVçBç6†–gD¶W’òc¢cC°¢6öç7BÖ÷fW2Ò²'&÷tF÷vã¢³ÂÖ÷VçEÒÂ'&÷tÆVgC¢²ÖÖ÷VçBÂÒÂ'&÷u&–v‡C¢¶Ö÷VçBÂÒÂ'&÷uW¢³ÂÖÖ÷VçEÒÓ°¢–b‚Ö÷fW5¶WfVçBæ¶W•Ò’&WGW&ã°¢ä'’‚ââæÖ÷fW5¶WfVçBæ¶W•Ò“°¢WfVçBç&WfVçDFVfVÇB‚“°¢Ð ¢gVæ7F–öâ6WDf—6‚†æW‡Df—6‚ÂæW‡E6VÆV7FVD–B’°¢f—6‚Ò'&’æ—4'&’†æW‡Df—6‚’òæW‡Df—6‚ç6Æ–6RƒÂ"’¢µÓ°¢6VÆV7FVD–BÒæW‡E6VÆV7FVD–BÇÂçVÆÃ°¢7–æ57FFW2‚“°¢Ð ¢gVæ7F–öâfö7W4f—6‚†–B’°¢6VÆV7FVD–BÒ–BÇÂçVÆÃ°¢6öç7B7FFRÒ7FFW2ævWB‡6VÆV7FVD–B“°¢–b‚7FFR’&WGW&ã°¢6öç7Bö'6W'fF–öå’Ò†V–v‡B¢†—4Öö&–ÆUf–Ww÷'B‚’òã3B¢ãS"“°¢6ÖW&ç‚Ò6Æ×‡7FFRç‚Òv–GF‚¢ãSbÂÂÖF‚æÖ‚†ÖWG&–72çv–GF‚Òv–GF‚Â’“°¢6ÖW&ç’Ò6Æ×‡7FFRç’Òö'6W'fF–öå’ÂÂÖF‚æÖ‚†ÖWG&–72æ†V–v‡BÒ†V–v‡BÂ’“°¢–b†—4Öö&–ÆUf–Ww÷'B‚’’°¢7FFRç’Ò6Æ×†6ÖW&ç’²ö'6W'fF–öå’Â#‚ÂÖWG&–72æ†V–v‡BÒ#‚“°¢7FFRçG&öÅ’Ò7FFRç“°¢Ð¢6ÖW&çg‚Ò°¢6ÖW&çg’Ò°¢Ð ¢gVæ7F–öâFW7G&÷’‚’°¢–b†FW7G&÷–VB’&WGW&ã°¢FW7G&÷–VBÒG'VS°¢vÆö&Äö&¦V7Bæ6æ6VÄæ–ÖF–öäg&ÖR†g&ÖT–B“°¢vÆö&Äö&¦V7Bç&VÖ÷fTWfVçDÆ—7FVæW"‚'&W6—¦R"Â&W6—¦R“°¢6çf2ç&VÖ÷fTWfVçDÆ—7FVæW"‚'ö–çFW&F÷vâ"Â†æFÆUö–çFW$F÷vâ“°¢6çf2ç&VÖ÷fTWfVçDÆ—7FVæW"‚'ö–çFW&Ö÷fR"Â†æFÆUö–çFW$Ö÷fR“°¢6çf2ç&VÖ÷fTWfVçDÆ—7FVæW"‚'ö–çFW'W"Âf–æ—6„vW7GW&R“°¢6çf2ç&VÖ÷fTWfVçDÆ—7FVæW"‚'ö–çFW&6æ6VÂ"Â†æFÆUö–çFW$6æ6VÂ“°¢–çFW&7F–öåF&vWBç&VÖ÷fTWfVçDÆ—7FVæW"‚&¶W–F÷vâ"Â†æFÆT¶W”F÷vâ“°¢6çf2ç&VÖ÷fR‚“°¢Ð ¢&W6—¦R‚“°¢6ÖW&ç‚Ò†ÖWG&–72çv–GF‚Òv–GF‚’¢ãS°¢6ÖW&ç’Ò†ÖWG&–72æ†V–v‡BÒ†V–v‡B’¢ãS°¢7–æ57FFW2‚“°¢vÆö&Äö&¦V7BæFDWfVçDÆ—7FVæW"‚'&W6—¦R"Â&W6—¦RÂ²76—fS¢G'VRÒ“°¢6çf2æFDWfVçDÆ—7FVæW"‚'ö–çFW&F÷vâ"Â†æFÆUö–çFW$F÷vâ“°¢6çf2æFDWfVçDÆ—7FVæW"‚'ö–çFW&Ö÷fR"Â†æFÆUö–çFW$Ö÷fR“°¢6çf2æFDWfVçDÆ—7FVæW"‚'ö–çFW'W"Âf–æ—6„vW7GW&R“°¢6çf2æFDWfVçDÆ—7FVæW"‚'ö–çFW&6æ6VÂ"Â†æFÆUö–çFW$6æ6VÂ“°¢–çFW&7F–öåF&vWBæFDWfVçDÆ—7FVæW"‚&¶W–F÷vâ"Â†æFÆT¶W”F÷vâ“°¢g&ÖT–BÒvÆö&Äö&¦V7Bç&WVW7Dæ–ÖF–öäg&ÖR‡&VæFW"“°¢&WGW&â²FW7G&÷’Âfö7W4f—6‚ÂÖöFS¢&6çf2"Âä'’Â&W6—¦RÂ6WDf—6‚Ó°¢Ð ¢7–æ2gVæ7F–öâÖ÷VçB†÷F–öç2’°¢–b‚÷F–öç2ÇÂ÷F–öç2æ†÷7B’F‡&÷ræWrG—TW'&÷"‚$V&—VÕ66VæRæÖ÷VçB™ÈŠh†÷7BXX>{J"“°¢6öç7Bæ÷&ÖÆ—¦VBÒ°¢f—6ƒ¢'&’æ—4'&’†÷F–öç2æf—6‚’ò÷F–öç2æf—6‚ç6Æ–6RƒÂ"’¢µÒÀ¢f÷&6T6çf3¢&ööÆVâ†÷F–öç2æf÷&6T6çf2’À¢†÷7C¢÷F–öç2æ†÷7BÀ¢öå6VÆV7C¢G—Vöb÷F–öç2æöå6VÆV7BÓÓÒ&gVæ7F–öâ"ò÷F–öç2æöå6VÆV7B¢‚’Óâ·ÒÀ¢&VGV6VDÖ÷F–öã¢&ööÆVâ†÷F–öç2ç&VGV6VDÖ÷F–öâ’À¢6VÆV7FVD–C¢÷F–öç2ç6VÆV7FVD–BÇÂçVÆÂÀ¢Ó° ¢ÆWB7F—fRÒçVÆÃ°¢ÆWBFW7G&÷–VBÒfÇ6S°¢ÆWBfÆÆ&6µ&V6öâÒ"#° ¢gVæ7F–öâææ÷Væ6TÖöFR‚’°¢æ÷&ÖÆ—¦VBæ†÷7BæF—7F6„WfVçB†æWr7W7FöÔWfVçB‚&V&—VÖÖöFV6†ævR"Â°¢FWF–Ã¢²ÖöFS¢7F—fRæÖöFRÂ&V6öã¢fÆÆ&6µ&V6öâÒÀ¢Ò’“°¢Ð ¢gVæ7F–öâ7v—F6…FôfÆÆ&6²‡&V6öâ’°¢–b†FW7G&÷–VBÇÂ†7F—fRbb7F—fRæÖöFRÓÓÒ&6çf2"’’&WGW&ã°¢fÆÆ&6µ&V6öâÒ&V6öâÇÂ&fÆÆ&6²#°¢–b†7F—fR’7F—fRæFW7G&÷’‚“°¢7F—fRÒ7&VFT6çf5&VæFW&W"†æ÷&ÖÆ—¦VB“°¢ææ÷Væ6TÖöFR‚“°¢Ð ¢–b†æ÷&ÖÆ—¦VBæf÷&6T6çf2’°¢fÆÆ&6µ&V6öâÒ&f÷&6VBÖ6çf2#°¢7F—fRÒ7&VFT6çf5&VæFW&W"†æ÷&ÖÆ—¦VB“°¢ææ÷Væ6TÖöFR‚“°¢ÒVÇ6RG'’°¢6öç7B—†•&öÖ—6RÒ7&VFU—†•&VæFW&W"†æ÷&ÖÆ—¦VBÂ‚’Óâ7v—F6…FôfÆÆ&6²‚&6öçFW‡BÖÆ÷7B"’“°¢ÆWBF–ÖV÷WD–BÒ°¢6öç7Bv–ææW"Òv—B&öÖ—6Rç&6R…°¢—†•&öÖ—6RçF†Vâ‚‡&VæFW&W"’Óâ‡²&VæFW&W"ÂF–ÖVD÷WC¢fÇ6RÒ’’À¢æWr&öÖ—6R‚‡&W6öÇfR’Óâ°¢F–ÖV÷WD–BÒvÆö&Äö&¦V7Bç6WEF–ÖV÷WB‚‚’Óâ&W6öÇfR‡²&VæFW&W#¢çVÆÂÂF–ÖVD÷WC¢G'VRÒ’ÂC“°¢Ò’À¢Ò“°¢vÆö&Äö&¦V7Bæ6ÆV%F–ÖV÷WB‡F–ÖV÷WD–B“°¢–b‡v–ææW"çF–ÖVD÷WB’°¢fÆÆ&6µ&V6öâÒ%vV$tÂX‰ÞZx¾XÉn‹h^i{b#°¢7F—fRÒ7&VFT6çf5&VæFW&W"†æ÷&ÖÆ—¦VB“°¢ææ÷Væ6TÖöFR‚“°¢—†•&öÖ—6RçF†Vâ‚†ÆFU&VæFW&W"’Óâ°¢ÆFU&VæFW&W"æFW7G&÷’‚“°¢–b†FW7G&÷–VBÇÂ7F—fRÇÂ7F—fRæÖöFRÓÒ&6çf2"’&WGW&ã°¢7F—fRæFW7G&÷’‚“°¢7F—fRÒ7&VFT6çf5&VæFW&W"†æ÷&ÖÆ—¦VB“°¢ææ÷Væ6TÖöFR‚“°¢Ò’æ6F6‚‚‚’Óâ·Ò“°¢ÒVÇ6R°¢7F—fRÒv–ææW"ç&VæFW&W#°¢ææ÷Væ6TÖöFR‚“°¢Ð¢Ò6F6‚†W'&÷"’°¢fÆÆ&6µ&V6öâÒW'&÷"–ç7Fæ6VöbW'&÷"òW'&÷"æÖW76vR¢%vV$tÂX‰ÞZx¾XÉnZK‹JR#°¢7F—fRÒ7&VFT6çf5&VæFW&W"†æ÷&ÖÆ—¦VB“°¢ææ÷Væ6TÖöFR‚“°¢Ð ¢&WGW&â°¢FW7G&÷’‚’°¢FW7G&÷–VBÒG'VS°¢–b†7F—fR’7F—fRæFW7G&÷’‚“°¢ÒÀ¢fö7W4f—6‚†–B’°¢æ÷&ÖÆ—¦VBç6VÆV7FVD–BÒ–BÇÂçVÆÃ°¢–b†7F—fR’7F—fRæfö7W4f—6‚†æ÷&ÖÆ—¦VBç6VÆV7FVD–B“°¢ÒÀ¢vWBÖöFR‚’°¢&WGW&â7F—fRò7F—fRæÖöFR¢'VæF–ær#°¢ÒÀ¢ä'’†G‚ÂG’’°¢–b†7F—fR’7F—fRçä'’†G‚ÂG’“°¢ÒÀ¢&W6—¦R‚’°¢–b†7F—fR’7F—fRç&W6—¦R‚“°¢ÒÀ¢6WDf—6‚†æW‡Df—6‚Â6VÆV7FVD–B’°¢æ÷&ÖÆ—¦VBæf—6‚Ò'&’æ—4'&’†æW‡Df—6‚’òæW‡Df—6‚ç6Æ–6RƒÂ"’¢µÓ°¢æ÷&ÖÆ—¦VBç6VÆV7FVD–BÒ6VÆV7FVD–BÇÂçVÆÃ°¢–b†7F—fR’7F—fRç6WDf—6‚†æ÷&ÖÆ—¦VBæf—6‚Âæ÷&ÖÆ—¦VBç6VÆV7FVD–B“°¢ÒÀ¢Ó°¢Ð ¢vÆö&Äö&¦V7BäV&—VÕ66VæRÒ²FW&—fTÖ&–VçEv–ÆFÆ–fS¢'V–ÆEv–ÆFÆ–fTFFÂÖ÷VçBÓ°§Ò’†vÆö&ÅF†—2“°