'use strict';

const interval = 6 * 60 * 60 * 1000;
const drain = 25;
const foodEnergy = {kibble:25, jerky:40, soup:50, pate:70, shrimp:80};
// Legacy cats retain their meal clock, but do not pay out for pre-release ticks.
const rewardsStart = Date.parse('2026-12-29T18:00:00Z');

function expForEnergy(energy) {
  if (energy > 80) return 5;
  if (energy >= 60) return 3;
  if (energy >= 40) return 1;
  return 0;
}

// Rebuild pending ticks on reads. A meal saves the completed ticks together
// with the new energy so that feeding never changes a previous payout.
function energyAt(pet, now) {
  const start = pet.energyAt ?? pet.lastFedAt ?? pet.adoptedAt;
  const ticks = Math.max(0, Math.floor((now - start) / interval));
  let energy = pet.energy ?? 100;
  const energyAwards = [...(pet.energyAwards || [])];
  for (let tick = 1; tick <= ticks && energy > 0; tick++) {
    const at = start + tick * interval;
    const exp = expForEnergy(energy);
    if (exp && (pet.energyAt != null || at >= rewardsStart)) energyAwards.push([at, exp]);
    energy = Math.max(0, energy - drain);
  }
  return {energy, energyAt:start + ticks * interval, energyAwards};
}

function petStatus(pet, now) {
  const {adoptedAt, lastFedAt, meals, plays, outfit} = pet;
  const {energy, energyAt:lastTick, energyAwards} = energyAt(pet, now);
  return {
    adoptedAt, lastFedAt, meals, plays, outfit,
    energy,
    nextTickIn:lastTick + interval - now,
    nextReward:expForEnergy(energy),
    earnedExp:energyAwards.reduce((total, [,exp]) => total + exp, 0),
    hungryIn:Math.max(0, lastTick + Math.ceil(energy / drain) * interval - now)
  };
}

module.exports = {foodEnergy, energyAt, petStatus};
