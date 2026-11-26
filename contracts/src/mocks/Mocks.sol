// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IAggregatorV3, IOracleRegistry, IAeroSwapRouter} from "../interfaces/IExternal.sol";

// Mocks used by unit tests and by testnet deployments (Base Sepolia has no Coinbase stocks).
// They mirror only the surface Kolo uses. Never deploy these to mainnet.

contract MockUSDC is ERC20 {
    mapping(address => bool) public blocked;

    constructor() ERC20("Mock USD Coin", "USDC") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    /// @dev Simulates USDC's blocklist.
    function setBlocked(address account, bool isBlocked) external {
        blocked[account] = isBlocked;
    }

    function _update(address from, address to, uint256 value) internal override {
        require(!blocked[from] && !blocked[to], "blocked");
        super._update(from, to, value);
    }
}

/// @notice B20-like stock token: ERC-20 + ERC-8056 multiplier helpers + a transfer blocklist.
contract MockStock is ERC20 {
    uint256 public uiMultiplier = 1e18;
    uint8 private immutable _decimals;
    mapping(address => bool) public blocked;

    constructor(string memory name_, string memory symbol_, uint8 decimals_) ERC20(name_, symbol_) {
        _decimals = decimals_;
    }

    function decimals() public view override returns (uint8) {
        return _decimals;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function setMultiplier(uint256 m) external {
        uiMultiplier = m;
    }

    function setBlocked(address account, bool isBlocked) external {
        blocked[account] = isBlocked;
    }

    function toUIAmount(uint256 raw) public view returns (uint256) {
        return raw * uiMultiplier / 1e18;
    }

    function fromUIAmount(uint256 ui) external view returns (uint256) {
        return ui * 1e18 / uiMultiplier;
    }

    function balanceOfUI(address account) external view returns (uint256) {
        return toUIAmount(balanceOf(account));
    }

    function _update(address from, address to, uint256 value) internal override {
        require(!blocked[from] && !blocked[to], "PolicyForbids");
        super._update(from, to, value);
    }
}

contract MockFeed is IAggregatorV3 {
    int256 public answer;
    uint256 public updatedAt;
    uint8 public immutable decimals;

    constructor(int256 answer_, uint8 decimals_) {
        answer = answer_;
        updatedAt = block.timestamp;
        decimals = decimals_;
    }

    function set(int256 answer_, uint256 updatedAt_) external {
        answer = answer_;
        updatedAt = updatedAt_;
    }

    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80) {
        return (1, answer, updatedAt, updatedAt, 1);
    }
}

contract MockOracleRegistry is IOracleRegistry {
    mapping(address => bool) public paused;

    function setPaused(address token, bool p) external {
        paused[token] = p;
    }

    function getOracleParams(address token) external view returns (uint256, bool) {
        return (1e18, paused[token]);
    }
}

/// @notice Fills USDC -> stock at the feed price, minus `slippageBps`, by minting the stock.
contract MockSwapRouter is IAeroSwapRouter {
    mapping(address => IAggregatorV3) public feedOf;
    uint256 public slippageBps;

    function setFeed(address token, IAggregatorV3 feed) external {
        feedOf[token] = feed;
    }

    function setSlippageBps(uint256 bps) external {
        slippageBps = bps;
    }

    function exactInputSingle(ExactInputSingleParams calldata p) external payable returns (uint256 out) {
        require(block.timestamp <= p.deadline, "expired");
        IERC20(p.tokenIn).transferFrom(msg.sender, address(this), p.amountIn);
        IAggregatorV3 feed = feedOf[p.tokenOut];
        (, int256 price,,,) = feed.latestRoundData();
        uint256 inDec = ERC20(p.tokenIn).decimals();
        uint256 outDec = ERC20(p.tokenOut).decimals();
        // out = amountIn / 10^inDec / (price / 10^feedDec) * 10^outDec
        out = p.amountIn * 10 ** (feed.decimals() + outDec) / (uint256(price) * 10 ** inDec);
        out = out * (10_000 - slippageBps) / 10_000;
        require(out >= p.amountOutMinimum, "Too little received");
        MockStock(p.tokenOut).mint(p.recipient, out);
    }
}
