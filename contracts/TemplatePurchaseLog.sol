// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * Emits an on-chain receipt for paid template purchases (Sepolia demo).
 * Deploy from Remix (Injected Provider — Sepolia) with the SAME account as
 * TEMPLATE_PURCHASE_MINTER_PRIVATE_KEY (or PROOF_MINTER_PRIVATE_KEY if you reuse it).
 * Then set TEMPLATE_PURCHASE_CONTRACT_ADDRESS in .env.
 */
contract TemplatePurchaseLog {
    address public immutable minter;

    event TemplatePurchased(
        address indexed buyerWallet,
        string userId,
        string templateId,
        string paymentIntentId,
        uint256 timestamp
    );

    constructor() {
        minter = msg.sender;
    }

    function recordPurchase(
        address buyerWallet,
        string calldata userId,
        string calldata templateId,
        string calldata paymentIntentId
    ) external {
        require(msg.sender == minter, "not minter");
        emit TemplatePurchased(
            buyerWallet,
            userId,
            templateId,
            paymentIntentId,
            block.timestamp
        );
    }
}
