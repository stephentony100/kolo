// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {KoloBase} from "../src/KoloBase.sol";

/// @notice Base mainnet addresses. Mirror of shared/src/addresses.ts and shared/src/stocks.ts — see there for
///         where each address was verified. `pnpm verify:stocks` re-checks the stock list onchain.
library BaseMainnet {
    address internal constant USDC = 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913;
    address internal constant ORACLE_REGISTRY = 0x3f3E8cf41cdd3b1D118c16471aB0113DfDDd5CaD;
    address internal constant POLICY_REGISTRY = 0x8453000000000000000000000000000000000002;
    address internal constant AERO_SWAP_ROUTER = 0x9Ee35Bf1bd69a03c6F0393582030fCe8Bb93D418;
    address internal constant AERO_METAQUOTER = 0x1dDfeC5058180C207F55BB77D95AcDd0d8227868;
    int24 internal constant TICK_SPACING = 10;

    struct Listing {
        string ticker;
        address token;
        address feed;
        address pool;
    }

    function listings() internal pure returns (Listing[] memory l) {
        l = new Listing[](13);
        l[0] = Listing(
            "AAPL",
            0xb200000000000000000000C2e324d24d7eEcd1fb,
            0x787f13dEa48Db0897CbCDD985de77809D837F988,
            0xF5FCB9CDAFcE67d50AfEf298F88E709d2B946BA6
        );
        l[1] = Listing(
            "AMZN",
            0xb200000000000000000000d9192b6B456483C2E8,
            0x06A8E4b3aBB3B7543d8396FB2B763d22820cB295,
            0x532e0F46d1e528507FC9454d5847C231f23bDDf6
        );
        l[2] = Listing(
            "ANT",
            0xb20000000000000000000016e38FD364d271Ba28,
            0xeEDc7412E991a3F2BD693eb2aC7fB0F27d4660dA,
            0x599C4225FE90214795a0be228D20d7680f8CED15
        );
        l[3] = Listing(
            "CRCL",
            0xB20000000000000000000019f6E7C675b73C2e4D,
            0x0231cF2635D1E17bB5c2462cc7504Ba1fBd61f33,
            0x294666AD6a415E8C33Af801225c04079BB4f1133
        );
        l[4] = Listing(
            "GOOGL",
            0xb2000000000000000000002D0BA3164cc74f58B7,
            0x5bF49E0ffA937CE2FfF033c739aD7C634c4D34F2,
            0x16c70F04C3080a127486Cdf5a4C33c066bBF47C3
        );
        l[5] = Listing(
            "INTC",
            0xB2000000000000000000004AFF16039bA04bdFBc,
            0xAB657C39bac0D5886250D70849e2E3E008F2EECB,
            0x3D384288fA79B51De882B06B617aB7989CcAd4f3
        );
        l[6] = Listing(
            "META",
            0xb2000000000000000000008bC8786B856E61707C,
            0x6526aE6797A76123638b863AeE4dD27Ba4E4b27D,
            0xd072410fa13D242e1d53721Bcf7AF02e3455DC96
        );
        l[7] = Listing(
            "MSFT",
            0xB200000000000000000000Ab99cFa739E253872B,
            0xeB10A6c9aa7E537aEd766C08c35Dae35B321b18c,
            0x2740C0faAb738F6e346e545fDE02aEF9B1A01ee7
        );
        l[8] = Listing(
            "MSTR",
            0xb2000000000000000000004884b426556b92883d,
            0xB3cE282CD188b35DA0E38D8Bc7d58e33173D202a,
            0x66DCd42E6314B287110922AE36cB2a8bdEECc153
        );
        l[9] = Listing(
            "NVDA",
            0xb20000000000000000000078ee7ce2fE4908108C,
            0x04689a41629776563E6822F76f2e57D148d28513,
            0xF668e21993f0ACd7ab00BB1cFbAeD0df28A3C8EC
        );
        l[10] = Listing(
            "SNDK",
            0xb200000000000000000000397293Cb8cda9a10c5,
            0x388b0dC46C0Fb05A74BeE0994fa5b02c6Fcca2eA,
            0x2836e062a3fe75943a7F4A552E2365b98E414E75
        );
        l[11] = Listing(
            "SPCX",
            0xb2000000000000000000007b9fcbd005511aCBd5,
            0x6A634B235903C4ad6376892180d6fF8612e3Fa68,
            0x880dB7Dda4407D99508574E680d067D1164B3cFE
        );
        l[12] = Listing(
            "TSLA",
            0xb2000000000000000000001e800a7f5189430cD0,
            0xFaf869185383a24F8cb00e27BdA6b63B9905DCb4,
            0x7A33000372f3F028f074182CCb9d16cBEEfBF920
        );
    }

    function stockConfigs() internal pure returns (KoloBase.StockConfig[] memory s) {
        Listing[] memory l = listings();
        s = new KoloBase.StockConfig[](l.length);
        for (uint256 i; i < l.length; i++) {
            s[i] = KoloBase.StockConfig(l[i].token, l[i].feed, TICK_SPACING);
        }
    }
}
