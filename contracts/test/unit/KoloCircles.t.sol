// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {KoloTestBase} from "../utils/KoloTestBase.sol";
import {KoloBase} from "../../src/KoloBase.sol";
import {KoloCircles} from "../../src/KoloCircles.sol";
import {KoloVault} from "../../src/KoloVault.sol";

contract KoloCirclesTest is KoloTestBase {
    KoloCircles internal circles;

    uint96 internal constant C = 5e6; // $5 contribution
    uint32 internal constant WEEK = 7 days;
    // Monday 2026-11-30 00:00 UTC (T0 is Thursday)
    uint40 internal constant MONDAY = uint40(T0 + 4 days);

    function setUp() public override {
        super.setUp();
        circles = new KoloCircles(_config(), _stocks());
        address[5] memory users = [alice, bob, carol, dave, stranger];
        for (uint256 i; i < users.length; i++) {
            vm.prank(users[i]);
            usdc.approve(address(circles), type(uint256).max);
        }
    }

    // ------------------------------------------------------------------ helpers

    function _params(uint8 maxMembers, uint8 depositRounds) internal pure returns (KoloCircles.CreateParams memory p) {
        uint8[] memory idx = new uint8[](2);
        (idx[0], idx[1]) = (0, 1);
        uint16[] memory w = new uint16[](2);
        (w[0], w[1]) = (5_000, 5_000);
        p = KoloCircles.CreateParams({
            contribution: C,
            period: WEEK,
            maxMembers: maxMembers,
            depositRounds: depositRounds,
            stockIdx: idx,
            weightsBps: w,
            organizerJoins: true,
            name: "Mama Ngozi ajo"
        });
    }

    /// alice (organizer), bob, carol; payout order = join order; started with first deadline MONDAY.
    function _threeMemberCircle(uint8 depositRounds) internal returns (uint256 id) {
        vm.prank(alice);
        id = circles.createCircle(_params(3, depositRounds));
        vm.prank(bob);
        circles.join(id);
        vm.prank(carol);
        circles.join(id);
        vm.prank(alice);
        circles.start(id, MONDAY);
    }

    function _minOuts(uint256 pot) internal view returns (uint256[] memory m) {
        uint256 p0 = pot * 5_000 / 10_000;
        m = _u256(_fill(p0, nvdaFeed), _fill(pot - p0, aaplFeed));
    }

    function _pay(uint256 id, uint8 round, address who) internal {
        vm.prank(who);
        circles.contribute(id, round);
    }

    function _payAll(uint256 id, uint8 round) internal {
        _pay(id, round, alice);
        _pay(id, round, bob);
        _pay(id, round, carol);
    }

    function _warpTo(uint256 t) internal {
        vm.warp(t);
        _refreshFeeds();
    }

    function _execute(uint256 id, uint8 round) internal {
        _warpTo(circles.deadline(id, round));
        uint256 pot = circles.getRound(id, round).pending;
        uint256[] memory mo1 = _minOuts(pot);
        vm.prank(executor);
        circles.executeRound(id, round, mo1);
    }

    function _finalize(uint256 id, uint8 round) internal {
        _warpTo(circles.deadline(id, round) + circles.GRACE_PERIOD());
        uint256 coverage = _expectedCoverage(id, round);
        uint256 pot = circles.getRound(id, round).pending + coverage;
        uint256[] memory mo2 = _minOuts(pot);
        vm.prank(executor);
        circles.finalizeRound(id, round, mo2);
    }

    function _expectedCoverage(uint256 id, uint8 round) internal view returns (uint256 cov) {
        address[] memory ms = circles.getMembers(id);
        for (uint256 i; i < ms.length; i++) {
            KoloCircles.Member memory m = circles.getMember(id, ms[i]);
            if (!circles.hasPaid(id, round, ms[i]) && m.deposit >= C) cov += C;
        }
    }

    function _stockValue(address who) internal view returns (uint256) {
        // USDC-equivalent at NAV, 6dp
        return nvda.balanceOf(who) * uint256(nvdaFeed.answer()) / 1e10 + aapl.balanceOf(who)
            * uint256(aaplFeed.answer()) / 1e10;
    }

    function _assertAccounting() internal view {
        assertEq(
            circles.totalUsdcHeld() + circles.totalClaimable(address(usdc)),
            usdc.balanceOf(address(circles)),
            "usdc ledger != balance"
        );
        uint256 sumCircles;
        for (uint256 id = 1; id <= circles.circleCount(); id++) {
            sumCircles += circles.getCircle(id).usdcHeld;
        }
        assertEq(sumCircles, circles.totalUsdcHeld(), "sum circle usdc != total");
        assertEq(
            circles.totalStockHeld(0) + circles.totalClaimable(address(nvda)), nvda.balanceOf(address(circles)), "nvda"
        );
        assertEq(
            circles.totalStockHeld(1) + circles.totalClaimable(address(aapl)), aapl.balanceOf(address(circles)), "aapl"
        );
    }

    // ------------------------------------------------------------------ create / join

    function test_create_validations() public {
        vm.startPrank(alice);
        KoloCircles.CreateParams memory p = _params(3, 1);

        p.period = 5 days;
        vm.expectRevert(KoloCircles.BadParams.selector);
        circles.createCircle(p);

        p = _params(3, 1);
        p.contribution = 0.5e6;
        vm.expectRevert(KoloCircles.BadParams.selector);
        circles.createCircle(p);

        p = _params(1, 1);
        vm.expectRevert(KoloCircles.BadParams.selector);
        circles.createCircle(p);

        p = _params(21, 1);
        vm.expectRevert(KoloCircles.BadParams.selector);
        circles.createCircle(p);

        // 6 members * $5 * (1 + 1 deposit round) = $60 > $50 per-circle cap
        p = _params(6, 1);
        vm.expectRevert(KoloBase.CapExceeded.selector);
        circles.createCircle(p);
        vm.stopPrank();
    }

    function test_create_nameRules() public {
        KoloCircles.CreateParams memory p = _params(3, 1);
        p.name = "";
        vm.prank(alice);
        vm.expectRevert(KoloCircles.BadParams.selector);
        circles.createCircle(p);
        p.name = "0123456789012345678901234567890123456789012345678"; // 49 bytes
        vm.prank(alice);
        vm.expectRevert(KoloCircles.BadParams.selector);
        circles.createCircle(p);
        p.name = "Office ajo";
        vm.prank(alice);
        uint256 id = circles.createCircle(p);
        assertEq(circles.circleName(id), "Office ajo");
    }

    function test_globalCap_enforcedOnJoin() public {
        // each member reserves $5 * (1 + 1 deposit round) = $10 as they join; $2,000 / $10 = 200 joins
        usdc.mint(alice, 1_000e6);
        for (uint256 i; i < 200; i++) {
            vm.prank(alice);
            circles.createCircle(_params(5, 1)); // organizer joins: reserves $10
        }
        assertEq(circles.totalCommitted(), 2_000e6);
        vm.prank(bob);
        vm.expectRevert(KoloBase.CapExceeded.selector);
        circles.join(1);
        // an empty circle can still be created; it reserves nothing until people join
        KoloCircles.CreateParams memory p = _params(5, 1);
        p.organizerJoins = false;
        vm.prank(bob);
        circles.createCircle(p);
    }

    function test_join_pullsDepositAndTracksMembers() public {
        vm.prank(alice);
        uint256 id = circles.createCircle(_params(3, 1));
        assertEq(usdc.balanceOf(address(circles)), C, "organizer deposit");
        vm.prank(bob);
        circles.join(id);
        assertEq(circles.getMember(id, bob).deposit, C);
        assertEq(circles.getCircle(id).usdcHeld, 2 * C);
        address[] memory order = circles.getPayoutOrder(id);
        assertEq(order.length, 2);
        assertEq(order[1], bob);

        vm.prank(bob);
        vm.expectRevert(KoloCircles.AlreadyMember.selector);
        circles.join(id);

        vm.prank(carol);
        circles.join(id);
        vm.prank(dave);
        vm.expectRevert(KoloCircles.CircleFull.selector);
        circles.join(id);
        _assertAccounting();
    }

    function test_leave_refundsBeforeStart() public {
        vm.prank(alice);
        uint256 id = circles.createCircle(_params(3, 1));
        vm.prank(bob);
        circles.join(id);
        uint256 before = usdc.balanceOf(bob);
        vm.prank(bob);
        circles.leave(id);
        assertEq(usdc.balanceOf(bob), before + C);
        assertFalse(circles.getMember(id, bob).isMember);
        assertEq(circles.getPayoutOrder(id).length, 1);
        _assertAccounting();
    }

    function test_setPayoutOrder() public {
        vm.prank(alice);
        uint256 id = circles.createCircle(_params(3, 1));
        vm.prank(bob);
        circles.join(id);
        vm.prank(carol);
        circles.join(id);

        address[] memory order = new address[](3);
        (order[0], order[1], order[2]) = (carol, alice, bob);

        vm.prank(bob);
        vm.expectRevert(KoloCircles.NotOrganizer.selector);
        circles.setPayoutOrder(id, order);

        address[] memory bad = new address[](3);
        (bad[0], bad[1], bad[2]) = (carol, carol, bob);
        vm.prank(alice);
        vm.expectRevert(KoloCircles.BadPayoutOrder.selector);
        circles.setPayoutOrder(id, bad);

        address[] memory outsider = new address[](3);
        (outsider[0], outsider[1], outsider[2]) = (carol, dave, bob);
        vm.prank(alice);
        vm.expectRevert(KoloCircles.BadPayoutOrder.selector);
        circles.setPayoutOrder(id, outsider);

        vm.prank(alice);
        circles.setPayoutOrder(id, order);
        assertEq(circles.getPayoutOrder(id)[0], carol);

        vm.prank(alice);
        circles.start(id, MONDAY);
        vm.prank(alice);
        vm.expectRevert(KoloCircles.WrongStatus.selector);
        circles.setPayoutOrder(id, order);
    }

    // ------------------------------------------------------------------ start / deadlines

    function test_start_deadlineMustBeMonToWed() public {
        vm.prank(alice);
        uint256 id = circles.createCircle(_params(3, 1));
        vm.prank(bob);
        circles.join(id);

        vm.startPrank(alice);
        // Fri, Sat, Sun rejected
        for (uint256 d = 1; d <= 3; d++) {
            vm.expectRevert(KoloCircles.BadDeadline.selector);
            circles.start(id, uint40(T0 + d * 1 days));
        }
        // too soon (< 1 day away)
        vm.expectRevert(KoloCircles.BadDeadline.selector);
        circles.start(id, uint40(T0 + 12 hours));
        // too far (> period + 7 days)
        vm.expectRevert(KoloCircles.BadDeadline.selector);
        circles.start(id, uint40(MONDAY + 14 days));

        circles.start(id, MONDAY);
        vm.stopPrank();

        // every deadline lands on a Monday because the period is a whole number of weeks
        for (uint8 r; r < 2; r++) {
            uint256 dl = circles.deadline(id, r);
            assertEq(((dl / 1 days) + 4) % 7, 1, "monday");
        }
    }

    function test_start_needsTwoMembers() public {
        vm.prank(alice);
        uint256 id = circles.createCircle(_params(3, 1));
        vm.prank(alice);
        vm.expectRevert(KoloCircles.BadParams.selector);
        circles.start(id, MONDAY);
    }

    function test_start_releasesUnusedCapacity() public {
        vm.prank(alice);
        uint256 id = circles.createCircle(_params(5, 1)); // commits $50
        vm.prank(bob);
        circles.join(id);
        vm.prank(alice);
        circles.start(id, MONDAY); // 2 members -> $20
        assertEq(circles.totalCommitted(), 20e6);
    }

    // ------------------------------------------------------------------ contributions

    function test_contribute_rules() public {
        uint256 id = _threeMemberCircle(1);
        // round 1 is not open until round 0's deadline
        vm.prank(alice);
        vm.expectRevert(KoloCircles.RoundNotOpen.selector);
        circles.contribute(id, 1);

        _pay(id, 0, alice);
        vm.prank(alice);
        vm.expectRevert(KoloCircles.AlreadyPaid.selector);
        circles.contribute(id, 0);

        vm.prank(dave);
        vm.expectRevert(KoloCircles.NotMember.selector);
        circles.contribute(id, 0);

        vm.warp(MONDAY);
        _pay(id, 1, alice); // round 1 opens at round 0's deadline
        assertTrue(circles.hasPaid(id, 1, alice));
        _assertAccounting();
    }

    // ------------------------------------------------------------------ happy path

    function test_happyPath_fullRotation() public {
        uint256 id = _threeMemberCircle(1);
        address[3] memory order = [alice, bob, carol];
        for (uint8 r; r < 3; r++) {
            if (r > 0) vm.warp(circles.deadline(id, r - 1) + circles.GRACE_PERIOD());
            _payAll(id, r);
            uint256 beforeValue = _stockValue(order[r]);
            _execute(id, r);
            // recipient received ~3 contributions in stock (minus 0.3% mock slippage)
            assertApproxEqRel(_stockValue(order[r]) - beforeValue, 3 * C, 0.004e18, "payout value");
            _finalize(id, r);
            _assertAccounting();
        }
        assertEq(circles.getRound(id, 2).pending, 0);

        vm.expectRevert(KoloCircles.TooEarly.selector);
        circles.closeCircle(id);
        vm.warp(circles.deadline(id, 2) + circles.GRACE_PERIOD() + circles.CLOSE_DELAY());
        uint256 aliceBefore = usdc.balanceOf(alice);
        circles.closeCircle(id); // permissionless
        assertEq(usdc.balanceOf(alice), aliceBefore + C, "deposit refunded");
        assertEq(uint8(circles.getCircle(id).status), uint8(KoloCircles.Status.CLOSED));
        assertEq(usdc.balanceOf(address(circles)), 0);
        assertEq(nvda.balanceOf(address(circles)), 0);
        assertEq(aapl.balanceOf(address(circles)), 0);
        assertEq(circles.totalCommitted(), 0);
        _assertAccounting();
    }

    // ------------------------------------------------------------------ execution guards

    function test_execute_guards() public {
        uint256 id = _threeMemberCircle(1);
        _payAll(id, 0);
        uint256[] memory m = _minOuts(3 * C);

        vm.prank(executor);
        vm.expectRevert(KoloCircles.TooEarly.selector);
        circles.executeRound(id, 0, m);

        _warpTo(MONDAY);
        vm.prank(executor);
        vm.expectRevert(KoloCircles.WrongRound.selector);
        circles.executeRound(id, 1, m);

        // permissionless only after the 6h executor window
        vm.prank(stranger);
        vm.expectRevert(KoloBase.NotExecutor.selector);
        circles.executeRound(id, 0, m);
        _warpTo(MONDAY + 6 hours);
        vm.prank(stranger);
        circles.executeRound(id, 0, m);

        vm.prank(executor);
        vm.expectRevert(KoloCircles.WrongRound.selector);
        circles.executeRound(id, 0, m);

        // round 1 cannot execute before round 0 is finalized
        _warpTo(circles.deadline(id, 1));
        uint256[] memory mo3 = _minOuts(0);
        vm.prank(executor);
        vm.expectRevert(KoloCircles.PreviousRoundNotFinalized.selector);
        circles.executeRound(id, 1, mo3);
    }

    function test_execute_waitsOnStaleFeed_thenSucceeds() public {
        uint256 id = _threeMemberCircle(1);
        _payAll(id, 0);
        vm.warp(MONDAY + 2 days); // feeds last updated at T0 -> 6 days stale
        uint256[] memory m = _minOuts(3 * C);
        vm.prank(executor);
        vm.expectRevert(abi.encodeWithSelector(KoloBase.StalePrice.selector, address(nvda), T0));
        circles.executeRound(id, 0, m);

        _refreshFeeds();
        vm.prank(executor);
        circles.executeRound(id, 0, m);
        assertTrue(circles.getRound(id, 0).executed);
    }

    function test_execute_waitsOnOraclePause() public {
        uint256 id = _threeMemberCircle(1);
        _payAll(id, 0);
        _warpTo(MONDAY);
        registry.setPaused(address(aapl), true);
        uint256[] memory m = _minOuts(3 * C);
        vm.prank(executor);
        vm.expectRevert(abi.encodeWithSelector(KoloBase.OraclePaused.selector, address(aapl)));
        circles.executeRound(id, 0, m);
    }

    function test_execute_zeroPotNeedsNoOracle() public {
        uint256 id = _threeMemberCircle(1);
        vm.warp(MONDAY + 3 days); // stale feeds, nobody paid
        vm.prank(executor);
        circles.executeRound(id, 0, new uint256[](2));
        assertTrue(circles.getRound(id, 0).executed);
    }

    // ------------------------------------------------------------------ missed payments

    function test_missed_depositCoversAfterGrace() public {
        uint256 id = _threeMemberCircle(1);
        _pay(id, 0, alice);
        _pay(id, 0, bob);
        _execute(id, 0); // pot = 2 contributions

        // late payment window: carol not marked missed during the 48h grace
        uint256[] memory mo4 = _minOuts(C);
        vm.prank(executor);
        vm.expectRevert(KoloCircles.TooEarly.selector);
        circles.finalizeRound(id, 0, mo4);

        uint256 aliceValueBefore = _stockValue(alice);
        _finalize(id, 0); // carol's deposit covers round 0, sent to alice
        KoloCircles.Member memory m = circles.getMember(id, carol);
        assertEq(m.missed, 1, "missed counter");
        assertEq(m.owed, 0, "deposit covered it");
        assertEq(m.deposit, 0);
        assertTrue(circles.hasPaid(id, 0, carol));
        assertApproxEqRel(_stockValue(alice) - aliceValueBefore, C, 0.004e18);
        _assertAccounting();
    }

    function test_latePaymentWithinGrace_isNotMissed() public {
        uint256 id = _threeMemberCircle(1);
        _pay(id, 0, alice);
        _pay(id, 0, bob);
        _execute(id, 0);
        vm.warp(MONDAY + 1 days);
        _pay(id, 0, carol); // late but inside grace
        _finalize(id, 0); // settles carol's late contribution to alice
        KoloCircles.Member memory m = circles.getMember(id, carol);
        assertEq(m.missed, 0);
        assertEq(m.deposit, C, "deposit untouched");
        assertEq(circles.getRound(id, 0).pending, 0);
        _assertAccounting();
    }

    function test_defaultBeforePayout_heldThenReleasedOnCatchUp() public {
        uint256 id = _threeMemberCircle(1);
        // carol misses rounds 0 and 1: her deposit covers round 0, then she owes round 1
        for (uint8 r; r < 2; r++) {
            _pay(id, r, alice);
            _pay(id, r, bob);
            _execute(id, r);
            _finalize(id, r);
        }
        assertEq(circles.getMember(id, carol).owed, 1);
        assertEq(circles.getMember(id, carol).deposit, 0);

        // round 2 is carol's: she is behind, so her payout is bought and held
        _payAll(id, 2);
        _execute(id, 2);
        assertEq(nvda.balanceOf(carol), 0);
        assertGt(circles.heldOf(id, carol, 0), 0);
        assertGt(circles.heldOf(id, carol, 1), 0);
        _assertAccounting();

        // carol catches up round 1 -> held payout released in the same tx
        uint256 held0 = circles.heldOf(id, carol, 0);
        _pay(id, 1, carol);
        assertEq(circles.getMember(id, carol).owed, 0);
        assertEq(nvda.balanceOf(carol), held0);
        assertEq(circles.heldOf(id, carol, 0), 0);

        // her catch-up USDC belongs to round 1's recipient (bob): settled by the executor
        uint256 bobBefore = _stockValue(bob);
        vm.warp(block.timestamp + 1);
        _refreshFeeds();
        uint256[] memory mo5 = _minOuts(C);
        vm.prank(executor);
        circles.settleRound(id, 1, mo5);
        assertApproxEqRel(_stockValue(bob) - bobBefore, C, 0.004e18);
        assertEq(circles.getMember(id, carol).missed, 2, "missed history kept");
        _assertAccounting();
    }

    function test_defaultAfterPayout_depositThenOwed() public {
        uint256 id = _threeMemberCircle(1);
        _payAll(id, 0);
        _execute(id, 0); // alice paid out
        _finalize(id, 0);
        // alice stops paying: her deposit covers round 1, then she owes round 2
        for (uint8 r = 1; r < 3; r++) {
            _pay(id, r, bob);
            _pay(id, r, carol);
            _execute(id, r);
            _finalize(id, r);
        }
        KoloCircles.Member memory a = circles.getMember(id, alice);
        assertEq(a.missed, 2);
        assertEq(a.owed, 1);
        assertEq(a.deposit, 0);
        vm.warp(circles.deadline(id, 2) + circles.GRACE_PERIOD() + circles.CLOSE_DELAY());
        circles.closeCircle(id);
        assertEq(usdc.balanceOf(address(circles)), 0);
        _assertAccounting();
    }

    function test_defaultAfterPayout_depositCovers() public {
        uint256 id = _threeMemberCircle(1);
        _payAll(id, 0);
        _execute(id, 0);
        _finalize(id, 0);
        // alice skips round 1: her deposit covers it
        _pay(id, 1, bob);
        _pay(id, 1, carol);
        _execute(id, 1);
        uint256 bobBefore = _stockValue(bob);
        _finalize(id, 1);
        assertApproxEqRel(_stockValue(bob) - bobBefore, C, 0.004e18, "bob got alice's deposit");
        assertEq(circles.getMember(id, alice).owed, 0);
        assertEq(circles.getMember(id, alice).missed, 1);
    }

    function test_endRedistribution_toCompliantMembers() public {
        uint256 id = _threeMemberCircle(1);
        // carol (round 2 recipient) misses rounds 0 and 1 and never catches up
        for (uint8 r; r < 2; r++) {
            _pay(id, r, alice);
            _pay(id, r, bob);
            _execute(id, r);
            _finalize(id, r);
        }
        _payAll(id, 2);
        _execute(id, 2); // held for carol
        _finalize(id, 2);
        uint256 held0 = circles.heldOf(id, carol, 0);
        uint256 held1 = circles.heldOf(id, carol, 1);
        assertGt(held0, 0);

        uint256 aliceN = nvda.balanceOf(alice);
        uint256 bobN = nvda.balanceOf(bob);
        vm.warp(circles.deadline(id, 2) + circles.GRACE_PERIOD() + circles.CLOSE_DELAY());
        circles.closeCircle(id);
        // split equally between alice and bob (dust to the last one)
        assertEq(nvda.balanceOf(alice) - aliceN, held0 / 2);
        assertEq(nvda.balanceOf(bob) - bobN, held0 - held0 / 2);
        assertEq(nvda.balanceOf(carol), 0);
        assertEq(aapl.balanceOf(address(circles)), 0);
        assertEq(held1 > 0, true);
        _assertAccounting();
    }

    function test_close_requiresSettledPending() public {
        uint256 id = _threeMemberCircle(1);
        for (uint8 r; r < 2; r++) {
            _pay(id, r, alice);
            _pay(id, r, bob);
            _execute(id, r);
            _finalize(id, r);
        }
        _payAll(id, 2);
        _execute(id, 2);
        _finalize(id, 2);
        vm.warp(circles.deadline(id, 2) + circles.GRACE_PERIOD() + 1 days);
        _pay(id, 1, carol); // catch-up after final round, before close
        vm.warp(circles.deadline(id, 2) + circles.GRACE_PERIOD() + circles.CLOSE_DELAY());
        vm.expectRevert(KoloCircles.PendingNotSettled.selector);
        circles.closeCircle(id);
        _refreshFeeds();
        uint256[] memory mo6 = _minOuts(C);
        vm.prank(executor);
        circles.settleRound(id, 1, mo6);
        circles.closeCircle(id);
        _assertAccounting();
    }

    /// Foundry tests do not enforce EIP-170, but mainnet does: a contract over 24,576 bytes cannot be deployed.
    function test_deployable_underCodeSizeLimit() public {
        assertLt(address(circles).code.length, 24_576, "KoloCircles too big to deploy");
        KoloVault v = new KoloVault(_config(), _stocks());
        assertLt(address(v).code.length, 24_576, "KoloVault too big to deploy");
    }

    // ------------------------------------------------------------------ security review regressions

    /// M1: creating circles costs nothing, so it must not reserve global cap space.
    function test_M1_emptyCirclesReserveNothing() public {
        KoloCircles.CreateParams memory p = _params(5, 1);
        p.organizerJoins = false;
        vm.startPrank(stranger);
        for (uint256 i; i < 50; i++) {
            circles.createCircle(p); // 50 x $50 would have blocked the $2,000 global cap
        }
        vm.stopPrank();
        assertEq(circles.totalCommitted(), 0);
        _threeMemberCircle(1); // real users can still create and join
        assertEq(circles.totalCommitted(), 3 * 2 * C);
    }

    /// M1: each join reserves (1 + depositRounds) x contribution; leaving releases it.
    function test_M1_capReservedPerJoinAndReleasedOnLeave() public {
        vm.prank(alice);
        uint256 id = circles.createCircle(_params(5, 1));
        assertEq(circles.totalCommitted(), 2 * C, "organizer joined");
        vm.prank(bob);
        circles.join(id);
        assertEq(circles.totalCommitted(), 4 * C);
        vm.prank(bob);
        circles.leave(id);
        assertEq(circles.totalCommitted(), 2 * C);
        _assertAccounting();
    }

    /// M1 / L4: joining always puts a deposit down.
    function test_M1_depositRequired() public {
        vm.prank(alice);
        vm.expectRevert(KoloCircles.BadParams.selector);
        circles.createCircle(_params(3, 0));
    }

    /// M1: an unstarted circle can be cleared by anyone after OPEN_TIMEOUT, refunding deposits.
    function test_M1_anyoneCanCancelStaleOpenCircle() public {
        vm.prank(alice);
        uint256 id = circles.createCircle(_params(3, 1));
        vm.prank(bob);
        circles.join(id);
        uint256 bobBefore = usdc.balanceOf(bob);
        uint256 timeout = circles.OPEN_TIMEOUT();

        vm.prank(stranger);
        vm.expectRevert(KoloCircles.NotOrganizer.selector);
        circles.cancel(id);

        vm.warp(block.timestamp + timeout);
        vm.prank(stranger);
        circles.cancel(id);
        assertEq(usdc.balanceOf(bob) - bobBefore, C, "deposit refunded");
        assertEq(circles.totalCommitted(), 0);
        _assertAccounting();
    }

    /// M2: a basket stock that can never be bought again must not trap pots and deposits forever.
    function test_M2_abandonWhenBasketCannotBeBought() public {
        uint256 id = _threeMemberCircle(1);
        _payAll(id, 0);
        registry.setPaused(address(aapl), true); // never lifted
        _warpTo(MONDAY);
        uint256[] memory m = _minOuts(3 * C);
        vm.prank(executor);
        vm.expectRevert(abi.encodeWithSelector(KoloBase.OraclePaused.selector, address(aapl)));
        circles.executeRound(id, 0, m);

        uint256 stuckAt = MONDAY + circles.GRACE_PERIOD() + circles.ABANDON_DELAY();
        // not yet: the executor keeps trying for ABANDON_DELAY after the grace period
        _warpTo(stuckAt - 1);
        vm.expectRevert(KoloCircles.NotStuck.selector);
        circles.abandonCircle(id);

        _warpTo(stuckAt);
        uint256 aliceBefore = usdc.balanceOf(alice);
        uint256 bobBefore = usdc.balanceOf(bob);
        vm.prank(stranger);
        circles.abandonCircle(id);
        // round 0 pot to its recipient (alice) in USDC, plus her deposit; bob gets his deposit back
        assertEq(usdc.balanceOf(alice) - aliceBefore, 3 * C + C);
        assertEq(usdc.balanceOf(bob) - bobBefore, C);
        assertEq(uint256(circles.getCircle(id).status), uint256(KoloCircles.Status.ABANDONED));
        assertEq(usdc.balanceOf(address(circles)), 0);
        assertEq(circles.totalCommitted(), 0);
        _assertAccounting();
    }

    /// M2: a late catch-up payment on an old round must not make a healthy circle abandonable on the spot.
    function test_M2_latePaymentDoesNotEnableAbandon() public {
        uint256 id = _threeMemberCircle(1);
        _payAll(id, 0);
        _execute(id, 0);
        _finalize(id, 0);
        // carol misses rounds 1 and 2 (deposit covers 1, she owes 2)
        _pay(id, 1, alice);
        _pay(id, 1, bob);
        _execute(id, 1);
        _finalize(id, 1);
        _pay(id, 2, alice);
        _pay(id, 2, bob);
        _execute(id, 2);
        _finalize(id, 2);
        assertEq(circles.getMember(id, carol).owed, 1);
        // weeks later carol catches up round 2: pending on an old, finalized round
        _warpTo(circles.deadline(id, 2) + circles.GRACE_PERIOD() + circles.ABANDON_DELAY() + 1 days);
        _pay(id, 2, carol);
        vm.expectRevert(KoloCircles.NotStuck.selector);
        circles.abandonCircle(id);
    }

    /// L1: deadlines are Mon-Wed so the finalize 48h later never lands on a weekend.
    function test_L1_thursdayDeadlineRejected() public {
        vm.prank(alice);
        uint256 id = circles.createCircle(_params(3, 1));
        vm.prank(bob);
        circles.join(id);
        vm.prank(alice);
        vm.expectRevert(KoloCircles.BadDeadline.selector);
        circles.start(id, uint40(T0 + 7 days)); // the following Thursday
    }

    // ------------------------------------------------------------------ pause / safety

    function test_pause_blocksOnlyNewCirclesAndJoins() public {
        uint256 id = _threeMemberCircle(1);
        vm.prank(alice);
        uint256 open = circles.createCircle(_params(3, 1));

        vm.prank(owner);
        circles.setPaused(true);

        vm.prank(bob);
        vm.expectRevert(KoloBase.IsPaused.selector);
        circles.createCircle(_params(3, 1));
        vm.prank(bob);
        vm.expectRevert(KoloBase.IsPaused.selector);
        circles.join(open);

        // existing obligations, payouts and refunds keep working
        vm.prank(alice);
        circles.leave(open);
        _payAll(id, 0);
        _execute(id, 0);
        _finalize(id, 0);
        _assertAccounting();
    }

    function test_blockedRecipient_payoutCreditedThenClaimed() public {
        uint256 id = _threeMemberCircle(1);
        _payAll(id, 0);
        nvda.setBlocked(alice, true);
        _execute(id, 0); // does not revert: alice's NVDA is credited
        uint256 owedN = circles.claimable(alice, address(nvda));
        assertGt(owedN, 0);
        assertGt(aapl.balanceOf(alice), 0, "unblocked asset still pushed");
        _assertAccounting();

        nvda.setBlocked(alice, false);
        vm.prank(alice);
        circles.claim(address(nvda));
        assertEq(nvda.balanceOf(alice), owedN);
        assertEq(circles.claimable(alice, address(nvda)), 0);
        _assertAccounting();
    }

    function test_cancel_refundsEveryone() public {
        vm.prank(alice);
        uint256 id = circles.createCircle(_params(3, 1));
        vm.prank(bob);
        circles.join(id);
        uint256 b = usdc.balanceOf(bob);
        vm.prank(bob);
        vm.expectRevert(KoloCircles.NotOrganizer.selector);
        circles.cancel(id);
        vm.prank(alice);
        circles.cancel(id);
        assertEq(usdc.balanceOf(bob), b + C);
        assertEq(usdc.balanceOf(address(circles)), 0);
        assertEq(circles.totalCommitted(), 0);
        _assertAccounting();
    }

    function test_noAdminCanMoveFunds() public {
        uint256 id = _threeMemberCircle(1);
        _payAll(id, 0);
        // the owner has no function that moves funds; executor can only trigger payouts to the scheduled recipient
        _execute(id, 0);
        assertEq(usdc.balanceOf(owner), 0);
        assertEq(nvda.balanceOf(executor), 0);
        assertGt(nvda.balanceOf(alice), 0);
    }
}
