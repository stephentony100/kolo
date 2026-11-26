// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {KoloBase} from "./KoloBase.sol";

/// @title KoloCircles
/// @notice Rotating savings circles (ajo / esusu) whose payouts are tokenized stocks.
///         One registry contract holds every circle, with strict per-circle accounting:
///         payouts are computed from ledgers, never from `balanceOf(this)`.
///
/// Lifecycle per circle:
///   create -> join (security deposit pulled) -> organizer sets payout order -> start(firstDeadline)
///   for each round r:
///     members contribute(r)                         (opens at deadline(r-1); late pay allowed)
///     executeRound(r)   at deadline(r)              pot -> basket -> recipient (or held if recipient is behind)
///     finalizeRound(r)  at deadline(r) + 48h grace  unpaid members: missed++, deposit covers or owed++
///     settleRound(r)    any time later              late/catch-up USDC for r -> basket -> recipient of r
///   closeCircle  at deadline(last) + 48h + 7d       defaulters' held stock -> compliant members; deposits refunded
///   abandonCircle  a round stuck 14d past its grace   escape hatch when the basket can't be bought (frozen feed,
///                                                    delisted token): pots paid in USDC, deposits refunded
///
/// Cap accounting: a circle reserves room under the global cap per member as they join (each join pays a real
/// deposit), so empty circles reserve nothing. Unstarted circles can be cancelled by anyone after 14 days.
///
/// Missed-payment rules (MVP):
///   - A member who is behind (owed > 0) cannot receive their payout; it is bought into stock and held.
///     Held stock is released as soon as they catch up.
///   - At close, stock still held for members who never caught up is split equally among compliant members.
///   - Security deposit (depositRounds x contribution, at least one round) covers missed rounds after the
///     grace period and is refunded at close if unused.
contract KoloCircles is KoloBase {
    using SafeERC20 for IERC20;

    // ---------------------------------------------------------------- types

    enum Status {
        NONE,
        OPEN,
        ACTIVE,
        CLOSED,
        CANCELLED,
        ABANDONED
    }

    struct Circle {
        address organizer;
        uint96 contribution;
        uint32 period;
        uint8 maxMembers;
        uint8 depositRounds;
        uint8 memberCount;
        uint8 rounds;
        uint8 nextRound; // next round to execute
        Status status;
        uint40 firstDeadline;
        uint256 usdcHeld; // pending pots + deposits, in USDC
        uint256 capacity; // committed against the global cap
    }

    struct Member {
        bool isMember;
        uint8 owed; // finalized rounds still unpaid
        uint8 missed; // rounds unpaid at finalize (history, never decreases)
        uint32 paidMask; // bit r = round r paid (directly or by deposit)
        uint96 deposit; // remaining security deposit
    }

    struct Round {
        bool executed;
        bool finalized;
        uint96 pending; // USDC collected for this round, not yet swapped
        uint40 lastPaidAt;
    }

    struct CreateParams {
        uint96 contribution;
        uint32 period;
        uint8 maxMembers;
        uint8 depositRounds;
        uint8[] stockIdx;
        uint16[] weightsBps;
        bool organizerJoins;
        string name; // 1..48 bytes, display only
    }

    // ---------------------------------------------------------------- constants

    uint256 public constant MAX_MEMBERS = 20;
    uint256 public constant MAX_DEPOSIT_ROUNDS = 3;
    /// Every member puts real money down to join, so reserving cap space is never free (review finding M1).
    uint256 public constant MIN_DEPOSIT_ROUNDS = 1;
    /// An unstarted circle can be cancelled by anyone after this, releasing its cap space and refunding deposits.
    uint256 public constant OPEN_TIMEOUT = 14 days;
    /// A round unfinished this long after its grace period lets anyone end the circle (review finding M2).
    uint256 public constant ABANDON_DELAY = 14 days;
    uint256 public constant MIN_PERIOD = 7 days;
    uint256 public constant MAX_PERIOD = 35 days;
    uint256 public constant GRACE_PERIOD = 48 hours;
    uint256 public constant EXECUTOR_WINDOW = 6 hours;
    uint256 public constant CLOSE_DELAY = 7 days;
    uint256 public constant MIN_LEAD = 1 days;

    // ---------------------------------------------------------------- storage

    uint256 public circleCount;
    uint256 public totalUsdcHeld;
    uint256 public totalCommitted;
    mapping(uint256 stockIdx => uint256) public totalStockHeld;
    mapping(address account => mapping(address token => uint256)) public claimable;
    mapping(address token => uint256) public totalClaimable;

    mapping(uint256 id => Circle) internal _circles;
    mapping(uint256 id => string) public circleName;
    mapping(uint256 id => uint40) public createdAt;
    mapping(uint256 id => uint8[]) internal _basketIdx;
    mapping(uint256 id => uint16[]) internal _basketW;
    mapping(uint256 id => address[]) internal _members;
    mapping(uint256 id => address[]) internal _order;
    mapping(uint256 id => mapping(address => Member)) internal _member;
    mapping(uint256 id => mapping(uint256 round => Round)) internal _rounds;
    mapping(uint256 id => mapping(address => mapping(uint256 stockIdx => uint256))) internal _held;

    // ---------------------------------------------------------------- events

    event CircleCreated(
        uint256 indexed id,
        address indexed organizer,
        uint256 contribution,
        uint256 period,
        uint256 maxMembers,
        uint256 depositRounds,
        uint8[] stockIdx,
        uint16[] weightsBps,
        string name
    );
    event MemberJoined(uint256 indexed id, address indexed member, uint256 deposit);
    event MemberLeft(uint256 indexed id, address indexed member, uint256 refund);
    event PayoutOrderSet(uint256 indexed id, address[] order);
    event CircleStarted(uint256 indexed id, uint256 firstDeadline, uint256 rounds);
    event CircleCancelled(uint256 indexed id);
    event Contributed(uint256 indexed id, uint256 indexed round, address indexed member, uint256 amount, bool late);
    event RoundExecuted(uint256 indexed id, uint256 indexed round, address indexed recipient);
    event RoundPaid(
        uint256 indexed id, uint256 indexed round, address indexed recipient, uint256 usdcIn, uint256[] outs, bool held
    );
    event ContributionMissed(uint256 indexed id, uint256 indexed round, address indexed member, bool coveredByDeposit);
    event RoundFinalized(uint256 indexed id, uint256 indexed round);
    event HeldReleased(uint256 indexed id, address indexed member);
    event Redistributed(uint256 indexed id, uint256 indexed stockIdx, uint256 amount, uint256 recipients);
    event DepositRefunded(uint256 indexed id, address indexed member, uint256 amount);
    event CircleClosed(uint256 indexed id, uint256 compliantMembers);
    event CircleAbandoned(uint256 indexed id, uint256 stuckRound);
    event RoundPaidInUsdc(uint256 indexed id, uint256 indexed round, address indexed recipient, uint256 amount);
    event Credited(address indexed account, address indexed token, uint256 amount);
    event Claimed(address indexed account, address indexed token, uint256 amount);

    // ---------------------------------------------------------------- errors

    error BadParams();
    error BadDeadline();
    error BadPayoutOrder();
    error WrongStatus();
    error NotOrganizer();
    error NotMember();
    error AlreadyMember();
    error CircleFull();
    error RoundNotOpen();
    error AlreadyPaid();
    error WrongRound();
    error TooEarly();
    error PreviousRoundNotFinalized();
    error NothingToSettle();
    error PendingNotSettled();
    error NothingToClaim();
    error NotStuck();

    constructor(Config memory c, StockConfig[] memory stocks_) KoloBase(c, stocks_) {}

    // ================================================================ setup

    function createCircle(CreateParams calldata p) external nonReentrant returns (uint256 id) {
        _whenNotPaused();
        if (
            p.contribution < 10 ** usdcDecimals || p.period % 7 days != 0 || p.period < MIN_PERIOD
                || p.period > MAX_PERIOD || p.maxMembers < 2 || p.maxMembers > MAX_MEMBERS
                || p.depositRounds < MIN_DEPOSIT_ROUNDS || p.depositRounds > MAX_DEPOSIT_ROUNDS
                || bytes(p.name).length == 0 || bytes(p.name).length > 48
        ) revert BadParams();
        _validateBasket(p.stockIdx, p.weightsBps);

        // The size limit is checked now; global cap space is reserved per member in _join.
        if (_capacity(p.maxMembers, p.contribution, p.depositRounds) > perCap) revert CapExceeded();

        id = ++circleCount;
        Circle storage c = _circles[id];
        c.organizer = msg.sender;
        c.contribution = p.contribution;
        c.period = p.period;
        c.maxMembers = p.maxMembers;
        c.depositRounds = p.depositRounds;
        c.status = Status.OPEN;
        createdAt[id] = uint40(block.timestamp);
        _basketIdx[id] = p.stockIdx;
        _basketW[id] = p.weightsBps; // basket snapshot: never changes for this circle
        circleName[id] = p.name;

        emit CircleCreated(
            id, msg.sender, p.contribution, p.period, p.maxMembers, p.depositRounds, p.stockIdx, p.weightsBps, p.name
        );
        if (p.organizerJoins) _join(id, msg.sender);
    }

    function join(uint256 id) external nonReentrant {
        _whenNotPaused();
        _join(id, msg.sender);
    }

    /// @notice Leave before the circle starts; the deposit is refunded. Works while paused.
    function leave(uint256 id) external nonReentrant {
        Circle storage c = _circles[id];
        if (c.status != Status.OPEN) revert WrongStatus();
        Member storage m = _member[id][msg.sender];
        if (!m.isMember) revert NotMember();

        uint256 refund = m.deposit;
        delete _member[id][msg.sender];
        _removeFrom(_members[id], msg.sender, false);
        _removeFrom(_order[id], msg.sender, true);
        c.memberCount--;
        uint256 reserved = _capacity(1, c.contribution, c.depositRounds);
        c.capacity -= reserved;
        totalCommitted -= reserved;
        _releaseUsdc(c, refund);
        _pushOrCredit(address(usdc), msg.sender, refund);
        emit MemberLeft(id, msg.sender, refund);
    }

    function setPayoutOrder(uint256 id, address[] calldata order) external {
        Circle storage c = _circles[id];
        if (msg.sender != c.organizer) revert NotOrganizer();
        if (c.status != Status.OPEN) revert WrongStatus();
        if (order.length != c.memberCount) revert BadPayoutOrder();
        for (uint256 i; i < order.length; i++) {
            if (!_member[id][order[i]].isMember) revert BadPayoutOrder();
            for (uint256 j; j < i; j++) {
                if (order[j] == order[i]) revert BadPayoutOrder();
            }
        }
        _order[id] = order;
        emit PayoutOrderSet(id, order);
    }

    /// @notice Locks membership and payout order. `firstDeadline` must fall Mon–Wed (UTC); the period is a
    ///         whole number of weeks, so every later deadline lands on the same weekday, and the 48h-later
    ///         finalize lands Wed–Fri while prices are still fresh (review finding L1).
    function start(uint256 id, uint40 firstDeadline) external {
        Circle storage c = _circles[id];
        if (msg.sender != c.organizer) revert NotOrganizer();
        if (c.status != Status.OPEN) revert WrongStatus();
        if (c.memberCount < 2) revert BadParams();
        if (
            firstDeadline < block.timestamp + MIN_LEAD || firstDeadline > block.timestamp + c.period + 7 days
                || !_isMonToWed(firstDeadline)
        ) revert BadDeadline();

        c.firstDeadline = firstDeadline;
        c.rounds = c.memberCount;
        c.status = Status.ACTIVE;
        uint256 capacity = _capacity(c.memberCount, c.contribution, c.depositRounds);
        totalCommitted -= c.capacity - capacity;
        c.capacity = capacity;
        emit CircleStarted(id, firstDeadline, c.rounds);
    }

    /// @notice Organizer can cancel before start; anyone can once it has sat unstarted for OPEN_TIMEOUT.
    ///         Every deposit is refunded and the circle's cap space is released.
    function cancel(uint256 id) external nonReentrant {
        Circle storage c = _circles[id];
        if (c.status != Status.OPEN) revert WrongStatus();
        if (msg.sender != c.organizer && block.timestamp < uint256(createdAt[id]) + OPEN_TIMEOUT) {
            revert NotOrganizer();
        }
        c.status = Status.CANCELLED;
        totalCommitted -= c.capacity;
        c.capacity = 0;
        _refundDeposits(id, c);
        emit CircleCancelled(id);
    }

    // ================================================================ contributions

    /// @notice Pay round `round`. Not blocked by pause: it is an existing obligation, already within capacity.
    ///         Paying a finalized round you missed (catch-up) releases any payout held for you.
    function contribute(uint256 id, uint8 round) external nonReentrant {
        Circle storage c = _circles[id];
        if (c.status != Status.ACTIVE) revert WrongStatus();
        Member storage m = _member[id][msg.sender];
        if (!m.isMember) revert NotMember();
        if (round >= c.rounds || round > _openRound(c)) revert RoundNotOpen();
        if (m.paidMask & (uint32(1) << round) != 0) revert AlreadyPaid();

        uint256 amount = c.contribution;
        usdc.safeTransferFrom(msg.sender, address(this), amount);

        m.paidMask |= uint32(1) << round;
        Round storage rd = _rounds[id][round];
        rd.pending += uint96(amount);
        rd.lastPaidAt = uint40(block.timestamp);
        c.usdcHeld += amount;
        totalUsdcHeld += amount;

        emit Contributed(id, round, msg.sender, amount, block.timestamp > _deadline(c, round));

        if (rd.finalized) {
            m.owed--;
            if (m.owed == 0) _releaseHeld(id, msg.sender);
        }
    }

    // ================================================================ execution (executor first, then anyone)

    /// @notice Swap round `round`'s pot into the basket and pay its recipient.
    ///         Executor-only for the first 6h after the deadline, then permissionless.
    function executeRound(uint256 id, uint8 round, uint256[] calldata minOuts) external nonReentrant {
        Circle storage c = _circles[id];
        if (c.status != Status.ACTIVE) revert WrongStatus();
        if (round != c.nextRound || round >= c.rounds) revert WrongRound();
        uint256 dl = _deadline(c, round);
        if (block.timestamp < dl) revert TooEarly();
        if (round > 0 && !_rounds[id][round - 1].finalized) revert PreviousRoundNotFinalized();
        _executorOnlyUntil(dl + EXECUTOR_WINDOW);

        _rounds[id][round].executed = true;
        c.nextRound = round + 1;
        emit RoundExecuted(id, round, _order[id][round]);
        _settle(id, round, minOuts);
    }

    /// @notice After the 48h grace period: unpaid members are marked missed; their deposit covers the round
    ///         if it can, otherwise they owe it. Any USDC still pending for the round is paid out.
    function finalizeRound(uint256 id, uint8 round, uint256[] calldata minOuts) external nonReentrant {
        Circle storage c = _circles[id];
        if (c.status != Status.ACTIVE) revert WrongStatus();
        Round storage rd = _rounds[id][round];
        if (!rd.executed || rd.finalized) revert WrongRound();
        uint256 graceEnd = _deadline(c, round) + GRACE_PERIOD;
        if (block.timestamp < graceEnd) revert TooEarly();
        _executorOnlyUntil(graceEnd + EXECUTOR_WINDOW);

        uint32 bit = uint32(1) << round;
        uint96 contribution = c.contribution;
        address[] storage ms = _members[id];
        for (uint256 i; i < ms.length; i++) {
            Member storage m = _member[id][ms[i]];
            if (m.paidMask & bit != 0) continue;
            m.missed++;
            if (m.deposit >= contribution) {
                // moves inside the circle ledger: deposit -> round pot; usdcHeld unchanged
                m.deposit -= contribution;
                m.paidMask |= bit;
                rd.pending += contribution;
                emit ContributionMissed(id, round, ms[i], true);
            } else {
                m.owed++;
                emit ContributionMissed(id, round, ms[i], false);
            }
        }
        rd.finalized = true;
        emit RoundFinalized(id, round);
        _settle(id, round, minOuts);
    }

    /// @notice Pay out late / catch-up contributions for an already executed round to that round's recipient.
    function settleRound(uint256 id, uint8 round, uint256[] calldata minOuts) external nonReentrant {
        Circle storage c = _circles[id];
        if (c.status != Status.ACTIVE) revert WrongStatus();
        Round storage rd = _rounds[id][round];
        if (!rd.executed) revert WrongRound();
        if (rd.pending == 0) revert NothingToSettle();
        uint256 graceEnd = _deadline(c, round) + GRACE_PERIOD;
        uint256 openAt = rd.lastPaidAt > graceEnd ? rd.lastPaidAt : graceEnd;
        _executorOnlyUntil(openAt + EXECUTOR_WINDOW);
        _settle(id, round, minOuts);
    }

    /// @notice Permissionless once the last round is finalized and the close delay has passed.
    function closeCircle(uint256 id) external nonReentrant {
        Circle storage c = _circles[id];
        if (c.status != Status.ACTIVE) revert WrongStatus();
        uint8 last = c.rounds - 1;
        if (c.nextRound != c.rounds || !_rounds[id][last].finalized) revert TooEarly();
        if (block.timestamp < _deadline(c, last) + GRACE_PERIOD + CLOSE_DELAY) revert TooEarly();
        for (uint256 r; r < c.rounds; r++) {
            if (_rounds[id][r].pending != 0) revert PendingNotSettled();
        }

        c.status = Status.CLOSED;
        uint256 compliant = _redistributeHeld(id);
        _refundDeposits(id, c);
        totalCommitted -= c.capacity;
        c.capacity = 0;
        emit CircleClosed(id, compliant);
    }

    /// @notice Escape hatch for a circle whose basket can no longer be bought (a stock's price feed frozen or
    ///         paused for good, a token delisted, a pool far from NAV). Without it the circle could never close
    ///         and deposits would never come back. Once any unfinished round is ABANDON_DELAY past the time it
    ///         should have been done, anyone can end the circle:
    ///           - each round's collected USDC goes to that round's recipient, in USDC; if the recipient is
    ///             behind, it is shared among members who are up to date (as held stock is at close),
    ///           - stock held for members who are behind is shared the same way,
    ///           - remaining deposits are refunded.
    ///         Normal execution always comes first: the executor keeps trying to buy for the whole delay.
    function abandonCircle(uint256 id) external nonReentrant {
        Circle storage c = _circles[id];
        if (c.status != Status.ACTIVE) revert WrongStatus();
        uint256 stuck = _stuckRound(id, c);
        if (stuck == type(uint256).max) revert NotStuck();

        c.status = Status.ABANDONED;
        uint256 compliant = _countCompliant(id);
        uint256 pool;
        for (uint256 r; r < c.rounds; r++) {
            Round storage rd = _rounds[id][r];
            uint256 amount = rd.pending;
            if (amount == 0) continue;
            rd.pending = 0;
            _releaseUsdc(c, amount);
            address recipient = _order[id][r];
            if (_member[id][recipient].owed > 0 && compliant > 0) {
                pool += amount;
            } else {
                _pushOrCredit(address(usdc), recipient, amount);
                emit RoundPaidInUsdc(id, r, recipient, amount);
            }
        }
        if (pool > 0) _shareAmongCompliant(id, address(usdc), pool, compliant);
        _redistributeHeld(id);
        _refundDeposits(id, c);
        totalCommitted -= c.capacity;
        c.capacity = 0;
        emit CircleAbandoned(id, stuck);
    }

    /// @notice Withdraw anything that could not be pushed to you (e.g. you were temporarily blocked).
    function claim(address token) external nonReentrant {
        uint256 amount = claimable[msg.sender][token];
        if (amount == 0) revert NothingToClaim();
        claimable[msg.sender][token] = 0;
        totalClaimable[token] -= amount;
        IERC20(token).safeTransfer(msg.sender, amount);
        emit Claimed(msg.sender, token, amount);
    }

    // ================================================================ views

    function getCircle(uint256 id) external view returns (Circle memory) {
        return _circles[id];
    }

    function getBasket(uint256 id) external view returns (uint8[] memory stockIdx, uint16[] memory weightsBps) {
        return (_basketIdx[id], _basketW[id]);
    }

    function getMembers(uint256 id) external view returns (address[] memory) {
        return _members[id];
    }

    function getPayoutOrder(uint256 id) external view returns (address[] memory) {
        return _order[id];
    }

    function getMember(uint256 id, address account) external view returns (Member memory) {
        return _member[id][account];
    }

    function getRound(uint256 id, uint256 round) external view returns (Round memory) {
        return _rounds[id][round];
    }

    function hasPaid(uint256 id, uint256 round, address account) external view returns (bool) {
        return round < 32 && _member[id][account].paidMask & (uint32(1) << uint8(round)) != 0;
    }

    function heldOf(uint256 id, address account, uint256 stockIdx) external view returns (uint256) {
        return _held[id][account][stockIdx];
    }

    function deadline(uint256 id, uint256 round) external view returns (uint256) {
        return _deadline(_circles[id], round);
    }

    /// @notice Highest round currently open for payment.
    function openRound(uint256 id) external view returns (uint256) {
        return _openRound(_circles[id]);
    }

    // ================================================================ internals

    function _join(uint256 id, address who) internal {
        Circle storage c = _circles[id];
        if (c.status != Status.OPEN) revert WrongStatus();
        Member storage m = _member[id][who];
        if (m.isMember) revert AlreadyMember();
        if (c.memberCount >= c.maxMembers) revert CircleFull();

        uint256 reserved = _capacity(1, c.contribution, c.depositRounds);
        if (totalCommitted + reserved > globalCap) revert CapExceeded();
        c.capacity += reserved;
        totalCommitted += reserved;

        uint256 dep = uint256(c.depositRounds) * c.contribution;
        usdc.safeTransferFrom(who, address(this), dep);
        m.isMember = true;
        m.deposit = uint96(dep);
        c.memberCount++;
        c.usdcHeld += dep;
        totalUsdcHeld += dep;
        _members[id].push(who);
        _order[id].push(who);
        emit MemberJoined(id, who, dep);
    }

    /// @dev Swaps everything pending for `round` and pays (or holds for) that round's recipient.
    function _settle(uint256 id, uint8 round, uint256[] calldata minOuts) internal {
        Round storage rd = _rounds[id][round];
        uint256 amount = rd.pending;
        if (amount == 0) return;
        Circle storage c = _circles[id];
        rd.pending = 0;
        _releaseUsdc(c, amount);

        uint8[] memory idx = _basketIdx[id];
        uint256[] memory outs = _buyBasket(idx, _basketW[id], amount, minOuts);

        address recipient = _order[id][round];
        bool hold = _member[id][recipient].owed > 0;
        for (uint256 i; i < idx.length; i++) {
            if (outs[i] == 0) continue;
            if (hold) {
                _held[id][recipient][idx[i]] += outs[i];
                totalStockHeld[idx[i]] += outs[i];
            } else {
                _pushOrCredit(_stockToken(idx[i]), recipient, outs[i]);
            }
        }
        emit RoundPaid(id, round, recipient, amount, outs, hold);
    }

    function _releaseHeld(uint256 id, address who) internal {
        uint8[] memory idx = _basketIdx[id];
        bool any;
        for (uint256 i; i < idx.length; i++) {
            uint256 amt = _held[id][who][idx[i]];
            if (amt == 0) continue;
            any = true;
            _held[id][who][idx[i]] = 0;
            totalStockHeld[idx[i]] -= amt;
            _pushOrCredit(_stockToken(idx[i]), who, amt);
        }
        if (any) emit HeldReleased(id, who);
    }

    /// @dev Stock still held for members who never caught up is split equally among compliant members.
    ///      If nobody is compliant, each member gets their own held stock back.
    function _redistributeHeld(uint256 id) internal returns (uint256 compliant) {
        address[] memory ms = _members[id];
        compliant = _countCompliant(id);
        uint8[] memory idx = _basketIdx[id];
        for (uint256 k; k < idx.length; k++) {
            uint256 s = idx[k];
            address token = _stockToken(s);
            uint256 pool;
            for (uint256 i; i < ms.length; i++) {
                uint256 amt = _held[id][ms[i]][s];
                if (amt == 0) continue;
                _held[id][ms[i]][s] = 0;
                totalStockHeld[s] -= amt;
                if (compliant == 0) _pushOrCredit(token, ms[i], amt);
                else pool += amt;
            }
            if (pool == 0) continue;
            _shareAmongCompliant(id, token, pool, compliant);
            emit Redistributed(id, s, pool, compliant);
        }
    }

    function _countCompliant(uint256 id) internal view returns (uint256 n) {
        address[] storage ms = _members[id];
        for (uint256 i; i < ms.length; i++) {
            if (_member[id][ms[i]].owed == 0) n++;
        }
    }

    /// @dev Equal split among members who are up to date; rounding dust goes to the last one.
    function _shareAmongCompliant(uint256 id, address token, uint256 pool, uint256 compliant) internal {
        address[] memory ms = _members[id];
        uint256 share = pool / compliant;
        uint256 given;
        uint256 seen;
        for (uint256 i; i < ms.length; i++) {
            if (_member[id][ms[i]].owed != 0) continue;
            seen++;
            uint256 amt = seen == compliant ? pool - given : share;
            given += amt;
            _pushOrCredit(token, ms[i], amt);
        }
    }

    function _refundDeposits(uint256 id, Circle storage c) internal {
        address[] memory ms = _members[id];
        for (uint256 i; i < ms.length; i++) {
            Member storage m = _member[id][ms[i]];
            uint256 dep = m.deposit;
            if (dep == 0) continue;
            m.deposit = 0;
            _releaseUsdc(c, dep);
            _pushOrCredit(address(usdc), ms[i], dep);
            emit DepositRefunded(id, ms[i], dep);
        }
    }

    function _releaseUsdc(Circle storage c, uint256 amount) internal {
        c.usdcHeld -= amount;
        totalUsdcHeld -= amount;
    }

    /// @dev Push tokens; if the transfer fails (B20 policy block, USDC blocklist) credit a claim instead,
    ///      so one blocked member can never freeze a circle.
    function _pushOrCredit(address token, address to, uint256 amount) internal {
        if (amount == 0) return;
        if (!IERC20(token).trySafeTransfer(to, amount)) {
            claimable[to][token] += amount;
            totalClaimable[token] += amount;
            emit Credited(to, token, amount);
        }
    }

    function _removeFrom(address[] storage arr, address who, bool keepOrder) internal {
        uint256 len = arr.length;
        for (uint256 i; i < len; i++) {
            if (arr[i] != who) continue;
            if (keepOrder) {
                for (uint256 j = i; j + 1 < len; j++) {
                    arr[j] = arr[j + 1];
                }
            } else {
                arr[i] = arr[len - 1];
            }
            arr.pop();
            return;
        }
    }

    function _capacity(uint256 members, uint256 contribution, uint256 depositRounds) internal pure returns (uint256) {
        return members * contribution * (1 + depositRounds);
    }

    function _deadline(Circle storage c, uint256 round) internal view returns (uint256) {
        return uint256(c.firstDeadline) + round * c.period;
    }

    function _openRound(Circle storage c) internal view returns (uint256) {
        if (block.timestamp < c.firstDeadline) return 0;
        uint256 r = (block.timestamp - c.firstDeadline) / c.period + 1;
        return r < c.rounds ? r : c.rounds - 1;
    }

    /// @dev 1970-01-01 was a Thursday. day 0 = Sunday ... 6 = Saturday.
    function _isMonToWed(uint256 t) internal pure returns (bool) {
        uint256 d = (t / 1 days + 4) % 7;
        return d >= 1 && d <= 3;
    }

    /// @dev First round that has been unfinished for ABANDON_DELAY past when it was due to be done, or max.
    ///      Due: execute/finalize at deadline + grace; a late payment on a finalized round at max(that, paid time),
    ///      so paying a late contribution can never make a healthy circle abandonable on the spot.
    function _stuckRound(uint256 id, Circle storage c) internal view returns (uint256) {
        for (uint256 r; r < c.rounds; r++) {
            Round storage rd = _rounds[id][r];
            if (rd.executed && rd.finalized && rd.pending == 0) continue;
            uint256 due = _deadline(c, r) + GRACE_PERIOD;
            if (rd.finalized && rd.lastPaidAt > due) due = rd.lastPaidAt;
            if (block.timestamp >= due + ABANDON_DELAY) return r;
        }
        return type(uint256).max;
    }
}
