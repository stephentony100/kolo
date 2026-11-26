// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable2Step, Ownable} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {IAggregatorV3, IOracleRegistry, IAeroSwapRouter} from "./interfaces/IExternal.sol";

/// @title KoloBase
/// @notice Shared core for Kolo contracts: a fixed list of tokenized stocks, NAV-floored swaps
///         from USDC, caps, pause-of-new-money, and an executor role.
/// @dev No upgradeability. The owner can pause new money, rotate the executor and LOWER caps.
///      Nothing here lets the owner or the executor move user funds anywhere but their owners.
abstract contract KoloBase is Ownable2Step, ReentrancyGuard {
    using SafeERC20 for IERC20;

    // ---------------------------------------------------------------- types

    enum StaleMode {
        WAIT, // stale NAV -> revert, the action waits for a fresh price (default)
        STRICT // stale NAV -> allowed, but with the tighter `strictSlippageBps` tolerance
    }

    struct StockConfig {
        address token; // B20 tokenized stock
        address feed; // Chainlink NAV feed (price per token, total-return)
        int24 tickSpacing; // Aero CL USDC/stock pool
    }

    struct Stock {
        address token;
        address feed;
        int24 tickSpacing;
        uint8 tokenDecimals;
        uint8 feedDecimals;
    }

    struct Config {
        IERC20 usdc;
        IAeroSwapRouter router;
        IOracleRegistry oracleRegistry;
        address owner;
        address executor;
        uint32 maxStaleness; // seconds; ~25h = 24h heartbeat + buffer
        uint16 maxSlippageBps; // floor = NAV value * (1 - maxSlippageBps)
        StaleMode staleMode;
        uint16 strictSlippageBps; // used only when staleMode == STRICT and the price is stale
        uint256 perCap; // per circle / per goal, USDC
        uint256 globalCap; // contract-wide, USDC
    }

    // ---------------------------------------------------------------- constants & immutables

    uint256 internal constant BPS = 10_000;
    uint256 public constant MAX_BASKET = 4;
    uint256 public constant SWAP_DEADLINE = 10 minutes;
    /// Gas each swap leg must start with. Aero's dynamic-fee hook reverts ("IG") when a swap runs short, and
    /// eth_estimateGas lands just under what a mined swap needs (measured on a Base fork: 711k estimated,
    /// ~740k needed for one leg). Requiring this much up front makes every successful estimate big enough,
    /// so wallets that trust their own estimate (smart wallets, EOAs) work. Unused gas is not charged.
    uint256 public constant SWAP_GAS_FLOOR = 750_000;

    IERC20 public immutable usdc;
    uint8 public immutable usdcDecimals;
    IAeroSwapRouter public immutable router;
    IOracleRegistry public immutable oracleRegistry;
    uint32 public immutable maxStaleness;
    uint16 public immutable maxSlippageBps;
    StaleMode public immutable staleMode;
    uint16 public immutable strictSlippageBps;

    // ---------------------------------------------------------------- storage

    Stock[] internal _stocks;
    mapping(address token => uint256 indexPlusOne) internal _stockIndex;

    address public executor;
    bool public paused;
    uint256 public perCap;
    uint256 public globalCap;

    // ---------------------------------------------------------------- events

    event ExecutorSet(address indexed executor);
    event PausedSet(bool paused);
    event CapsLowered(uint256 perCap, uint256 globalCap);
    event Bought(address indexed stock, uint256 usdcIn, uint256 amountOut, uint256 floor);

    // ---------------------------------------------------------------- errors

    error BadConfig();
    error DuplicateStock(address token);
    error UnknownStock();
    error BadBasket();
    error LengthMismatch();
    error StalePrice(address token, uint256 updatedAt);
    error OraclePaused(address token);
    error BadPrice(address token);
    error MinOutBelowFloor(address token, uint256 minOut, uint256 floor);
    error NotExecutor();
    error IsPaused();
    error CapExceeded();
    error CapCanOnlyDecrease();
    error InsufficientSwapGas();

    // ---------------------------------------------------------------- construction

    constructor(Config memory c, StockConfig[] memory stocks_) Ownable(c.owner) {
        if (
            address(c.usdc) == address(0) || address(c.router) == address(0) || address(c.oracleRegistry) == address(0)
                || c.maxStaleness == 0 || c.maxSlippageBps > 1_000 || c.strictSlippageBps > c.maxSlippageBps
                || stocks_.length == 0 || stocks_.length > type(uint8).max
        ) revert BadConfig();

        usdc = c.usdc;
        usdcDecimals = IERC20Metadata(address(c.usdc)).decimals();
        router = c.router;
        oracleRegistry = c.oracleRegistry;
        maxStaleness = c.maxStaleness;
        maxSlippageBps = c.maxSlippageBps;
        staleMode = c.staleMode;
        strictSlippageBps = c.strictSlippageBps;
        executor = c.executor;
        perCap = c.perCap;
        globalCap = c.globalCap;

        for (uint256 i; i < stocks_.length; i++) {
            StockConfig memory s = stocks_[i];
            if (s.token == address(0) || s.feed == address(0)) revert BadConfig();
            if (_stockIndex[s.token] != 0) revert DuplicateStock(s.token);
            _stocks.push(
                Stock({
                    token: s.token,
                    feed: s.feed,
                    tickSpacing: s.tickSpacing,
                    tokenDecimals: IERC20Metadata(s.token).decimals(),
                    feedDecimals: IAggregatorV3(s.feed).decimals()
                })
            );
            _stockIndex[s.token] = i + 1;
        }
        emit ExecutorSet(c.executor);
    }

    // ---------------------------------------------------------------- admin (never touches funds)

    function setExecutor(address newExecutor) external onlyOwner {
        executor = newExecutor;
        emit ExecutorSet(newExecutor);
    }

    /// @notice Pauses NEW money only. Payouts, withdrawals, refunds and claims always work.
    function setPaused(bool p) external onlyOwner {
        paused = p;
        emit PausedSet(p);
    }

    /// @notice Caps can only go down. Raising them requires a redeploy.
    function lowerCaps(uint256 newPerCap, uint256 newGlobalCap) external onlyOwner {
        if (newPerCap > perCap || newGlobalCap > globalCap) revert CapCanOnlyDecrease();
        perCap = newPerCap;
        globalCap = newGlobalCap;
        emit CapsLowered(newPerCap, newGlobalCap);
    }

    // ---------------------------------------------------------------- stock views

    function stockCount() external view returns (uint256) {
        return _stocks.length;
    }

    function stock(uint256 idx)
        external
        view
        returns (address token, address feed, int24 tickSpacing, uint8 tokenDecimals, uint8 feedDecimals)
    {
        Stock memory s = _stocks[idx];
        return (s.token, s.feed, s.tickSpacing, s.tokenDecimals, s.feedDecimals);
    }

    function stockIndexOf(address token) external view returns (uint256) {
        uint256 i = _stockIndex[token];
        if (i == 0) revert UnknownStock();
        return i - 1;
    }

    /// @notice Raw price status for UIs and the agent. Never reverts.
    function priceStatus(uint256 idx)
        public
        view
        returns (uint256 price, uint256 updatedAt, bool fresh, bool oraclePaused)
    {
        Stock memory s = _stocks[idx];
        (, int256 answer,, uint256 upd,) = IAggregatorV3(s.feed).latestRoundData();
        (, oraclePaused) = oracleRegistry.getOracleParams(s.token);
        price = answer > 0 ? uint256(answer) : 0;
        updatedAt = upd;
        fresh = upd <= block.timestamp && block.timestamp - upd <= maxStaleness;
    }

    /// @notice Minimum stock amount (raw token units) that `usdcIn` must buy. Reverts when the
    ///         price can't be trusted (oracle paused, bad price, or stale in WAIT mode).
    /// @dev    expectedOut = usdcIn / 10^usdcDec / (price / 10^feedDec) * 10^tokenDec
    ///                     = usdcIn * 10^(feedDec + tokenDec) / (price * 10^usdcDec)
    function minOutFloor(uint256 idx, uint256 usdcIn) public view returns (uint256) {
        Stock memory s = _stocks[idx];
        (, bool oPaused) = oracleRegistry.getOracleParams(s.token);
        if (oPaused) revert OraclePaused(s.token);

        (, int256 answer,, uint256 updatedAt,) = IAggregatorV3(s.feed).latestRoundData();
        if (answer <= 0 || updatedAt > block.timestamp) revert BadPrice(s.token);

        uint256 slippage = maxSlippageBps;
        if (block.timestamp - updatedAt > maxStaleness) {
            if (staleMode == StaleMode.WAIT) revert StalePrice(s.token, updatedAt);
            slippage = strictSlippageBps;
        }

        uint256 expected = Math.mulDiv(
            usdcIn, 10 ** (uint256(s.feedDecimals) + s.tokenDecimals), uint256(answer) * 10 ** usdcDecimals
        );
        return expected * (BPS - slippage) / BPS;
    }

    // ---------------------------------------------------------------- internal: swaps

    /// @dev Buys stock `idx` with `usdcIn` USDC held by this contract. Output stays in this contract.
    function _buy(uint256 idx, uint256 usdcIn, uint256 minOut) internal returns (uint256 out) {
        if (gasleft() < SWAP_GAS_FLOOR) revert InsufficientSwapGas();
        Stock memory s = _stocks[idx];
        uint256 floor = minOutFloor(idx, usdcIn);
        if (minOut < floor) revert MinOutBelowFloor(s.token, minOut, floor);

        uint256 before = IERC20(s.token).balanceOf(address(this));
        usdc.forceApprove(address(router), usdcIn);
        router.exactInputSingle(
            IAeroSwapRouter.ExactInputSingleParams({
                tokenIn: address(usdc),
                tokenOut: s.token,
                tickSpacing: s.tickSpacing,
                recipient: address(this),
                deadline: block.timestamp + SWAP_DEADLINE,
                amountIn: usdcIn,
                amountOutMinimum: minOut,
                sqrtPriceLimitX96: 0
            })
        );
        usdc.forceApprove(address(router), 0);
        // Measure what actually arrived instead of trusting the router's return value.
        out = IERC20(s.token).balanceOf(address(this)) - before;
        if (out < minOut) revert MinOutBelowFloor(s.token, out, minOut);
        emit Bought(s.token, usdcIn, out, floor);
    }

    /// @dev Splits `usdcIn` across the basket by weight (remainder to the last entry) and buys each.
    function _buyBasket(uint8[] memory idx, uint16[] memory weightsBps, uint256 usdcIn, uint256[] memory minOuts)
        internal
        returns (uint256[] memory outs)
    {
        if (minOuts.length != idx.length) revert LengthMismatch();
        outs = new uint256[](idx.length);
        uint256 spent;
        for (uint256 i; i < idx.length; i++) {
            uint256 part = i == idx.length - 1 ? usdcIn - spent : usdcIn * weightsBps[i] / BPS;
            spent += part;
            if (part > 0) outs[i] = _buy(idx[i], part, minOuts[i]);
        }
    }

    function _validateBasket(uint8[] memory idx, uint16[] memory weightsBps) internal view {
        uint256 len = idx.length;
        if (len == 0 || len > MAX_BASKET || len != weightsBps.length) revert BadBasket();
        uint256 sum;
        for (uint256 i; i < len; i++) {
            if (idx[i] >= _stocks.length || weightsBps[i] == 0) revert BadBasket();
            for (uint256 j; j < i; j++) {
                if (idx[j] == idx[i]) revert BadBasket();
            }
            sum += weightsBps[i];
        }
        if (sum != BPS) revert BadBasket();
    }

    // ---------------------------------------------------------------- internal: guards & transfers

    function _whenNotPaused() internal view {
        if (paused) revert IsPaused();
    }

    /// @dev Only the executor may act before `executorUntil`; anyone may act after (liveness).
    function _executorOnlyUntil(uint256 executorUntil) internal view {
        if (block.timestamp < executorUntil && msg.sender != executor) revert NotExecutor();
    }

    function _onlyExecutor() internal view {
        if (msg.sender != executor) revert NotExecutor();
    }

    function _stockToken(uint256 idx) internal view returns (address) {
        return _stocks[idx].token;
    }
}
