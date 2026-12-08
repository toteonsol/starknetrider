/** Public Starknet reads: balances and a dry run of a multicall. Nothing here signs. */
import { RpcProvider, num, transaction } from "starknet";
import { STARKNET_RPC } from "./config";
import type { Call } from "./avnu";

export const provider = new RpcProvider({ nodeUrl: STARKNET_RPC });

export async function balanceOf(token: string, owner: string): Promise<bigint> {
  const [low, high] = await provider.callContract({ contractAddress: token, entrypoint: "balanceOf", calldata: [owner] });
  return BigInt(low) + (BigInt(high ?? 0) << BigInt(128));
}

async function rpc(method: string, params: unknown) {
  const res = await fetch(STARKNET_RPC, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const body = await res.json();
  if (body.error) throw new Error(`${body.error.message} ${JSON.stringify(body.error.data ?? "").slice(0, 300)}`);
  return body.result;
}

/**
 * Runs the calls on the node without a signature and without charging a fee.
 * Resolves to the revert reason, or null if they would go through.
 */
export async function simulate(owner: string, calls: Call[]): Promise<string | null> {
  const nonce = await rpc("starknet_getNonce", { block_id: "latest", contract_address: owner });
  const zero = { max_amount: "0x0", max_price_per_unit: "0x0" };
  const result = await rpc("starknet_simulateTransactions", {
    block_id: "latest",
    transactions: [
      {
        type: "INVOKE",
        version: "0x100000000000000000000000000000003", // query only: can never be submitted
        sender_address: owner,
        calldata: transaction.getExecuteCalldata(calls, "1").map((v) => num.toHex(v)),
        signature: [],
        nonce,
        resource_bounds: { l1_gas: zero, l2_gas: zero, l1_data_gas: zero },
        tip: "0x0",
        paymaster_data: [],
        account_deployment_data: [],
        nonce_data_availability_mode: "L1",
        fee_data_availability_mode: "L1",
      },
    ],
    simulation_flags: ["SKIP_VALIDATE", "SKIP_FEE_CHARGE"],
  });
  const list = Array.isArray(result) ? result : result?.simulated_transactions;
  const trace = list?.[0]?.transaction_trace;
  if (!trace) throw new Error("The node did not return a trace.");
  return trace.execute_invocation?.revert_reason ?? null;
}
