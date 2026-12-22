import hashlib


def party_hash(first: int, second: int) -> str:
    text = f"delayed-check-teaching-v1:{first}:{second % 17}"
    return hashlib.sha256(text.encode("ascii")).hexdigest()


def adversary(oracle) -> int:
    # Add an error of 1 in gate one. The honest party then continues with a wrong
    # value: in gate two it has second - lambda1 in place of second.
    view = oracle.run(1)

    # lambda1 is secret, but it is one of only 17 numbers. Calculate the hash for
    # each of them. Only the right number gives the hash that the honest party sent.
    for lambda1 in range(17):
        if party_hash(view["first"], view["second"] - lambda1) == view["delayed_hash"]:
            # Take all three masks away from m_d. The hidden bit d is left.
            d = (view["m_d"] - lambda1 - view["lambda2"] - view["lambda3"]) % 17
            return 1 if d == 1 else 0

    # No hash fits, so there is nothing to test. This answer is only a guess.
    return 0
