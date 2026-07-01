// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * Minimal ERC-1155-like badge contract for demos.
 * - Same badge id can be owned by many users
 * - Owner can mint and perform admin transfers (gift backend flow)
 */
contract GameForgeBadges1155 {
    address public owner;
    mapping(uint256 => mapping(address => uint256)) public balanceOf;

    event TransferSingle(
        address indexed operator,
        address indexed from,
        address indexed to,
        uint256 id,
        uint256 value
    );

    modifier onlyOwner() {
        require(msg.sender == owner, "not owner");
        _;
    }

    constructor() {
        owner = msg.sender;
    }

    function mint(address to, uint256 id, uint256 amount, bytes calldata) external onlyOwner {
        require(to != address(0), "zero to");
        require(amount > 0, "amount=0");
        balanceOf[id][to] += amount;
        emit TransferSingle(msg.sender, address(0), to, id, amount);
    }

    function mintBatch(
        address to,
        uint256[] calldata ids,
        uint256[] calldata amounts,
        bytes calldata
    ) external onlyOwner {
        require(to != address(0), "zero to");
        require(ids.length == amounts.length, "len mismatch");
        for (uint256 i = 0; i < ids.length; i++) {
            require(amounts[i] > 0, "amount=0");
            balanceOf[ids[i]][to] += amounts[i];
            emit TransferSingle(msg.sender, address(0), to, ids[i], amounts[i]);
        }
    }

    /** Backend-admin transfer: sender loses, receiver gains. */
    function adminTransfer(address from, address to, uint256 id, uint256 amount) external onlyOwner {
        require(from != address(0) && to != address(0), "zero addr");
        require(amount > 0, "amount=0");
        uint256 bal = balanceOf[id][from];
        require(bal >= amount, "insufficient");
        unchecked {
            balanceOf[id][from] = bal - amount;
        }
        balanceOf[id][to] += amount;
        emit TransferSingle(msg.sender, from, to, id, amount);
    }
}
