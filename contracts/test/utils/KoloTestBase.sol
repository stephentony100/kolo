// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {MockUSDC, MockStock, MockFeed, MockOracleRegistry, MockSwapRouter} from "../../src/mocks/Mocks.sol";
import {KoloBase} from "../../src/KoloBase.sol";
import {KoloCircles} from "../../src/KoloCircles.sol";
import {KoloVault} from "../../src/KoloVault.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IAeroSwapRouter, IOracleRegistry} from "../../src/interfaces/IExternal.sol";

abstract contract KoloTestBase is Test {
    // Thursday 2026-11-26 00:00:00 UTC
    uint256 internal constant T0 = 1795651200;

    MockUSDC internal usdc;
    MockStock internal nvda;
    MockStock internal aapl;
    MockStock internal tsla;
    MockFeed internal nvdaFeed;
    MockFeed internal aaplFeed;
    MockFeed internal tslaFeed;
    MockOracleRegistry internal registry;
    MockSwapRouter internal router;

    address internal owner = makeAddr("owner");
    address internal executor = makeAddr("executor");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal carol = makeAddr("carol");
    address internal dave = makeAddr("dave");
    address internal stranger = makeAddr("stranger");

    uint256 internal constant PER_CAP = 50e6; // $50
    uint256 internal constant GLOBAL_CAP = 2_000e6; // $2,000

    function setUp() public virtual {
        vm.warp(T0);
        usdc = new MockUSDC();
        nvda = new MockStock("NVIDIA", "NVDAc", 8);
        aapl = new MockStock("Apple", "AAPLc", 8);
        tsla = new MockStock("Tesla", "TSLAc", 8);
        nvdaFeed = new MockFeed(150e8, 8); // $150
        aaplFeed = new MockFeed(355e8, 8); // $355
        tslaFeed = new MockFeed(380e8, 8); // $380
        registry = new MockOracleRegistry();
        router = new MockSwapRouter();
        router.setFeed(address(nvda), nvdaFeed);
        router.setFeed(address(aapl), aaplFeed);
        router.setFeed(address(tsla), tslaFeed);
        router.setSlippageBps(30); // 0.3% worse than NAV

        address[5] memory users = [alice, bob, carol, dave, stranger];
        for (uint256 i; i < users.length; i++) {
            usdc.mint(users[i], 1_000e6);
        }
    }

    function _stocks() internal view returns (KoloBase.StockConfig[] memory s) {
        s = new KoloBase.StockConfig[](3);
        s[0] = KoloBase.StockConfig(address(nvda), address(nvdaFeed), 10);
        s[1] = KoloBase.StockConfig(address(aapl), address(aaplFeed), 10);
        s[2] = KoloBase.StockConfig(address(tsla), address(tslaFeed), 10);
    }

    function _config() internal view returns (KoloBase.Config memory c) {
        c = KoloBase.Config({
            usdc: IERC20(address(usdc)),
            router: IAeroSwapRouter(address(router)),
            oracleRegistry: IOracleRegistry(address(registry)),
            owner: owner,
            executor: executor,
            maxStaleness: 25 hours,
            maxSlippageBps: 100,
            staleMode: KoloBase.StaleMode.WAIT,
            strictSlippageBps: 30,
            perCap: PER_CAP,
            globalCap: GLOBAL_CAP
        });
    }

    /// @dev Exact USDC -> stock amount at the feed price (what the mock router fills before slippage).
    function _atNav(uint256 usdcIn, MockFeed feed) internal view returns (uint256) {
        return usdcIn * 1e10 / uint256(feed.answer());
    }

    /// @dev minOut the executor would pass: the mock router fill (0.3% under NAV).
    function _fill(uint256 usdcIn, MockFeed feed) internal view returns (uint256) {
        return _atNav(usdcIn, feed) * (10_000 - router.slippageBps()) / 10_000;
    }

    /// @dev Keep feeds fresh at the current timestamp.
    function _refreshFeeds() internal {
        nvdaFeed.set(nvdaFeed.answer(), block.timestamp);
        aaplFeed.set(aaplFeed.answer(), block.timestamp);
        tslaFeed.set(tslaFeed.answer(), block.timestamp);
    }

    function _u8(uint8 a) internal pure returns (uint8[] memory r) {
        r = new uint8[](1);
        r[0] = a;
    }

    function _u8(uint8 a, uint8 b) internal pure returns (uint8[] memory r) {
        r = new uint8[](2);
        (r[0], r[1]) = (a, b);
    }

    function _u16(uint16 a) internal pure returns (uint16[] memory r) {
        r = new uint16[](1);
        r[0] = a;
    }

    function _u16(uint16 a, uint16 b) internal pure returns (uint16[] memory r) {
        r = new uint16[](2);
        (r[0], r[1]) = (a, b);
    }

    function _u256(uint256 a) internal pure returns (uint256[] memory r) {
        r = new uint256[](1);
        r[0] = a;
    }

    function _u256(uint256 a, uint256 b) internal pure returns (uint256[] memory r) {
        r = new uint256[](2);
        (r[0], r[1]) = (a, b);
    }
}
