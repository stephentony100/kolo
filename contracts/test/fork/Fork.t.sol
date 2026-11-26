// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, console} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IPolicyRegistry} from "base-std/interfaces/IPolicyRegistry.sol";
import {KoloBase} from "../../src/KoloBase.sol";
import {KoloVault} from "../../src/KoloVault.sol";
import {KoloCircles} from "../../src/KoloCircles.sol";
import {IAeroSwapRouter, IOracleRegistry, IAggregatorV3} from "../../src/interfaces/IExternal.sol";
import {BaseMainnet} from "../../script/BaseMainnet.sol";

interface IMetaquoter {
    function quoteExactInputSingleV3(address pool, address tokenIn, uint256 amountIn, uint160 sqrtPriceLimitX96)
        external
        returns (uint256 amountOut, uint160 sqrtPriceX96After, uint32 initializedTicksCrossed);
}

interface IB20Policy {
    function policyId(bytes32 scope) external view returns (uint64);
}

/// Base mainnet fork tests: real B20 stocks, real Aero pools, real Chainlink NAV feeds.
/// Run: BASE_RPC_URL=... forge test --match-path "test/fork/*" -vv
/// Needs Foundry >= 1.9 with hardfork = "base:Denim" (foundry.toml) so B20 precompiles execute.
contract ForkTest is Test {
    IERC20 internal constant USDC = IERC20(BaseMainnet.USDC);
    IMetaquoter internal constant QUOTER = IMetaquoter(BaseMainnet.AERO_METAQUOTER);

    KoloVault internal vault;
    KoloCircles internal circles;
    address internal owner = makeAddr("owner");
    address internal executor = makeAddr("executor");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");

    function setUp() public {
        vm.createSelectFork(vm.envOr("BASE_RPC_URL", string("https://base-rpc.publicnode.com")));
        KoloBase.Config memory c = KoloBase.Config({
            usdc: USDC,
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
        vault = new KoloVault(c, BaseMainnet.stockConfigs());
        circles = new KoloCircles(c, BaseMainnet.stockConfigs());
        deal(address(USDC), alice, 1_000e6);
        deal(address(USDC), bob, 1_000e6);
    }

    function _quote(uint256 i, uint256 usdcIn) internal returns (uint256 out) {
        (out,,) = QUOTER.quoteExactInputSingleV3(BaseMainnet.listings()[i].pool, address(USDC), usdcIn, 0);
    }

    function _fresh(uint256 i) internal view returns (bool) {
        (,, bool fresh, bool paused) = vault.priceStatus(i);
        return fresh && !paused;
    }

    /// Pin every feed's updatedAt to now (keeps the real price) so tests can warp across rounds.
    function _pinFeedsFresh() internal {
        BaseMainnet.Listing[] memory l = BaseMainnet.listings();
        for (uint256 i; i < l.length; i++) {
            (uint80 id, int256 answer,,,) = IAggregatorV3(l[i].feed).latestRoundData();
            vm.mockCall(
                l[i].feed,
                abi.encodeWithSelector(IAggregatorV3.latestRoundData.selector),
                abi.encode(id, answer, block.timestamp, block.timestamp, id)
            );
        }
    }

    // ------------------------------------------------------------------ B20 basics

    function testFork_kolosContractsAreAuthorizedHolders() public view {
        BaseMainnet.Listing[] memory l = BaseMainnet.listings();
        IPolicyRegistry reg = IPolicyRegistry(BaseMainnet.POLICY_REGISTRY);
        bytes32[3] memory scopes = [
            keccak256("TRANSFER_SENDER_POLICY"),
            keccak256("TRANSFER_RECEIVER_POLICY"),
            keccak256("TRANSFER_EXECUTOR_POLICY")
        ];
        for (uint256 i; i < l.length; i++) {
            for (uint256 s; s < 3; s++) {
                uint64 pid = IB20Policy(l[i].token).policyId(scopes[s]);
                assertTrue(reg.policyExists(pid), "policy exists");
                assertTrue(reg.isAuthorized(pid, address(vault)), "vault authorized");
                assertTrue(reg.isAuthorized(pid, address(circles)), "circles authorized");
            }
        }
    }

    // ------------------------------------------------------------------ per-stock: buy, hold, withdraw

    function testFork_eachStock_buyWithinNavFloor_holdAndWithdraw() public {
        BaseMainnet.Listing[] memory l = BaseMainnet.listings();
        uint256 amount = 2e6; // $2 per stock keeps us under the $50 per-goal cap overall
        uint256 tested;
        for (uint256 i; i < l.length; i++) {
            if (!_fresh(i)) {
                console.log("SKIP (stale/paused feed, would wait):", l[i].ticker);
                continue;
            }
            uint8[] memory idx = new uint8[](1);
            idx[0] = uint8(i);
            uint16[] memory w = new uint16[](1);
            w[0] = 10_000;

            vm.startPrank(alice);
            uint256 goal = vault.createGoal(idx, w, 0, 0);
            uint256 floor = vault.minOutFloor(i, amount);
            uint256 quoted = _quote(i, amount);
            uint256 minOut = quoted * 9_990 / 10_000; // agent-style: quote minus 10 bps
            assertGe(minOut, floor, string.concat(l[i].ticker, ": DEX quote worse than NAV floor"));
            USDC.approve(address(vault), amount);
            uint256[] memory mins = new uint256[](1);
            mins[0] = minOut;
            vault.deposit(goal, amount, mins);

            uint256 held = vault.balances(goal)[0];
            assertGe(held, minOut);
            assertEq(IERC20(l[i].token).balanceOf(address(vault)), held, "vault holds the B20");

            vault.withdraw(goal);
            vm.stopPrank();
            assertEq(IERC20(l[i].token).balanceOf(alice), held, "B20 transferred out to owner");
            assertEq(IERC20(l[i].token).balanceOf(address(vault)), 0);

            (uint256 price,,,) = vault.priceStatus(i);
            uint256 value = held * price / 1e10; // 8dp token * 8dp price -> 6dp USDC
            console.log(l[i].ticker, "usdcIn", amount);
            console.log("  out raw", held, "value@NAV", value);
            tested++;
        }
        assertEq(USDC.balanceOf(address(vault)), 0);
        console.log("stocks tested:", tested);
    }

    // ------------------------------------------------------------------ circle end to end on real pools

    function testFork_circle_endToEnd_realStocks() public {
        _pinFeedsFresh();
        uint8[] memory idx = new uint8[](2);
        (idx[0], idx[1]) = (9, 0); // NVDA, AAPL
        uint16[] memory w = new uint16[](2);
        (w[0], w[1]) = (5_000, 5_000);

        vm.startPrank(alice);
        USDC.approve(address(circles), 100e6);
        uint256 id = circles.createCircle(KoloCircles.CreateParams(5e6, 7 days, 2, 1, idx, w, true, "Test circle"));
        vm.stopPrank();
        vm.startPrank(bob);
        USDC.approve(address(circles), 100e6);
        circles.join(id);
        vm.stopPrank();

        uint40 dl = _nextMonToThu(block.timestamp + 2 days);
        vm.prank(alice);
        circles.start(id, dl);

        address[2] memory order = [alice, bob];
        for (uint8 r; r < 2; r++) {
            vm.prank(alice);
            circles.contribute(id, r);
            vm.prank(bob);
            circles.contribute(id, r);

            vm.warp(circles.deadline(id, r));
            _pinFeedsFresh();
            uint256[] memory mins = _circleMins(10e6);
            uint256 nBefore = IERC20(BaseMainnet.listings()[9].token).balanceOf(order[r]);
            vm.prank(executor);
            circles.executeRound(id, r, mins);
            assertGt(IERC20(BaseMainnet.listings()[9].token).balanceOf(order[r]), nBefore, "recipient got NVDA");

            vm.warp(circles.deadline(id, r) + circles.GRACE_PERIOD());
            _pinFeedsFresh();
            vm.prank(executor);
            circles.finalizeRound(id, r, new uint256[](2));
        }
        vm.warp(circles.deadline(id, 1) + circles.GRACE_PERIOD() + circles.CLOSE_DELAY());
        uint256 before = USDC.balanceOf(alice);
        circles.closeCircle(id);
        assertEq(USDC.balanceOf(alice), before + 5e6, "deposit refunded");
        assertEq(USDC.balanceOf(address(circles)), 0);
        assertEq(IERC20(BaseMainnet.listings()[9].token).balanceOf(address(circles)), 0);
        assertEq(IERC20(BaseMainnet.listings()[0].token).balanceOf(address(circles)), 0);
    }

    function _circleMins(uint256 pot) internal returns (uint256[] memory m) {
        m = new uint256[](2);
        m[0] = _quote(9, pot / 2) * 9_990 / 10_000;
        m[1] = _quote(0, pot - pot / 2) * 9_990 / 10_000;
    }

    // ------------------------------------------------------------------ waiting behaviour on real feeds

    function testFork_stalePrice_waits() public {
        vm.warp(block.timestamp + 26 hours); // real feeds now older than maxStaleness
        vm.expectRevert();
        vault.minOutFloor(9, 1e6);
        (,, bool fresh,) = vault.priceStatus(9);
        assertFalse(fresh);
    }

    function testFork_oraclePaused_waits() public {
        address nvdaToken = BaseMainnet.listings()[9].token;
        vm.mockCall(
            BaseMainnet.ORACLE_REGISTRY,
            abi.encodeWithSelector(IOracleRegistry.getOracleParams.selector, nvdaToken),
            abi.encode(uint256(1e18), true)
        );
        vm.expectRevert(abi.encodeWithSelector(KoloBase.OraclePaused.selector, nvdaToken));
        vault.minOutFloor(9, 1e6);
    }

    function testFork_registryMultiplierMatchesToken() public view {
        BaseMainnet.Listing[] memory l = BaseMainnet.listings();
        for (uint256 i; i < l.length; i++) {
            (uint256 m, bool p) = IOracleRegistry(BaseMainnet.ORACLE_REGISTRY).getOracleParams(l[i].token);
            (bool ok, bytes memory ret) = l[i].token.staticcall(abi.encodeWithSignature("uiMultiplier()"));
            assertTrue(ok);
            assertEq(m, abi.decode(ret, (uint256)), l[i].ticker);
            assertFalse(p, l[i].ticker);
        }
    }

    function _nextMonToThu(uint256 t) internal pure returns (uint40) {
        t = (t / 1 days + 1) * 1 days; // next midnight UTC
        while (true) {
            uint256 d = (t / 1 days + 4) % 7;
            if (d >= 1 && d <= 4) return uint40(t);
            t += 1 days;
        }
        return 0;
    }
}
