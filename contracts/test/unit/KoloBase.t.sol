// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {KoloTestBase} from "../utils/KoloTestBase.sol";
import {KoloBase} from "../../src/KoloBase.sol";
import {MockStock, MockFeed} from "../../src/mocks/Mocks.sol";

/// @dev Exposes the internal swap path for testing.
contract BaseHarness is KoloBase {
    constructor(Config memory c, StockConfig[] memory s) KoloBase(c, s) {}

    function buy(uint8 idx, uint256 usdcIn, uint256 minOut) external returns (uint256) {
        usdc.transferFrom(msg.sender, address(this), usdcIn);
        return _buy(idx, usdcIn, minOut);
    }

    function buyBasket(uint8[] memory idx, uint16[] memory w, uint256 usdcIn, uint256[] memory minOuts)
        external
        returns (uint256[] memory)
    {
        usdc.transferFrom(msg.sender, address(this), usdcIn);
        return _buyBasket(idx, w, usdcIn, minOuts);
    }

    function validateBasket(uint8[] memory idx, uint16[] memory w) external view {
        _validateBasket(idx, w);
    }
}

contract KoloBaseTest is KoloTestBase {
    BaseHarness internal h;

    function setUp() public override {
        super.setUp();
        h = new BaseHarness(_config(), _stocks());
        vm.prank(alice);
        usdc.approve(address(h), type(uint256).max);
    }

    // ---------- construction ----------

    function test_constructor_readsDecimals() public view {
        assertEq(h.stockCount(), 3);
        (address token, address feed, int24 ts, uint8 tokenDec, uint8 feedDec) = h.stock(0);
        assertEq(token, address(nvda));
        assertEq(feed, address(nvdaFeed));
        assertEq(ts, 10);
        assertEq(tokenDec, 8);
        assertEq(feedDec, 8);
        assertEq(h.stockIndexOf(address(aapl)), 1);
    }

    function test_constructor_rejectsDuplicateStock() public {
        KoloBase.StockConfig[] memory s = _stocks();
        s[2] = s[0];
        vm.expectRevert(abi.encodeWithSelector(KoloBase.DuplicateStock.selector, address(nvda)));
        new BaseHarness(_config(), s);
    }

    function test_constructor_rejectsSlippageAbove10Pct() public {
        KoloBase.Config memory c = _config();
        c.maxSlippageBps = 1_001;
        vm.expectRevert(KoloBase.BadConfig.selector);
        new BaseHarness(c, _stocks());
    }

    // ---------- floor math & decimal normalization ----------

    function test_floor_usdc6_feed8_token8() public view {
        // $150 NAV, 100 USDC -> 0.66666666 tokens at NAV; floor = 99% of that.
        uint256 usdcIn = 100e6;
        uint256 atNav = usdcIn * 1e8 * 1e8 / (150e8 * 1e6);
        assertEq(atNav, 66_666_666);
        assertEq(h.minOutFloor(0, 100e6), atNav * 9_900 / 10_000);
    }

    function test_floor_normalizesOddDecimals() public {
        // 18-decimal token priced by an 18-decimal feed at $2.50
        MockStock t18 = new MockStock("Odd", "ODD", 18);
        MockFeed f18 = new MockFeed(2.5e18, 18);
        KoloBase.StockConfig[] memory s = new KoloBase.StockConfig[](1);
        s[0] = KoloBase.StockConfig(address(t18), address(f18), 10);
        BaseHarness h2 = new BaseHarness(_config(), s);
        // 10 USDC / $2.50 = 4 tokens = 4e18 raw; floor 99%
        assertEq(h2.minOutFloor(0, 10e6), 4e18 * 9_900 / 10_000);
    }

    function test_floor_6decimalToken() public {
        MockStock t6 = new MockStock("Six", "SIX", 6);
        MockFeed f8 = new MockFeed(200e8, 8); // $200
        KoloBase.StockConfig[] memory s = new KoloBase.StockConfig[](1);
        s[0] = KoloBase.StockConfig(address(t6), address(f8), 10);
        BaseHarness h2 = new BaseHarness(_config(), s);
        // 50 USDC / $200 = 0.25 tokens = 250_000 raw (6 dp)
        assertEq(h2.minOutFloor(0, 50e6), 250_000 * 9_900 / 10_000);
    }

    function testFuzz_floor_matchesReference(uint256 usdcIn, uint256 price) public {
        usdcIn = bound(usdcIn, 1, 1e12); // up to $1M
        price = bound(price, 1e6, 1e13); // $0.01 .. $100k
        nvdaFeed.set(int256(price), block.timestamp);
        uint256 ref = usdcIn * 1e10 / price;
        assertEq(h.minOutFloor(0, usdcIn), ref * 9_900 / 10_000);
    }

    // ---------- buys ----------

    function test_buy_executesAtFill() public {
        uint256 fill = _fill(100e6, nvdaFeed);
        vm.prank(alice);
        uint256 out = h.buy(0, 100e6, fill);
        assertEq(out, fill);
        assertEq(nvda.balanceOf(address(h)), fill);
        assertEq(usdc.balanceOf(address(h)), 0);
        assertEq(usdc.allowance(address(h), address(router)), 0, "no lingering router allowance");
    }

    function test_buy_revertsWhenMinOutBelowFloor() public {
        uint256 floor = h.minOutFloor(0, 100e6);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(KoloBase.MinOutBelowFloor.selector, address(nvda), floor - 1, floor));
        h.buy(0, 100e6, floor - 1);
    }

    function test_buy_revertsWhenRouterFillsBelowMinOut() public {
        router.setSlippageBps(200); // pool is 2% off NAV
        uint256 floor = h.minOutFloor(0, 100e6);
        vm.prank(alice);
        vm.expectRevert(); // router: Too little received
        h.buy(0, 100e6, floor);
    }

    // ---------- staleness / pauses ----------

    function test_stale_waitModeReverts() public {
        vm.warp(block.timestamp + 25 hours + 1);
        vm.expectRevert(abi.encodeWithSelector(KoloBase.StalePrice.selector, address(nvda), T0));
        h.minOutFloor(0, 100e6);
    }

    function test_stale_atExactBoundIsFresh() public {
        vm.warp(block.timestamp + 25 hours);
        h.minOutFloor(0, 100e6);
    }

    function test_stale_strictModeUsesTighterTolerance() public {
        KoloBase.Config memory c = _config();
        c.staleMode = KoloBase.StaleMode.STRICT;
        BaseHarness hs = new BaseHarness(c, _stocks());
        vm.warp(block.timestamp + 3 days);
        uint256 atNav = _atNav(100e6, nvdaFeed);
        assertEq(hs.minOutFloor(0, 100e6), atNav * (10_000 - 30) / 10_000);
    }

    function test_oraclePaused_revertsEvenInStrictMode() public {
        registry.setPaused(address(nvda), true);
        vm.expectRevert(abi.encodeWithSelector(KoloBase.OraclePaused.selector, address(nvda)));
        h.minOutFloor(0, 100e6);

        KoloBase.Config memory c = _config();
        c.staleMode = KoloBase.StaleMode.STRICT;
        BaseHarness hs = new BaseHarness(c, _stocks());
        vm.expectRevert(abi.encodeWithSelector(KoloBase.OraclePaused.selector, address(nvda)));
        hs.minOutFloor(0, 100e6);
    }

    function test_badPrice_reverts() public {
        nvdaFeed.set(0, block.timestamp);
        vm.expectRevert(abi.encodeWithSelector(KoloBase.BadPrice.selector, address(nvda)));
        h.minOutFloor(0, 100e6);
        nvdaFeed.set(-1, block.timestamp);
        vm.expectRevert(abi.encodeWithSelector(KoloBase.BadPrice.selector, address(nvda)));
        h.minOutFloor(0, 100e6);
    }

    function test_futureTimestamp_reverts() public {
        nvdaFeed.set(150e8, block.timestamp + 1);
        vm.expectRevert(abi.encodeWithSelector(KoloBase.BadPrice.selector, address(nvda)));
        h.minOutFloor(0, 100e6);
    }

    function test_priceStatus_neverReverts() public {
        registry.setPaused(address(nvda), true);
        vm.warp(block.timestamp + 3 days);
        (uint256 price, uint256 updatedAt, bool fresh, bool paused) = h.priceStatus(0);
        assertEq(price, 150e8);
        assertEq(updatedAt, T0);
        assertFalse(fresh);
        assertTrue(paused);
    }

    // ---------- baskets ----------

    function test_basket_splitsByWeightWithRemainderToLast() public {
        uint8[] memory idx = _u8(0, 1);
        uint16[] memory w = _u16(3_333, 6_667);
        uint256 usdcIn = 10e6 + 1;
        uint256 part0 = usdcIn * 3_333 / 10_000;
        uint256 part1 = usdcIn - part0;
        uint256[] memory mins = _u256(_fill(part0, nvdaFeed), _fill(part1, aaplFeed));
        vm.prank(alice);
        uint256[] memory outs = h.buyBasket(idx, w, usdcIn, mins);
        assertEq(outs[0], mins[0]);
        assertEq(outs[1], mins[1]);
        assertEq(usdc.balanceOf(address(h)), 0);
    }

    function test_basket_validation() public {
        vm.expectRevert(KoloBase.BadBasket.selector);
        h.validateBasket(_u8(0, 1), _u16(5_000, 4_999)); // sum != 10_000
        vm.expectRevert(KoloBase.BadBasket.selector);
        h.validateBasket(_u8(0, 0), _u16(5_000, 5_000)); // duplicate
        vm.expectRevert(KoloBase.BadBasket.selector);
        h.validateBasket(_u8(0, 7), _u16(5_000, 5_000)); // unknown stock
        vm.expectRevert(KoloBase.BadBasket.selector);
        h.validateBasket(_u8(0, 1), _u16(10_000, 0)); // zero weight
        vm.expectRevert(KoloBase.BadBasket.selector);
        h.validateBasket(new uint8[](0), new uint16[](0)); // empty
        h.validateBasket(_u8(0, 1), _u16(5_000, 5_000));
    }

    // ---------- admin ----------

    function test_caps_canOnlyDecrease() public {
        vm.startPrank(owner);
        h.lowerCaps(40e6, 1_000e6);
        assertEq(h.perCap(), 40e6);
        assertEq(h.globalCap(), 1_000e6);
        vm.expectRevert(KoloBase.CapCanOnlyDecrease.selector);
        h.lowerCaps(41e6, 1_000e6);
        vm.expectRevert(KoloBase.CapCanOnlyDecrease.selector);
        h.lowerCaps(40e6, 1_001e6);
        vm.stopPrank();
    }

    function test_onlyOwnerAdmin() public {
        vm.startPrank(stranger);
        vm.expectRevert();
        h.setPaused(true);
        vm.expectRevert();
        h.setExecutor(stranger);
        vm.expectRevert();
        h.lowerCaps(1, 1);
        vm.stopPrank();
    }
}
