(function initializeAquariumEcosystem(globalObject) {
  "use strict";

  const core = globalObject.AquariumCore;
  const TAU = Math.PI * 2;
  const DEFAULT_SEED = "404-aquarium-ecosystem-v1";

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function lerp(from, to, amount) {
    return from + (to - from) * amount;
  }

  function seededUnit(label) {
    return core.hashString(label) / 4294967295;
  }

  function deriveConfig(width, height, mobile = false, reducedMotion = false) {
    return {
      columns: mobile ? 20 : 32,
      rows: mobile ? 12 : 18,
      maxFood: mobile ? 10 : 18,
      maxRipples: mobile ? 2 : 4,
      width: Math.max(1, Number(width) || 1),
      height: Math.max(1, Number(height) || 1),
      reducedMotion: Boolean(reducedMotion),
    };
  }

  function create(options = {}) {
    let config = deriveConfig(options.width, options.height, options.mobile, options.reducedMotion);
    const seed = String(options.seed || DEFAULT_SEED);
    const onEvent = typeof options.onEvent === "function" ? options.onEvent : () => {};
    let time = 0;
    let foodSerial = 0;
    let rippleSerial = 0;
    let flowX = new Float32Array(config.columns * config.rows);
    let flowY = new Float32Array(config.columns * config.rows);
    let nextX = new Float32Array(config.columns * config.rows);
    let nextY = new Float32Array(config.columns * config.rows);
    const food = [];
    const ripples = [];
    const plants = new Map();
    const reactions = new Map();

    function index(column, row) {
      return row * config.columns + column;
    }

    function emit(type, label, detail = {}) {
      onEvent({ type, label, detail, time });
    }

    function cellCenter(column, row) {
      return {
        x: (column + 0.5) / config.columns * config.width,
        y: (row + 0.5) / config.rows * config.height,
      };
    }

    function sampleFlow(x, y) {
      const gx = clamp(x / config.width * (config.columns - 1), 0, config.columns - 1);
      const gy = clamp(y / config.height * (config.rows - 1), 0, config.rows - 1);
      const x0 = Math.floor(gx);
      const y0 = Math.floor(gy);
      const x1 = Math.min(config.columns - 1, x0 + 1);
      const y1 = Math.min(config.rows - 1, y0 + 1);
      const tx = gx - x0;
      const ty = gy - y0;
      const topX = lerp(flowX[index(x0, y0)], flowX[index(x1, y0)], tx);
      const bottomX = lerp(flowX[index(x0, y1)], flowX[index(x1, y1)], tx);
      const topY = lerp(flowY[index(x0, y0)], flowY[index(x1, y0)], tx);
      const bottomY = lerp(flowY[index(x0, y1)], flowY[index(x1, y1)], tx);
      return { x: lerp(topX, bottomX, ty), y: lerp(topY, bottomY, ty) };
    }

    function inject(x, y, forceX, forceY, radius = 150) {
      const safeRadius = Math.max(24, radius);
      for (let row = 0; row < config.rows; row += 1) {
        for (let column = 0; column < config.columns; column += 1) {
          const point = cellCenter(column, row);
          const distance = Math.hypot(point.x - x, point.y - y);
          if (distance >= safeRadius) continue;
          const weight = Math.pow(1 - distance / safeRadius, 2);
          const cell = index(column, row);
          flowX[cell] = clamp(flowX[cell] + forceX * weight, -260, 260);
          flowY[cell] = clamp(flowY[cell] + forceY * weight, -260, 260);
        }
      }
    }

    function injectWake(x, y, velocityX, velocityY, radius = 150) {
      const strength = config.reducedMotion ? 0.08 : 0.22;
      inject(x, y, clamp(velocityX, -900, 900) * strength, clamp(velocityY, -900, 900) * strength, radius);
    }

    function pulseAt(x, y, strength = 1) {
      const normalizedStrength = config.reducedMotion ? Math.min(strength, 0.34) : clamp(strength, 0.2, 1.4);
      const ripple = {
        age: 0,
        id: `ripple-${rippleSerial += 1}`,
        maxAge: config.reducedMotion ? 0.72 : 1.85,
        maxRadius: Math.min(config.width, config.height) * 0.46,
        strength: normalizedStrength,
        x: clamp(x, 0, config.width),
        y: clamp(y, 0, config.height),
      };
      ripples.push(ripple);
      if (ripples.length > config.maxRipples) ripples.splice(0, ripples.length - config.maxRipples);

      const rings = 12;
      for (let stepIndex = 0; stepIndex < rings; stepIndex += 1) {
        const angle = stepIndex / rings * TAU;
        const px = ripple.x + Math.cos(angle) * 42;
        const py = ripple.y + Math.sin(angle) * 42;
        inject(px, py, Math.cos(angle) * 72 * normalizedStrength, Math.sin(angle) * 72 * normalizedStrength, 96);
      }
      emit("pulse", "水体脉冲向四周扩散。", { x: ripple.x, y: ripple.y });
      return ripple;
    }

    function feedAt(x, y, count = 6) {
      const available = Math.max(0, config.maxFood - food.length);
      const amount = Math.min(available, clamp(Math.round(count), 1, 7));
      for (let foodIndex = 0; foodIndex < amount; foodIndex += 1) {
        const id = `food-${foodSerial += 1}`;
        const angle = seededUnit(`${seed}-${id}-angle`) * TAU;
        const spread = 10 + seededUnit(`${seed}-${id}-spread`) * 42;
        food.push({
          age: 0,
          id,
          maxAge: 8 + seededUnit(`${seed}-${id}-life`) * 3,
          radius: 2.2 + seededUnit(`${seed}-${id}-radius`) * 2.4,
          vx: Math.cos(angle) * spread * 0.18,
          vy: 5 + seededUnit(`${seed}-${id}-fall`) * 8,
          x: clamp(x + Math.cos(angle) * spread, 8, config.width - 8),
          y: clamp(y + Math.sin(angle) * spread * 0.36, 8, config.height - 8),
        });
      }
      if (amount) emit("feed", "食物正在随水流下沉。", { count: amount, x, y });
      return amount;
    }

    function nearestFood(x, y, maxDistance = 420) {
      let nearest = null;
      let nearestDistance = maxDistance;
      food.forEach((item) => {
        const distance = Math.hypot(item.x - x, item.y - y);
        if (distance >= nearestDistance) return;
        nearest = item;
        nearestDistance = distance;
      });
      return nearest ? { ...nearest, distance: nearestDistance } : null;
    }

    function consumeFood(id, fishId = "") {
      const foodIndex = food.findIndex((item) => item.id === id);
      if (foodIndex < 0) return false;
      const [eaten] = food.splice(foodIndex, 1);
      emit("food-eaten", "一位居民接住了漂流的食物。", { fishId, foodId: eaten.id });
      return true;
    }

    function setPlants(items = []) {
      const nextIds = new Set();
      items.forEach((item) => {
        if (!item || !item.id || item.kind !== "kelp") return;
        nextIds.add(item.id);
        const current = plants.get(item.id);
        if (current) {
          current.height = item.height;
          current.rootX = item.x;
          current.rootY = item.y;
          return;
        }
        plants.set(item.id, {
          bendX: 0,
          bendY: 0,
          dragX: 0,
          dragY: 0,
          dragging: false,
          height: item.height,
          id: item.id,
          phase: seededUnit(`${seed}-${item.id}-plant`) * TAU,
          rootX: item.x,
          rootY: item.y,
          vx: 0,
          vy: 0,
        });
      });
      plants.forEach((_, id) => {
        if (!nextIds.has(id)) plants.delete(id);
      });
    }

    function dragPlant(id, bendX, bendY) {
      const plant = plants.get(id);
      if (!plant) return false;
      plant.dragging = true;
      const maxBend = plant.height * 0.72;
      plant.dragX = clamp(bendX, -maxBend, maxBend);
      plant.dragY = clamp(bendY, -plant.height * 0.28, plant.height * 0.48);
      return true;
    }

    function releasePlant(id) {
      const plant = plants.get(id);
      if (!plant) return false;
      plant.dragging = false;
      injectWake(plant.rootX + plant.bendX, plant.rootY - plant.height + plant.bendY, plant.vx * 18, plant.vy * 18, plant.height * 0.65);
      emit("plant-release", "水草弹回水流，惊起一簇浮游微光。", { plantId: id });
      return true;
    }

    function getPlantPose(id) {
      const plant = plants.get(id);
      if (!plant) return { bendX: 0, bendY: 0, dragging: false };
      return { bendX: plant.bendX, bendY: plant.bendY, dragging: plant.dragging };
    }

    function nearestPlant(x, y, maxDistance = 520) {
      let nearest = null;
      let distanceLimit = maxDistance;
      plants.forEach((plant) => {
        const tipX = plant.rootX + plant.bendX;
        const tipY = plant.rootY - plant.height + plant.bendY;
        const distance = Math.hypot(tipX - x, tipY - y);
        if (distance >= distanceLimit) return;
        distanceLimit = distance;
        nearest = { id: plant.id, x: tipX, y: tipY, distance };
      });
      return nearest;
    }

    function interactWildlife(id, kind = "wildlife") {
      reactions.set(id, { age: 0, kind, maxAge: config.reducedMotion ? 0.55 : 2.2, strength: config.reducedMotion ? 0.32 : 1 });
      const labels = {
        crab: "深海蟹缩回岩影，又谨慎地探出触角。",
        jelly: "水母收拢伞盖，亮起一圈冷光。",
        plankton: "浮游生物被扰动成一片微光星云。",
        ray: "鳐鱼侧身切开水流。",
        school: "小鱼群瞬间散开，又重新聚拢。",
        seahorse: "海马卷紧尾巴，贴向最近的水草。",
        shrimp: "清洁虾闪身躲进珊瑚缝隙。",
      };
      emit("wildlife", labels[kind] || "一阵微小的生态反应掠过水域。", { id, kind });
    }

    function getWildlifeReaction(id) {
      const reaction = reactions.get(id);
      if (!reaction) return 0;
      return reaction.strength * Math.max(0, 1 - reaction.age / reaction.maxAge);
    }

    function rippleForce(x, y) {
      let forceX = 0;
      let forceY = 0;
      let strength = 0;
      ripples.forEach((ripple) => {
        const progress = clamp(ripple.age / ripple.maxAge, 0, 1);
        const radius = ripple.maxRadius * progress;
        const dx = x - ripple.x;
        const dy = y - ripple.y;
        const distance = Math.hypot(dx, dy);
        const band = 86 + radius * 0.12;
        const proximity = Math.max(0, 1 - Math.abs(distance - radius) / band);
        if (!proximity || distance < 0.1) return;
        const impulse = proximity * ripple.strength * (1 - progress);
        forceX += dx / distance * impulse;
        forceY += dy / distance * impulse;
        strength += impulse;
      });
      return { x: forceX, y: forceY, strength };
    }

    function stepFlow(dt) {
      const damping = Math.pow(config.reducedMotion ? 0.78 : 0.965, dt * 60);
      for (let row = 0; row < config.rows; row += 1) {
        for (let column = 0; column < config.columns; column += 1) {
          const cell = index(column, row);
          let sumX = flowX[cell];
          let sumY = flowY[cell];
          let neighbors = 1;
          if (column > 0) { sumX += flowX[cell - 1]; sumY += flowY[cell - 1]; neighbors += 1; }
          if (column < config.columns - 1) { sumX += flowX[cell + 1]; sumY += flowY[cell + 1]; neighbors += 1; }
          if (row > 0) { sumX += flowX[cell - config.columns]; sumY += flowY[cell - config.columns]; neighbors += 1; }
          if (row < config.rows - 1) { sumX += flowX[cell + config.columns]; sumY += flowY[cell + config.columns]; neighbors += 1; }
          const phase = seededUnit(`${seed}-flow-${column}-${row}`) * TAU;
          const baseX = Math.sin(time * 0.11 + phase + row * 0.18) * 5.2 + 4.5;
          const baseY = Math.cos(time * 0.08 + phase + column * 0.13) * 2.8;
          const averageX = sumX / neighbors;
          const averageY = sumY / neighbors;
          nextX[cell] = ((flowX[cell] + (averageX - flowX[cell]) * 0.11) * damping) + baseX * dt;
          nextY[cell] = ((flowY[cell] + (averageY - flowY[cell]) * 0.11) * damping) + baseY * dt;
        }
      }
      [flowX, nextX] = [nextX, flowX];
      [flowY, nextY] = [nextY, flowY];
    }

    function stepFood(dt) {
      for (let foodIndex = food.length - 1; foodIndex >= 0; foodIndex -= 1) {
        const item = food[foodIndex];
        item.age += dt;
        if (item.age >= item.maxAge) {
          food.splice(foodIndex, 1);
          continue;
        }
        const flow = sampleFlow(item.x, item.y);
        item.vx = item.vx * Math.pow(0.985, dt * 60) + flow.x * dt * 0.62;
        item.vy = item.vy * Math.pow(0.987, dt * 60) + (10 + flow.y * 0.32) * dt;
        item.x = clamp(item.x + item.vx * dt, 6, config.width - 6);
        item.y = clamp(item.y + item.vy * dt, 6, config.height - 14);
        if (item.y >= config.height - 16) {
          item.vx *= 0.72;
          item.vy = 0;
        }
      }
    }

    function stepPlants(dt) {
      plants.forEach((plant) => {
        const flow = sampleFlow(plant.rootX + plant.bendX, plant.rootY - plant.height * 0.72 + plant.bendY);
        const idle = Math.sin(time * 0.42 + plant.phase) * plant.height * 0.035;
        const targetX = plant.dragging ? plant.dragX : idle + flow.x * plant.height * 0.0065;
        const targetY = plant.dragging ? plant.dragY : flow.y * plant.height * 0.002;
        const spring = plant.dragging ? 32 : 8.5;
        const damping = Math.pow(plant.dragging ? 0.72 : 0.86, dt * 60);
        plant.vx = (plant.vx + (targetX - plant.bendX) * spring * dt) * damping;
        plant.vy = (plant.vy + (targetY - plant.bendY) * spring * dt) * damping;
        plant.bendX += plant.vx * dt * 60;
        plant.bendY += plant.vy * dt * 60;
        const maxBend = plant.height * 0.72;
        plant.bendX = clamp(plant.bendX, -maxBend, maxBend);
        plant.bendY = clamp(plant.bendY, -plant.height * 0.3, plant.height * 0.5);
      });
    }

    function stepReactions(dt) {
      reactions.forEach((reaction, id) => {
        reaction.age += dt;
        if (reaction.age >= reaction.maxAge) reactions.delete(id);
      });
    }

    function step(dt) {
      const safeDt = clamp(Number(dt) || 0, 0, 0.05);
      time += safeDt;
      stepFlow(safeDt);
      stepFood(safeDt);
      stepPlants(safeDt);
      stepReactions(safeDt);
      for (let rippleIndex = ripples.length - 1; rippleIndex >= 0; rippleIndex -= 1) {
        ripples[rippleIndex].age += safeDt;
        if (ripples[rippleIndex].age >= ripples[rippleIndex].maxAge) ripples.splice(rippleIndex, 1);
      }
    }

    function resize(width, height, mobile = options.mobile) {
      const previousWidth = config.width;
      const previousHeight = config.height;
      config = deriveConfig(width, height, mobile, config.reducedMotion);
      flowX = new Float32Array(config.columns * config.rows);
      flowY = new Float32Array(config.columns * config.rows);
      nextX = new Float32Array(config.columns * config.rows);
      nextY = new Float32Array(config.columns * config.rows);
      const scaleX = config.width / Math.max(previousWidth, 1);
      const scaleY = config.height / Math.max(previousHeight, 1);
      food.forEach((item) => { item.x *= scaleX; item.y *= scaleY; });
      ripples.forEach((ripple) => { ripple.x *= scaleX; ripple.y *= scaleY; ripple.maxRadius *= Math.min(scaleX, scaleY); });
    }

    function getTwilight() {
      if (config.reducedMotion) return 0.46;
      return 0.5 + Math.sin(time / 120 * TAU - Math.PI * 0.5) * 0.5;
    }

    function snapshot() {
      return {
        config: { ...config },
        food: food.map((item) => ({ ...item })),
        ripples: ripples.map((item) => ({ ...item })),
        time,
        twilight: getTwilight(),
      };
    }

    return {
      consumeFood,
      dragPlant,
      feedAt,
      getFood: () => food,
      getPlantPose,
      getRipples: () => ripples,
      getTwilight,
      getWildlifeReaction,
      injectWake,
      interactWildlife,
      nearestFood,
      nearestPlant,
      pulseAt,
      releasePlant,
      resize,
      rippleForce,
      sampleFlow,
      setPlants,
      snapshot,
      step,
    };
  }

  globalObject.AquariumEcosystem = { create, deriveConfig };
})(globalThis);
