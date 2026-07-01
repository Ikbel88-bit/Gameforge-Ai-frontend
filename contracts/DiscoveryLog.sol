// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * Logs project discoveries on Sepolia for GameForgeAi.
 * Deploy from Remix (Injected Provider — Sepolia) using the SAME account as PROOF_MINTER_PRIVATE_KEY.
 * Set DISCOVERY_LOG_CONTRACT_ADDRESS in .env after deploy.
 */
contract DiscoveryLog {
    address public immutable minter;

    event ProjectDiscovered(
        address indexed explorerWallet,
        string userId,
        string projectId,
        uint256 timestamp
    );

    constructor() {
        minter = msg.sender;
    }

    function recordDiscovery(
        address explorerWallet,
        string calldata userId,
        string calldata projectId
    ) external {
        require(msg.sender == minter, "not minter");
        emit ProjectDiscovered(
            explorerWallet,
            userId,
            projectId,
            block.timestamp
        );
    }
}
