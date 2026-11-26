// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice Chainlink V3 aggregator (Coinbase tokenized-stock NAV feeds are 8 decimals, total-return per token).
interface IAggregatorV3 {
    function decimals() external view returns (uint8);
    function latestRoundData()
        external
        view
        returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound);
}

/// @notice Coinbase oracle registry (0x3f3E8cf41cdd3b1D118c16471aB0113DfDDd5CaD on Base).
///         `paused` is set during corporate actions; the NAV feed freezes while it is true.
interface IOracleRegistry {
    function getOracleParams(address token) external view returns (uint256 multiplier, bool paused);
}

/// @notice Aero (Dromos Labs) CL SwapRouter. Uniswap-v3 style, but pools are keyed by tickSpacing, not fee.
interface IAeroSwapRouter {
    struct ExactInputSingleParams {
        address tokenIn;
        address tokenOut;
        int24 tickSpacing;
        address recipient;
        uint256 deadline;
        uint256 amountIn;
        uint256 amountOutMinimum;
        uint160 sqrtPriceLimitX96;
    }

    function exactInputSingle(ExactInputSingleParams calldata params) external payable returns (uint256 amountOut);
}
