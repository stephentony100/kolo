// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {KoloBase} from "../src/KoloBase.sol";
import {KoloCircles} from "../src/KoloCircles.sol";
import {KoloVault} from "../src/KoloVault.sol";
import {IAeroSwapRouter, IOracleRegistry} from "../src/interfaces/IExternal.sol";
import {BaseMainnet} from "./BaseMainnet.sol";

/// Local dev deploy onto an anvil fork of Base mainnet (real stocks, real Aero pools).
///   anvil --fork-url $BASE_RPC_URL --hardfork base:Denim
///   forge script script/DeployLocal.s.sol --rpc-url http://127.0.0.1:8545 --broadcast --unlocked --sender <anvil acct 0>
/// maxStaleness is 60 days so dev can time-travel through circle rounds without refreshing real feeds.
/// Never use this config on mainnet.
contract DeployLocal is Script {
    // anvil default accounts 0 and 1
    address internal constant OWNER = 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266;
    address internal constant EXECUTOR = 0x70997970C51812dc3A010C7d01b50e0d17dc79C8;

    function run() external {
        require(block.chainid == 8453, "expects an anvil fork of Base (chainId 8453)");
        KoloBase.Config memory c = KoloBase.Config({
            usdc: IERC20(BaseMainnet.USDC),
            router: IAeroSwapRouter(BaseMainnet.AERO_SWAP_ROUTER),
            oracleRegistry: IOracleRegistry(BaseMainnet.ORACLE_REGISTRY),
            owner: OWNER,
            executor: EXECUTOR,
            maxStaleness: 60 days,
            maxSlippageBps: 100,
            staleMode: KoloBase.StaleMode.WAIT,
            strictSlippageBps: 30,
            perCap: 50e6,
            globalCap: 2_000e6
        });

        vm.startBroadcast(OWNER);
        KoloCircles circles = new KoloCircles(c, BaseMainnet.stockConfigs());
        KoloVault vault = new KoloVault(c, BaseMainnet.stockConfigs());
        vm.stopBroadcast();

        string memory obj = "local";
        vm.serializeAddress(obj, "circles", address(circles));
        vm.serializeAddress(obj, "vault", address(vault));
        vm.serializeUint(obj, "fromBlock", block.number);
        string memory json = vm.serializeAddress(obj, "executor", EXECUTOR);
        vm.writeJson(json, "../shared/deployments/local.json");
        console.log("KoloCircles", address(circles));
        console.log("KoloVault", address(vault));
    }
}
