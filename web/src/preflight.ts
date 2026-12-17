import { type Call, type Network, contracts } from './sdk'
import { simulationGas } from './simulate'
import { requiredNative } from './review'

// Storage depends on which ticks, tokens and accounts are new. The confirmed
// v11 three-range transaction is a reference, never a required minimum.
export function preflight(network: Network, calls: Call[], native: bigint | undefined) {
  const gas = simulationGas(calls)
  const fee = requiredNative([], gas)!
  const budget = requiredNative(
    calls.map((c) => c.value.send),
    gas,
  )
  const known = native !== undefined && budget !== null
  const feeShort = known && native < budget
  const reference =
    network === 'Mainnet' &&
    calls.some(
      (c) =>
        c.value.pkg_path === contracts.v11.realm &&
        c.value.func === 'ZapInBlocks' &&
        c.value.args[5].split(',').length === 3,
    )
      ? 4_564_000n
      : undefined
  const storageRisk = reference !== undefined && known && native < budget + reference
  return { gas, fee, budget, feeShort, reference, storageRisk, known }
}
