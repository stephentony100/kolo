// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, console} from "forge-std/Test.sol";
import {KoloTestBase} from "../utils/KoloTestBase.sol";
import {KoloCircles} from "../../src/KoloCircles.sol";
import {MockUSDC, MockStock, MockFeed} from "../../src/mocks/Mocks.sol";

contract CirclesHandler is Test {
    KoloCircles public circles;
    MockUSDC public usdc;
    MockStock public nvda;
    MockStock public aapl;
    MockFeed public nvdaFeed;
    MockFeed public aaplFeed;
    address public executor;
    address[] public actors;
    uint256[] public ids;
    mapping(bytes32 => uint256) public ok;

    constructor(
        KoloCircles c,
        MockUSDC u,
        MockStock n,
        MockStock a,
        MockFeed nf,
        MockFeed af,
        address exec,
        address[] memory _actors,
        uint256[] memory _ids
    ) {
        (circles, usdc, nvda, aapl, nvdaFeed, aaplFeed, executor) = (c, u, n, a, nf, af, exec);
        actors = _actors;
        ids = _ids;
    }

    function _id(uint256 seed) internal view returns (uint256) {
        return ids[seed % ids.length];
    }

    function _minOuts(uint256 pot) internal view returns (uint256[] memory m) {
        m = new uint256[](2);
        uint256 p0 = pot / 2;
        m[0] = p0 * 1e10 / uint256(nvdaFeed.answer()) * 9_970 / 10_000;
        m[1] = (pot - p0) * 1e10 / uint256(aaplFeed.answer()) * 9_970 / 10_000;
    }

    function _refresh() internal {
        nvdaFeed.set(nvdaFeed.answer(), block.timestamp);
        aaplFeed.set(aaplFeed.answer(), block.timestamp);
    }

    function contribute(uint256 actorSeed, uint256 idSeed, uint8 round) external {
        address a = actors[actorSeed % actors.length];
        vm.prank(a);
        try circles.contribute(_id(idSeed), uint8(round % 4)) {
            ok["contribute"]++;
        } catch {}
    }

    function advance(uint256 secs) external {
        vm.warp(block.timestamp + bound(secs, 1 hours, 4 days));
        _refresh();
    }

    function execute(uint256 idSeed) external {
        uint256 id = _id(idSeed);
        KoloCircles.Circle memory c = circles.getCircle(id);
        if (c.status != KoloCircles.Status.ACTIVE || c.nextRound >= c.rounds) return;
        uint256 pot = circles.getRound(id, c.nextRound).pending;
        uint256[] memory mo = _minOuts(pot);
        vm.prank(executor);
        try circles.executeRound(id, c.nextRound, mo) {
            ok["execute"]++;
        } catch {}
    }

    function finalize(uint256 idSeed) external {
        uint256 id = _id(idSeed);
        KoloCircles.Circle memory c = circles.getCircle(id);
        if (c.nextRound == 0) return;
        uint8 r = c.nextRound - 1;
        if (circles.getRound(id, r).finalized) return;
        uint256 cov;
        address[] memory ms = circles.getMembers(id);
        for (uint256 i; i < ms.length; i++) {
            if (!circles.hasPaid(id, r, ms[i]) && circles.getMember(id, ms[i]).deposit >= c.contribution) {
                cov += c.contribution;
            }
        }
        uint256[] memory mo = _minOuts(circles.getRound(id, r).pending + cov);
        vm.prank(executor);
        try circles.finalizeRound(id, r, mo) {
            ok["finalize"]++;
        } catch {}
    }

    function settle(uint256 idSeed, uint8 round) external {
        uint256 id = _id(idSeed);
        uint8 r = uint8(round % 4);
        uint256 p = circles.getRound(id, r).pending;
        if (p == 0) return;
        uint256[] memory mo = _minOuts(p);
        vm.prank(executor);
        try circles.settleRound(id, r, mo) {
            ok["settle"]++;
        } catch {}
    }

    function close(uint256 idSeed) external {
        try circles.closeCircle(_id(idSeed)) {
            ok["close"]++;
        } catch {}
    }

    function claim(uint256 actorSeed, bool stock) external {
        address a = actors[actorSeed % actors.length];
        vm.prank(a);
        try circles.claim(stock ? address(nvda) : address(usdc)) {} catch {}
    }

    function toggleBlock(uint256 actorSeed, bool blocked) external {
        nvda.setBlocked(actors[actorSeed % actors.length], blocked);
    }

    function idsLength() external view returns (uint256) {
        return ids.length;
    }
}

contract CirclesInvariantTest is KoloTestBase {
    KoloCircles internal circles;
    CirclesHandler internal handler;

    function setUp() public override {
        super.setUp();
        circles = new KoloCircles(_config(), _stocks());
        address[] memory actors = new address[](4);
        (actors[0], actors[1], actors[2], actors[3]) = (alice, bob, carol, dave);
        for (uint256 i; i < 4; i++) {
            vm.prank(actors[i]);
            usdc.approve(address(circles), type(uint256).max);
        }

        uint256[] memory ids = new uint256[](2);
        uint8[] memory idx = _u8(0, 1);
        uint16[] memory w = _u16(5_000, 5_000);
        // circle 1: 4 members, one-round deposit; circle 2: 3 members, two-round deposit
        vm.prank(alice);
        ids[0] = circles.createCircle(KoloCircles.CreateParams(5e6, 7 days, 4, 1, idx, w, true, "Test circle"));
        vm.prank(bob);
        ids[1] = circles.createCircle(KoloCircles.CreateParams(4e6, 7 days, 3, 2, idx, w, true, "Test circle"));
        for (uint256 i = 1; i < 4; i++) {
            vm.prank(actors[i]);
            circles.join(ids[0]);
        }
        vm.prank(carol);
        circles.join(ids[1]);
        vm.prank(dave);
        circles.join(ids[1]);
        vm.prank(alice);
        circles.start(ids[0], uint40(T0 + 4 days));
        vm.prank(bob);
        circles.start(ids[1], uint40(T0 + 5 days));

        handler = new CirclesHandler(circles, usdc, nvda, aapl, nvdaFeed, aaplFeed, executor, actors, ids);
        targetContract(address(handler));
    }

    function invariant_usdcLedgerMatchesBalance() public view {
        assertEq(circles.totalUsdcHeld() + circles.totalClaimable(address(usdc)), usdc.balanceOf(address(circles)));
    }

    function invariant_sumOfCirclesEqualsTotal() public view {
        uint256 sum;
        for (uint256 id = 1; id <= circles.circleCount(); id++) {
            sum += circles.getCircle(id).usdcHeld;
        }
        assertEq(sum, circles.totalUsdcHeld());
    }

    function invariant_stockLedgersMatchBalances() public view {
        assertEq(circles.totalStockHeld(0) + circles.totalClaimable(address(nvda)), nvda.balanceOf(address(circles)));
        assertEq(circles.totalStockHeld(1) + circles.totalClaimable(address(aapl)), aapl.balanceOf(address(circles)));
    }

    function afterInvariant() public view {
        console.log("ok contribute", handler.ok("contribute"));
        console.log("ok execute", handler.ok("execute"));
        console.log("ok finalize", handler.ok("finalize"));
        console.log("ok settle", handler.ok("settle"));
        console.log("ok close", handler.ok("close"));
    }

    function invariant_committedWithinGlobalCap() public view {
        assertLe(circles.totalCommitted(), circles.globalCap());
    }
}
