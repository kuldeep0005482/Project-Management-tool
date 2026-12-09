// Simple seeded PRNG (Mulberry32)
export function createSeededRandom(seed) {
  let t = seed >>> 0;
  return function () {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateSampleActivityData(seed = Date.now()) {
  const random = createSeededRandom(seed);
  const data = [];
  const now = new Date();
  const endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startDate = new Date(endDate);
  startDate.setDate(startDate.getDate() - 364); // 52 weeks

  for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
    // Generate somewhat realistic activity pattern
    const dayOfWeek = d.getDay();
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
    const baseProbability = isWeekend ? 0.15 : 0.35;
    const hasActivity = random() < baseProbability;

    let count = 0;
    if (hasActivity) {
      // Weighted distribution: mostly 1-3, occasionally more
      const r = random();
      if (r < 0.5) count = 1;
      else if (r < 0.75) count = 2;
      else if (r < 0.9) count = 3;
      else if (r < 0.97) count = 4;
      else count = 5;
    }

    data.push({
      date: new Date(d),
      count,
    });
  }

  return data;
}