import { test } from "node:test";
import assert from "node:assert/strict";
import { EstimateGasExecutionError, ExecutionRevertedError, HttpRequestError, TimeoutError } from "viem";
import { isRevert } from "../src/gas.ts";

test("isRevert: a node revert (bare or wrapped by estimateGas) counts as the recipient refusing", () => {
  assert.equal(isRevert(new ExecutionRevertedError({})), true);
  const wrapped = new EstimateGasExecutionError(new ExecutionRevertedError({}), {});
  assert.equal(isRevert(wrapped), true);
});

test("isRevert: RPC trouble (HTTP error, timeout, plain Error) is not a revert", () => {
  assert.equal(isRevert(new HttpRequestError({ url: "https://rpc.example", status: 429 })), false);
  assert.equal(isRevert(new TimeoutError({ body: {}, url: "https://rpc.example" })), false);
  assert.equal(isRevert(new Error("socket hang up")), false);
  assert.equal(isRevert(undefined), false);
});
