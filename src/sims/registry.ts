import type { SimDef } from './types'
import { randomWalkSim, arcsineSim, gbmSim, expectancySim, cltSim, sharpeSim } from './foundations'
import { cointSim, ouSim, pairsSim, kalmanSim, garchSim, hmmSim } from './timeseries'
import { betaBinomialSim, ppvSim } from './bayes'
import { orderBookSim, marketMakerSim, txCostSim, horizonSim, crowdingSim } from './micro'
import { overfitSim, leakageSim, momMRSim } from './method'

const all: SimDef<any>[] = [
  randomWalkSim, arcsineSim, gbmSim, expectancySim, cltSim, sharpeSim,
  cointSim, ouSim, pairsSim, kalmanSim, garchSim, hmmSim,
  betaBinomialSim, ppvSim,
  orderBookSim, marketMakerSim, txCostSim, horizonSim, crowdingSim,
  overfitSim, leakageSim, momMRSim,
]

export const SIMS: Record<string, SimDef<any>> = Object.fromEntries(all.map((s) => [s.id, s]))
