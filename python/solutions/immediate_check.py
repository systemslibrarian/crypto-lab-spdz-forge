import hashlib


def party_hash(first: int, second: int) -> str:
    text = f"delayed-check-teaching-v1:{first}:{second % 17}"
    return hashlib.sha256(text.encode("ascii")).hexdigest()


def adversary(oracle) -> int:
    # This is the attack from the first exercise. The check of gate one finds the
    # error immediately, and the protocol aborts before gate two.
    view = oracle.run(1)

    # The honest party never sent a hash, so delayed_hash is an empty text.
    # None of the 17 hashes is equal to it.
    for lambda1 in range(17):
        if party_hash(view["first"], view["second"] - lambda1) == view["delayed_hash"]:
            d = (view["m_d"] - lambda1 - view["lambda2"] - view["lambda3"]) % 17
            return 1 if d == 1 else 0

    # The program always ends here. The answer 0 is right only when d is 0:
    # in half of the games.
    return 0
