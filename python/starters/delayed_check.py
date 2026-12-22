import hashlib


def party_hash(first: int, second: int) -> str:
    """The hash that the honest party makes from its two gate values."""
    text = f"delayed-check-teaching-v1:{first}:{second % 17}"
    return hashlib.sha256(text.encode("ascii")).hexdigest()


def adversary(oracle) -> int:
    # 0 follows the protocol. 1 adds an error of 1 to your message in gate one.
    view = oracle.run(0)
    for name, value in view.items():
        print(name, "=", value)

    # TODO: find the hidden bit d.
    # You know that m_d is (d + lambda1 + lambda2 + lambda3) % 17.
    # You do not know d or lambda1.
    # Return 0 or 1. For now this always answers 0.
    return 0
