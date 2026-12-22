def adversary(oracle) -> int:
    # In this exercise, your message in gate one is checked before gate two starts.
    # Then delayed_hash is an empty text, because no hash is sent.
    view = oracle.run(1)
    for name, value in view.items():
        print(name, "=", repr(value))

    # TODO: replace this program with your program from the first exercise.
    # First predict how often it wins when the check is immediate.
    # Return 0 or 1. For now this always answers 0.
    return 0
