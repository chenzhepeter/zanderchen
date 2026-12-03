(() => {
  const specs = {
    aim: { priority: 0, lifetime: .54, text: '敌人瞄准' },
    shot: { priority: 1, lifetime: .78, text: '来弹' },
    hit: { priority: 2, lifetime: 1.28, text: '受击' },
  };
  const directions = ['正前方', '右前方', '右侧', '右后方', '正后方', '左后方', '左侧', '左前方'];
  const bearingArrows = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];

  function relativeBearing(player, source) {
    const rad = Math.atan2(source.x - player.x, source.s - player.s) + player.yaw;
    return Math.atan2(Math.sin(rad), Math.cos(rad));
  }

  function bearingCue(player, source) {
    const angle = relativeBearing(player, source);
    const sector = (Math.round(angle / (Math.PI / 4)) + 8) % 8;
    return {angle, direction:directions[sector], arrow:bearingArrows[sector]};
  }

  function createThreats() {
    const records = new Map();

    function report(id, kind, x, s, time) {
      const current = records.get(id);
      const spec = specs[kind];
      if (current && current.until > time && current.priority > spec.priority) return;
      records.set(id, { x, s, kind, priority: spec.priority, time, until: time + spec.lifetime });
    }

    function stopAim(id, time) {
      const record = records.get(id);
      if (record?.kind === 'aim') record.until = Math.min(record.until, time + .14);
    }

    function visible(player, time) {
      const bestBySector = new Map();
      for (const [id, entry] of records) {
        if (entry.until <= time) {
          records.delete(id);
          continue;
        }
        const {angle, direction} = bearingCue(player, entry);
        const best = bestBySector.get(direction);
        if (best && (best.priority > entry.priority || best.priority === entry.priority && best.time >= entry.time)) continue;
        const strength = Math.min(1, (entry.until - time) / .26);
        bestBySector.set(direction, { ...entry, angle, strength, label: direction + ' · ' + specs[entry.kind].text });
      }
      return [...bestBySector.values()].sort((a, b) => b.priority - a.priority || b.time - a.time).slice(0, 3);
    }

    return { report, stopAim, visible, reset: () => records.clear() };
  }

  Object.assign(Songgufeng, { relativeBearing, bearingCue, createThreats });
})();
