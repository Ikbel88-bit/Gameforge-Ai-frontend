// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * Logs daily reward claims on Sepolia for GameForgeAi.
 * Deploy from Remix (Injected Provider — Sepolia) using the SAME account as PROOF_MINTER_PRIVATE_KEY.
 * Set DAILY_REWARDS_CONTRACT_ADDRESS in .env after deploy.
 */
contract DailyRewardsLog {
    address public immutable minter;

    event RewardClaimed(
        address indexed userWallet,
        string userId,
        string rewardType,
        uint256 amount,
        uint256 timestamp
    );

    constructor() {
        minter = msg.sender;
    }

    function recordClaim(
        address userWallet,
        string calldata userId,
        string calldata rewardType,
        uint256 amount
    ) external {
        require(msg.sender == minter, "not minter");
        emit RewardClaimed(
            userWallet,
            userId,
            rewardType,
            amount,
            block.timestamp
        );
    }
}
