// Four built-in deterministic bot strategies.
// Each bot is a function(visibleState, random) => { bid: number | null }
// visibleState: { orderSize, ceiling, capacityLeft, ordersLeft, round, seat }
// Returns { bid: integer | null } where null means pass.

const COST_PER_UNIT = 3;

// Sprint: bids aggressively low to win volume — just above cost.
export function createSprint() {
  return function sprint(state) {
    const cost = state.orderSize * COST_PER_UNIT;
    // Bid barely above cost to secure the order
    const bid = cost + 1;
    if (bid > state.ceiling) return { bid: null };
    if (bid > state.capacityLeft * COST_PER_UNIT + 1) return { bid: null };
    return { bid: Math.min(bid, state.ceiling) };
  };
}

// Marge: bids for margin — targets 60% of the ceiling.
export function createMarge() {
  return function marge(state) {
    const cost = state.orderSize * COST_PER_UNIT;
    const target = Math.floor(state.ceiling * 0.6);
    const bid = Math.max(cost + 1, target);
    if (bid > state.ceiling) return { bid: null };
    if (bid > state.capacityLeft * COST_PER_UNIT + 1) return { bid: null };
    return { bid: Math.min(bid, state.ceiling) };
  };
}

// Taktik: adapts to remaining capacity and orders left.
export function createTaktik() {
  return function taktik(state) {
    const cost = state.orderSize * COST_PER_UNIT;
    // Be more aggressive when capacity is plentiful or few orders remain
    const capacityRatio = state.capacityLeft / 24;
    const urgency = 1 - (state.ordersLeft / 30);
    let aggression = 0.3 + (1 - capacityRatio) * 0.4 + urgency * 0.3;
    aggression = Math.min(1, Math.max(0, aggression));
    const target = Math.floor(state.ceiling * (0.4 + aggression * 0.4));
    const bid = Math.max(cost + 1, target);
    if (bid > state.ceiling) return { bid: null };
    if (bid > state.capacityLeft * COST_PER_UNIT + 1) return { bid: null };
    return { bid: Math.min(bid, state.ceiling) };
  };
}

// Zufall-fix: seeded pseudo-random within valid range.
export function createZufall(random) {
  return function zufall(state) {
    const cost = state.orderSize * COST_PER_UNIT;
    if (state.ceiling <= cost) return { bid: null };
    const range = state.ceiling - cost;
    // random is a deterministic function from the shared seed
    const bid = cost + 1 + Math.floor(random() * range);
    if (bid > state.capacityLeft * COST_PER_UNIT + 1) return { bid: null };
    return { bid: Math.min(bid, state.ceiling) };
  };
}

export const BOT_LIST = [
  { id: 'sprint', name: 'Sprint', desc: 'Bids low to win volume' },
  { id: 'marge', name: 'Marge', desc: 'Bids for margin (60% ceiling)' },
  { id: 'taktik', name: 'Taktik', desc: 'Adapts to capacity and urgency' },
  { id: 'zufall', name: 'Zufall-fix', desc: 'Seeded pseudo-random bids' },
];

export function createBot(id, random) {
  switch (id) {
    case 'sprint': return createSprint();
    case 'marge': return createMarge();
    case 'taktik': return createTaktik();
    case 'zufall': return createZufall(random);
    default: return createSprint();
  }
}
