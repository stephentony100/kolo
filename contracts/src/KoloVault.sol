// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IScaledUIAmountConversion} from "base-std/interfaces/IERC8056.sol";
import {KoloBase} from "./KoloBase.sol";

/// @title KoloVault
/// @notice Personal savings goals in tokenized stocks: Targets ("1 share of NVDA"), Autosave (recurring
///         buys pulled by the executor under a user-set per-period cap) and Locks (no withdrawal before a date).
/// @dev    The vault never holds USDC between transactions; goal balances are tracked per goal and per stock.
///         Outputs only ever go to the goal owner.
contract KoloVault is KoloBase {
    using SafeERC20 for IERC20;

    struct Goal {
        address owner;
        uint40 unlockTime; // 0 = unlocked
        bool closed;
        uint256 usdcIn; // cumulative USDC deposited (cost basis), counted against the caps
        uint256 targetShares; // display target in UI units of the first basket stock; 0 = none
    }

    struct Autosave {
        uint96 amount; // USDC per period (the onchain cap)
        uint32 period;
        uint40 nextDueAt;
        bool active;
    }

    uint256 public constant MAX_LOCK = 5 * 365 days;
    uint256 public constant MIN_AUTOSAVE_PERIOD = 1 days;

    uint256 public goalCount;
    uint256 public totalUsdcIn;
    mapping(uint256 stockIdx => uint256) public totalStockHeld;

    mapping(uint256 id => Goal) internal _goals;
    mapping(uint256 id => uint8[]) internal _basketIdx;
    mapping(uint256 id => uint16[]) internal _basketW;
    mapping(uint256 id => uint256[]) internal _balances; // raw token units, aligned with the basket
    mapping(uint256 id => Autosave) internal _autosave;

    event GoalCreated(
        uint256 indexed id,
        address indexed owner,
        uint8[] stockIdx,
        uint16[] weightsBps,
        uint256 targetShares,
        uint256 unlockTime
    );
    event Deposited(uint256 indexed id, address indexed owner, uint256 usdcIn, uint256[] outs, bool autosave);
    event Withdrawn(uint256 indexed id, address indexed owner, uint256[] amounts);
    event AutosaveSet(uint256 indexed id, uint256 amount, uint256 period, uint256 nextDueAt);
    event AutosavePaused(uint256 indexed id);
    event AutosaveResumed(uint256 indexed id, uint256 nextDueAt);
    event AutosaveCancelled(uint256 indexed id);

    error NotGoalOwner();
    error GoalClosed();
    error BadUnlock();
    error Locked();
    error BadAmount();
    error AutosaveInactive();
    error AutosaveNotDue();

    constructor(Config memory c, StockConfig[] memory stocks_) KoloBase(c, stocks_) {}

    // ---------------------------------------------------------------- goals

    function createGoal(
        uint8[] calldata stockIdx,
        uint16[] calldata weightsBps,
        uint256 targetShares,
        uint40 unlockTime
    ) external returns (uint256 id) {
        _whenNotPaused();
        _validateBasket(stockIdx, weightsBps);
        if (unlockTime != 0 && (unlockTime <= block.timestamp || unlockTime > block.timestamp + MAX_LOCK)) {
            revert BadUnlock();
        }
        id = ++goalCount;
        _goals[id] =
            Goal({owner: msg.sender, unlockTime: unlockTime, closed: false, usdcIn: 0, targetShares: targetShares});
        _basketIdx[id] = stockIdx;
        _basketW[id] = weightsBps;
        _balances[id] = new uint256[](stockIdx.length);
        emit GoalCreated(id, msg.sender, stockIdx, weightsBps, targetShares, unlockTime);
    }

    function deposit(uint256 id, uint256 usdcAmount, uint256[] calldata minOuts) external nonReentrant {
        _whenNotPaused();
        Goal storage g = _goals[id];
        if (msg.sender != g.owner) revert NotGoalOwner();
        _deposit(id, g, usdcAmount, minOuts, false);
    }

    /// @notice Owner withdraws every stock in the goal. Works while paused. Reverts before `unlockTime`.
    function withdraw(uint256 id) external nonReentrant {
        Goal storage g = _goals[id];
        if (msg.sender != g.owner) revert NotGoalOwner();
        if (g.closed) revert GoalClosed();
        if (block.timestamp < g.unlockTime) revert Locked();

        g.closed = true;
        totalUsdcIn -= g.usdcIn;
        delete _autosave[id];

        uint8[] memory idx = _basketIdx[id];
        uint256[] memory amounts = _balances[id];
        for (uint256 i; i < idx.length; i++) {
            if (amounts[i] == 0) continue;
            _balances[id][i] = 0;
            totalStockHeld[idx[i]] -= amounts[i];
            IERC20(_stockToken(idx[i])).safeTransfer(g.owner, amounts[i]);
        }
        emit Withdrawn(id, g.owner, amounts);
    }

    // ---------------------------------------------------------------- autosave

    /// @notice `amount` per `period` is the most the executor can ever pull for this goal. The web app pairs it
    ///         with a bounded USDC approval (amount x N periods); revoking the approval stops autosave too.
    function setAutosave(uint256 id, uint96 amount, uint32 period, uint40 firstDueAt) external {
        Goal storage g = _goals[id];
        if (msg.sender != g.owner) revert NotGoalOwner();
        if (g.closed) revert GoalClosed();
        if (amount == 0 || period < MIN_AUTOSAVE_PERIOD) revert BadAmount();
        uint40 due = firstDueAt < block.timestamp ? uint40(block.timestamp) : firstDueAt;
        // Editing an existing autosave never moves its next pull earlier, so it can't run twice in one period.
        uint40 existing = _autosave[id].nextDueAt;
        if (_autosave[id].amount != 0 && existing > due) due = existing;
        _autosave[id] = Autosave({amount: amount, period: period, nextDueAt: due, active: true});
        emit AutosaveSet(id, amount, period, due);
    }

    function pauseAutosave(uint256 id) external {
        if (msg.sender != _goals[id].owner) revert NotGoalOwner();
        _autosave[id].active = false;
        emit AutosavePaused(id);
    }

    function resumeAutosave(uint256 id) external {
        if (msg.sender != _goals[id].owner) revert NotGoalOwner();
        Autosave storage a = _autosave[id];
        if (a.amount == 0) revert AutosaveInactive();
        a.active = true;
        if (a.nextDueAt < block.timestamp) a.nextDueAt = uint40(block.timestamp);
        emit AutosaveResumed(id, a.nextDueAt);
    }

    function cancelAutosave(uint256 id) external {
        if (msg.sender != _goals[id].owner) revert NotGoalOwner();
        delete _autosave[id];
        emit AutosaveCancelled(id);
    }

    /// @notice Executor-only: pulls exactly the user's per-period amount into the user's own goal.
    function autosaveDeposit(uint256 id, uint256[] calldata minOuts) external nonReentrant {
        _onlyExecutor();
        _whenNotPaused();
        Autosave storage a = _autosave[id];
        if (!a.active) revert AutosaveInactive();
        if (block.timestamp < a.nextDueAt) revert AutosaveNotDue();
        // at most one pull per period, even after downtime: no catch-up bursts
        uint256 next = uint256(a.nextDueAt) + a.period;
        a.nextDueAt = uint40(next > block.timestamp ? next : block.timestamp + a.period);
        _deposit(id, _goals[id], a.amount, minOuts, true);
    }

    // ---------------------------------------------------------------- views

    function getGoal(uint256 id) external view returns (Goal memory) {
        return _goals[id];
    }

    function getBasket(uint256 id) external view returns (uint8[] memory stockIdx, uint16[] memory weightsBps) {
        return (_basketIdx[id], _basketW[id]);
    }

    function getAutosave(uint256 id) external view returns (Autosave memory) {
        return _autosave[id];
    }

    /// @notice Raw token balances per basket entry.
    function balances(uint256 id) external view returns (uint256[] memory) {
        return _balances[id];
    }

    /// @notice Shares per basket entry (raw x current multiplier), i.e. what the UI shows.
    function sharesUI(uint256 id) external view returns (uint256[] memory ui) {
        uint8[] memory idx = _basketIdx[id];
        uint256[] memory raw = _balances[id];
        ui = new uint256[](idx.length);
        for (uint256 i; i < idx.length; i++) {
            ui[i] = IScaledUIAmountConversion(_stockToken(idx[i])).toUIAmount(raw[i]);
        }
    }

    // ---------------------------------------------------------------- internals

    function _deposit(uint256 id, Goal storage g, uint256 usdcAmount, uint256[] calldata minOuts, bool isAutosave)
        internal
    {
        if (g.closed) revert GoalClosed();
        if (usdcAmount == 0) revert BadAmount();
        if (g.usdcIn + usdcAmount > perCap || totalUsdcIn + usdcAmount > globalCap) revert CapExceeded();
        g.usdcIn += usdcAmount;
        totalUsdcIn += usdcAmount;

        usdc.safeTransferFrom(g.owner, address(this), usdcAmount);
        uint8[] memory idx = _basketIdx[id];
        uint256[] memory outs = _buyBasket(idx, _basketW[id], usdcAmount, minOuts);
        for (uint256 i; i < idx.length; i++) {
            _balances[id][i] += outs[i];
            totalStockHeld[idx[i]] += outs[i];
        }
        emit Deposited(id, g.owner, usdcAmount, outs, isAutosave);
    }
}
