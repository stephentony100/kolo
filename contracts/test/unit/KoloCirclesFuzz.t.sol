// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {KoloTestBase} from "../utils/KoloTestBase.sol";
import {KoloCircles} from "../../src/KoloCircles.sol";

/// Fuzzes whole circles end to end: random payment patterns (defaults before/after payout),
/// random catch-ups, optional security deposits, then close + redistribution.
contract KoloCirclesFuzzTest is KoloTestBase {
    KoloCircles internal circles;
    uint96 internal constant C = 2e6;
    uint40 internal constant MONDAY = uint40(T0 + 4 days);

    address[] internal ms;
    uint256 internal id;
    uint8 internal n;
    mapping(address => bool) internal behindAtOwnPayout;

    function setUp() public override {
        super.setUp();
        circles = new KoloCircles(_config(), _stocks());
    }

    function _bit(uint256 mask, uint256 r, uint256 i) internal view returns (bool) {
        return (mask >> (r * n + i)) & 1 == 1;
    }

    function _warpTo(uint256 t) internal {
        if (t > block.timestamp) vm.warp(t);
        _refreshFeeds();
    }

    function _minOuts(uint256 pot) internal view returns (uint256[] memory m) {
        uint256 p0 = pot * 5_000 / 10_000;
        m = _u256(_fill(p0, nvdaFeed), _fill(pot - p0, aaplFeed));
    }

    function _coverage(uint8 r) internal view returns (uint256 cov) {
        for (uint256 i; i < n; i++) {
            if (!circles.hasPaid(id, r, ms[i]) && circles.getMember(id, ms[i]).deposit >= C) cov += C;
        }
    }

    function _settleAll(uint8 upTo) internal {
        for (uint8 k; k <= upTo; k++) {
            uint256 p = circles.getRound(id, k).pending;
            if (p > 0) {
                uint256[] memory mo1 = _minOuts(p);
                vm.prank(executor);
                circles.settleRound(id, k, mo1);
            }
        }
    }

    function _assertAccounting() internal view {
        assertEq(
            circles.totalUsdcHeld() + circles.totalClaimable(address(usdc)), usdc.balanceOf(address(circles)), "usdc"
        );
        assertEq(circles.getCircle(id).usdcHeld, circles.totalUsdcHeld(), "circle usdc");
        assertEq(circles.totalStockHeld(0), nvda.balanceOf(address(circles)), "nvda");
        assertEq(circles.totalStockHeld(1), aapl.balanceOf(address(circles)), "aapl");
    }

    function _value(address who) internal view returns (uint256) {
        return nvda.balanceOf(who) * uint256(nvdaFeed.answer()) / 1e10 + aapl.balanceOf(who)
            * uint256(aaplFeed.answer()) / 1e10;
    }

    function testFuzz_fullCircle(uint8 nSeed, uint256 payMask, uint256 catchUpMask, bool withDeposit) public {
        // deposits are mandatory: one round, or two (smaller circles, to stay under the $50 cap)
        uint8 depositRounds = withDeposit ? 2 : 1;
        n = uint8(bound(nSeed, 2, depositRounds == 2 ? 3 : 5));

        for (uint256 i; i < n; i++) {
            address m = makeAddr(string(abi.encodePacked("m", vm.toString(i))));
            ms.push(m);
            usdc.mint(m, 100e6);
            vm.prank(m);
            usdc.approve(address(circles), type(uint256).max);
        }
        uint8[] memory idx = _u8(0, 1);
        uint16[] memory w = _u16(5_000, 5_000);
        vm.prank(ms[0]);
        id = circles.createCircle(KoloCircles.CreateParams(C, 7 days, n, depositRounds, idx, w, true, "Test circle"));
        for (uint256 i = 1; i < n; i++) {
            vm.prank(ms[i]);
            circles.join(id);
        }
        vm.prank(ms[0]);
        circles.start(id, MONDAY);

        uint256[] memory expectedMissed = new uint256[](n);

        for (uint8 r; r < n; r++) {
            // contributions for round r (on time)
            for (uint256 i; i < n; i++) {
                if (_bit(payMask, r, i)) {
                    vm.prank(ms[i]);
                    circles.contribute(id, r);
                }
            }
            // execute at the deadline
            _warpTo(circles.deadline(id, r));
            address recipient = circles.getPayoutOrder(id)[r];
            if (circles.getMember(id, recipient).owed > 0) behindAtOwnPayout[recipient] = true;
            uint256 pot = circles.getRound(id, r).pending;
            uint256[] memory mo2 = _minOuts(pot);
            vm.prank(executor);
            circles.executeRound(id, r, mo2);
            _assertAccounting();

            // finalize after grace: misses are counted, deposits applied
            _warpTo(circles.deadline(id, r) + circles.GRACE_PERIOD());
            for (uint256 i; i < n; i++) {
                if (!circles.hasPaid(id, r, ms[i])) expectedMissed[i]++;
            }
            uint256 p = circles.getRound(id, r).pending + _coverage(r);
            uint256[] memory mo3 = _minOuts(p);
            vm.prank(executor);
            circles.finalizeRound(id, r, mo3);
            _assertAccounting();

            // random catch-ups of every unpaid finalized round
            for (uint256 i; i < n; i++) {
                if (!_bit(catchUpMask, r, i)) continue;
                for (uint8 k; k <= r; k++) {
                    if (!circles.hasPaid(id, k, ms[i])) {
                        vm.prank(ms[i]);
                        circles.contribute(id, k);
                        // a member who caught up before their own payout is no longer "behind"
                        if (circles.getMember(id, ms[i]).owed == 0) behindAtOwnPayout[ms[i]] = false;
                    }
                }
            }
            _settleAll(r);
            _assertAccounting();
        }

        for (uint256 i; i < n; i++) {
            assertEq(circles.getMember(id, ms[i]).missed, expectedMissed[i], "missed counter");
        }

        _warpTo(circles.deadline(id, n - 1) + circles.GRACE_PERIOD() + circles.CLOSE_DELAY());
        circles.closeCircle(id);
        _assertAccounting();

        // nothing left behind
        assertEq(usdc.balanceOf(address(circles)), 0, "usdc dust");
        assertEq(nvda.balanceOf(address(circles)), 0, "nvda dust");
        assertEq(aapl.balanceOf(address(circles)), 0, "aapl dust");
        assertEq(circles.totalCommitted(), 0);

        // value conservation: stock received (at NAV) ~= USDC swapped, minus 0.3% mock slippage
        uint256 spent;
        uint256 received;
        uint256 compliant;
        for (uint256 i; i < n; i++) {
            spent += 100e6 - usdc.balanceOf(ms[i]);
            received += _value(ms[i]);
            if (circles.getMember(id, ms[i]).owed == 0) compliant++;
        }
        assertLe(received, spent, "no value created");
        if (compliant > 0) assertGe(received, spent * 9_960 / 10_000, "no value lost beyond slippage");

        // a member behind at their own payout who never caught up receives no stock
        for (uint256 i; i < n; i++) {
            if (behindAtOwnPayout[ms[i]] && circles.getMember(id, ms[i]).owed > 0 && compliant > 0) {
                assertEq(nvda.balanceOf(ms[i]) + aapl.balanceOf(ms[i]), 0, "defaulter kept payout");
            }
        }
    }
}
