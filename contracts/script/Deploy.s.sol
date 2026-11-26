// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {KoloBase} from "../src/KoloBase.sol";
import {KoloCircles} from "../src/KoloCircles.sol";
import {KoloVault} from "../src/KoloVault.sol";
import {IAeroSwapRouter, IOracleRegistry} from "../src/interfaces/IExternal.sol";
import {BaseMainnet} from "./BaseMainnet.sol";

/// Mainnet deploy with tiny launch caps ($50 per circle/goal, $2,000 global).
///   OWNER=0x... EXECUTOR=0x... forge script script/Deploy.s.sol --rpc-url <base rpc> --account <keystore> --broadcast --verify
/// Writes shared/deployments/base.json for the agent and the web app.
/// Do not run without explicit sign-off (PROJECT_BRIEF.md §13).
contract Deploy is Script {
    function run() external returns (KoloCircles circles, KoloVault vault) {
        address owner = vm.envAddress("OWNER");
        address executor = vm.envAddress("EXECUTOR");
        require(block.chainid == 8453, "Base mainnet only");

        KoloBase.Config memory c = KoloBase.Config({
            usdc: IERC20(BaseMainnet.USDC),
            router: IAeroSwapRouter(BaseMainnet.AERO_SWAP_ROUTER),
            oracleRegistry: IOracleRegistry(BaseMainnet.ORACLE_REGISTRY),
            owner: owner,
            executor: executor,
            maxStaleness: 25 hours,
            maxSlippageBps: 100,
            staleMode: KoloBase.StaleMode.WAIT,
            strictSlippageBps: 30,
            perCap: 50e6,
            globalCap: 2_000e6
        });

        vm.startBroadcast();
        circles = new KoloCircles(c, BaseMainnet.stockConfigs());
        vault = new KoloVault(c, BaseMainnet.stockConfigs());
        vm.stopBroadcast();

        // The agent and web app read addresses from here (see DEPLOY.md).
        string memory obj = "base";
        vm.serializeAddress(obj, "circles", address(circles));
        vm.serializeAddress(obj, "vault", address(vault));
        vm.serializeAddress(obj, "owner", owner);
        vm.serializeUint(obj, "fromBlock", block.number);
        string memory json = vm.serializeAddress(obj, "executor", executor);
        vm.writeJson(json, "../shared/deployments/base.json");
        console.log("KoloCircles", address(circles));
        console.log("KoloVault", address(vault));
    }
}
