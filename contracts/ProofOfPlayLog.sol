// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * Minimal "badge" log for Proof-of-Play demos on Sepolia.
 * Deploy from Remix (Injected Provider — Sepolia) using the SAME account as PROOF_MINTER_PRIVATE_KEY in Nest.
 * After deploy, set PROOF_CONTRACT_ADDRESS in .env.
 */
contract ProofOfPlayLog {
    address public immutable minter;

    event BadgeMinted(
        address indexed to,
        uint256 indexed tokenId,
        string userId,
        string metadataUri
    );

    uint256 public nextTokenId = 1;
    mapping(uint256 => address) public ownerOf;
    mapping(uint256 => string) public tokenUri;

    constructor() {
        minter = msg.sender;
    }

    function mint(
        address to,
        string calldata userId,
        string calldata metadataUri
    ) external returns (uint256 tokenId) {
        require(msg.sender == minter, "not minter");
        require(to != address(0), "zero to");
        tokenId = nextTokenId++;
        ownerOf[tokenId] = to;
        tokenUri[tokenId] = metadataUri;
        emit BadgeMinted(to, tokenId, userId, metadataUri);
    }
}
