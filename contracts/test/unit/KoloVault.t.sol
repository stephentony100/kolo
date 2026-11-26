// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {KoloTestBase} from "../utils/KoloTestBase.sol";
import {KoloBase} from "../../src/KoloBase.sol";
import {KoloVault} from "../../src/KoloVault.sol";

contract KoloVaultTest is KoloTestBase {
    KoloVault internal vault;

    function setUp() public override {
        super.setUp();
        vault = new KoloVault(_config(), _stocks());
    }

    function _goal(address who, uint40 unlock) internal returns (uint256 id) {
        vm.prank(who);
        id = vault.createGoal(_u8(0, 1), _u16(5_000, 5_000), 1e8, unlock);
    }

    function _mins(uint256 amt) internal view returns (uint256[] memory) {
        uint256 p0 = amt / 2;
        return _u256(_fill(p0, nvdaFeed), _fill(amt - p0, aaplFeed));
    }

    function _deposit(address who, uint256 id, uint256 amt) internal {
        vm.startPrank(who);
        usdc.approve(address(vault), amt); // exact approval, as the web app does
        uint256[] memory mo1 = _mins(amt);
        vault.deposit(id, amt, mo1);
        vm.stopPrank();
    }

    function _assertAccounting() internal view {
        assertEq(vault.totalStockHeld(0), nvda.balanceOf(address(vault)), "nvda ledger");
        assertEq(vault.totalStockHeld(1), aapl.balanceOf(address(vault)), "aapl ledger");
        assertEq(usdc.balanceOf(address(vault)), 0, "vault never holds USDC");
    }

    function test_createGoal_validations() public {
        vm.startPrank(alice);
        vm.expectRevert(KoloBase.BadBasket.selector);
        vault.createGoal(_u8(0, 1), _u16(5_000, 4_000), 0, 0);
        vm.expectRevert(KoloVault.BadUnlock.selector);
        vault.createGoal(_u8(0), _u16(10_000), 0, uint40(block.timestamp)); // must be in the future
        vm.expectRevert(KoloVault.BadUnlock.selector);
        vault.createGoal(_u8(0), _u16(10_000), 0, uint40(block.timestamp + 5 * 365 days + 1));
        uint256 id = vault.createGoal(_u8(0), _u16(10_000), 1e8, 0);
        vm.stopPrank();
        assertEq(vault.getGoal(id).owner, alice);
    }

    function test_deposit_creditsGoal() public {
        uint256 id = _goal(alice, 0);
        _deposit(alice, id, 20e6);
        uint256[] memory b = vault.balances(id);
        assertEq(b[0], _fill(10e6, nvdaFeed));
        assertEq(b[1], _fill(10e6, aaplFeed));
        assertEq(vault.getGoal(id).usdcIn, 20e6);
        assertEq(usdc.allowance(alice, address(vault)), 0, "exact approval consumed");
        _assertAccounting();
    }

    /// Aero's fee hook reverts ("IG") when a swap runs short of gas, and wallets' own estimates land just under
    /// what a mined swap needs. The floor makes any successful estimate include enough gas for every leg.
    function test_deposit_requiresSwapGasFloor() public {
        uint256 id = _goal(alice, 0);
        vm.startPrank(alice);
        usdc.approve(address(vault), 20e6);
        uint256[] memory mo = _mins(20e6);
        uint256 floor = vault.SWAP_GAS_FLOOR();
        vm.expectRevert(KoloBase.InsufficientSwapGas.selector);
        vault.deposit{gas: floor}(id, 20e6, mo); // under a floor once overhead is spent
        vault.deposit{gas: 2 * floor + 400_000}(id, 20e6, mo);
        vm.stopPrank();
        assertEq(vault.getGoal(id).usdcIn, 20e6);
    }

    function test_deposit_onlyOwner() public {
        uint256 id = _goal(alice, 0);
        vm.startPrank(bob);
        usdc.approve(address(vault), 10e6);
        uint256[] memory mo2 = _mins(10e6);
        vm.expectRevert(KoloVault.NotGoalOwner.selector);
        vault.deposit(id, 10e6, mo2);
        vm.stopPrank();
    }

    function test_deposit_caps() public {
        uint256 id = _goal(alice, 0);
        _deposit(alice, id, 50e6);
        vm.startPrank(alice);
        usdc.approve(address(vault), 1e6);
        uint256[] memory mo3 = _mins(1e6);
        vm.expectRevert(KoloBase.CapExceeded.selector);
        vault.deposit(id, 1e6, mo3);
        vm.stopPrank();
    }

    function test_deposit_globalCap() public {
        vm.prank(owner);
        vault.lowerCaps(50e6, 60e6);
        uint256 a = _goal(alice, 0);
        uint256 b = _goal(bob, 0);
        _deposit(alice, a, 50e6);
        vm.startPrank(bob);
        usdc.approve(address(vault), 11e6);
        uint256[] memory mo4 = _mins(11e6);
        vm.expectRevert(KoloBase.CapExceeded.selector);
        vault.deposit(b, 11e6, mo4);
        vm.stopPrank();
    }

    function test_withdraw_lockedUntilUnlock() public {
        uint40 unlock = uint40(block.timestamp + 30 days);
        uint256 id = _goal(alice, unlock);
        _deposit(alice, id, 10e6);
        vm.prank(alice);
        vm.expectRevert(KoloVault.Locked.selector);
        vault.withdraw(id);

        vm.warp(unlock);
        uint256[] memory b = vault.balances(id);
        vm.prank(alice);
        vault.withdraw(id);
        assertEq(nvda.balanceOf(alice), b[0]);
        assertEq(aapl.balanceOf(alice), b[1]);
        assertTrue(vault.getGoal(id).closed);
        assertEq(vault.totalUsdcIn(), 0);
        _assertAccounting();
    }

    function test_withdraw_onlyOwner_andWorksWhilePaused() public {
        uint256 id = _goal(alice, 0);
        _deposit(alice, id, 10e6);
        vm.prank(bob);
        vm.expectRevert(KoloVault.NotGoalOwner.selector);
        vault.withdraw(id);
        vm.prank(owner);
        vault.setPaused(true);
        vm.prank(alice);
        vault.withdraw(id);
        _assertAccounting();
    }

    function test_pause_blocksNewMoney() public {
        uint256 id = _goal(alice, 0);
        vm.prank(owner);
        vault.setPaused(true);
        vm.startPrank(alice);
        vm.expectRevert(KoloBase.IsPaused.selector);
        vault.createGoal(_u8(0), _u16(10_000), 0, 0);
        usdc.approve(address(vault), 10e6);
        uint256[] memory mo5 = _mins(10e6);
        vm.expectRevert(KoloBase.IsPaused.selector);
        vault.deposit(id, 10e6, mo5);
        vm.stopPrank();
    }

    function test_sharesUI_appliesMultiplier() public {
        uint256 id = _goal(alice, 0);
        _deposit(alice, id, 20e6);
        uint256 raw = vault.balances(id)[0];
        nvda.setMultiplier(1.02e18); // dividend reinvested
        assertEq(vault.sharesUI(id)[0], raw * 102 / 100);
    }

    // ------------------------------------------------------------------ autosave

    function _setAutosave(uint256 id, uint96 amount, uint32 period) internal {
        vm.startPrank(alice);
        usdc.approve(address(vault), uint256(amount) * 4); // bounded: cap x 4 periods
        vault.setAutosave(id, amount, period, uint40(block.timestamp));
        vm.stopPrank();
    }

    function test_autosave_executorPullsCappedAmountOncePerPeriod() public {
        uint256 id = _goal(alice, 0);
        _setAutosave(id, 5e6, 7 days);
        uint256[] memory m = _mins(5e6);

        vm.prank(stranger);
        vm.expectRevert(KoloBase.NotExecutor.selector);
        vault.autosaveDeposit(id, m);

        vm.prank(executor);
        vault.autosaveDeposit(id, m);
        assertEq(vault.getGoal(id).usdcIn, 5e6);

        // not due again until a full period has passed
        vm.prank(executor);
        vm.expectRevert(KoloVault.AutosaveNotDue.selector);
        vault.autosaveDeposit(id, m);

        vm.warp(block.timestamp + 7 days);
        _refreshFeeds();
        vm.prank(executor);
        vault.autosaveDeposit(id, m);
        assertEq(vault.getGoal(id).usdcIn, 10e6);
        _assertAccounting();
    }

    /// L2: editing an autosave right after a pull must not allow a second pull in the same period.
    function test_L2_editingAutosaveKeepsNextDue() public {
        uint256 id = _goal(alice, 0);
        _setAutosave(id, 5e6, 7 days);
        uint256[] memory m = _mins(5e6);
        vm.prank(executor);
        vault.autosaveDeposit(id, m);
        _setAutosave(id, 5e6, 7 days); // the owner edits it ("Change" in the app)
        vm.prank(executor);
        vm.expectRevert(KoloVault.AutosaveNotDue.selector);
        vault.autosaveDeposit(id, m);
    }

    function test_autosave_noBurstAfterLongGap() public {
        uint256 id = _goal(alice, 0);
        _setAutosave(id, 5e6, 7 days);
        vm.warp(block.timestamp + 30 days); // executor was down for 4 periods
        _refreshFeeds();
        uint256[] memory m = _mins(5e6);
        vm.prank(executor);
        vault.autosaveDeposit(id, m);
        vm.prank(executor);
        vm.expectRevert(KoloVault.AutosaveNotDue.selector);
        vault.autosaveDeposit(id, m);
    }

    function test_autosave_userCanPauseResumeCancel() public {
        uint256 id = _goal(alice, 0);
        _setAutosave(id, 5e6, 7 days);
        uint256[] memory m = _mins(5e6);

        vm.prank(alice);
        vault.pauseAutosave(id);
        vm.prank(executor);
        vm.expectRevert(KoloVault.AutosaveInactive.selector);
        vault.autosaveDeposit(id, m);

        vm.prank(alice);
        vault.resumeAutosave(id);
        vm.prank(executor);
        vault.autosaveDeposit(id, m);

        vm.prank(alice);
        vault.cancelAutosave(id);
        vm.warp(block.timestamp + 7 days);
        _refreshFeeds();
        vm.prank(executor);
        vm.expectRevert(KoloVault.AutosaveInactive.selector);
        vault.autosaveDeposit(id, m);

        vm.prank(bob);
        vm.expectRevert(KoloVault.NotGoalOwner.selector);
        vault.pauseAutosave(id);
    }

    function test_autosave_respectsAllowanceAndStaleness() public {
        uint256 id = _goal(alice, 0);
        _setAutosave(id, 5e6, 7 days);
        vm.prank(alice);
        usdc.approve(address(vault), 0); // user revoked the allowance
        uint256[] memory m = _mins(5e6);
        vm.prank(executor);
        vm.expectRevert();
        vault.autosaveDeposit(id, m);

        vm.prank(alice);
        usdc.approve(address(vault), 5e6);
        vm.warp(block.timestamp + 26 hours); // stale feed: wait
        vm.prank(executor);
        vm.expectRevert(abi.encodeWithSelector(KoloBase.StalePrice.selector, address(nvda), T0));
        vault.autosaveDeposit(id, m);
    }

    function test_autosave_cappedByPerGoalCap() public {
        uint256 id = _goal(alice, 0);
        _deposit(alice, id, 48e6);
        _setAutosave(id, 5e6, 7 days);
        uint256[] memory m = _mins(5e6);
        vm.prank(executor);
        vm.expectRevert(KoloBase.CapExceeded.selector);
        vault.autosaveDeposit(id, m);
    }

    function test_withdraw_cancelsAutosave() public {
        uint256 id = _goal(alice, 0);
        _setAutosave(id, 5e6, 7 days);
        vm.prank(alice);
        vault.withdraw(id);
        assertFalse(vault.getAutosave(id).active);
    }

    function testFuzz_depositWithdraw_conserves(uint96 a, uint96 b) public {
        a = uint96(bound(a, 1e6, 25e6));
        b = uint96(bound(b, 1e6, 25e6));
        uint256 g1 = _goal(alice, 0);
        uint256 g2 = _goal(bob, 0);
        _deposit(alice, g1, a);
        _deposit(bob, g2, b);
        _assertAccounting();
        uint256[] memory b1 = vault.balances(g1);
        vm.prank(alice);
        vault.withdraw(g1);
        assertEq(nvda.balanceOf(alice), b1[0]);
        _assertAccounting();
        assertEq(vault.totalUsdcIn(), b);
    }
}
