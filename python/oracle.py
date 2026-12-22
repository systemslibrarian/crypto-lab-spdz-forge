"""The SPDZ Forge game: learn a hidden bit before the protocol aborts.

An honest party has a hidden bit d. You are the corrupt party in a small protocol with two
gates. You may add an error of 1 to your message in gate one. A check always finds the error,
and the protocol aborts. The question is what you see before that.

This file is a separate Python version of the game on the page. It uses only the Python
standard library. The protocol is a toy with numbers from 0 to 16, for this classroom game only.
"""

import hashlib
import secrets
from collections import namedtuple

EXERCISES = ("delayed-check", "immediate-check")
RING = 17
RUN_LIMIT = 1

Deal = namedtuple("Deal", "bit lambda1 lambda2 lambda3 first second")
Result = namedtuple("Result", "won title detail")


def party_hash(first, second):
    """The hash that the honest party sends after gate two."""
    text = f"delayed-check-teaching-v1:{first}:{second % RING}"
    return hashlib.sha256(text.encode("ascii")).hexdigest()


def draw_deal():
    """A new hidden bit, three new masks and the correct values of both gates."""
    return Deal(secrets.randbelow(2), *(secrets.randbelow(RING) for _ in range(5)))


def run_gates(deal, exercise, error):
    """Run the protocol once and return everything that the corrupt party sees."""
    # An error in gate one gives the honest party a wrong value in gate two.
    honest_second = deal.second - error * deal.lambda1
    return {
        "m_d": (deal.bit + deal.lambda1 + deal.lambda2 + deal.lambda3) % RING,
        "lambda2": deal.lambda2,
        "lambda3": deal.lambda3,
        "first": deal.first,
        "second": deal.second,
        # With the immediate check, no party ever sends a hash after gate two.
        "delayed_hash": party_hash(deal.first, honest_second) if exercise == "delayed-check" else "",
        "verdict": "abort" if error else "accept",
    }


def describe_run(exercise, error):
    """What happened in the run, in one or two sentences."""
    if error is None:
        return "Your program did not call oracle.run(), so it saw nothing of this game."
    if exercise == "delayed-check":
        if error:
            return "The final check found your error and aborted, but the delayed hash was sent before that."
        return "You followed the protocol, so the final check accepted."
    if error:
        return "The check of gate one found your error and aborted before gate two. No delayed hash was sent."
    return "You followed the protocol, so every check accepted. No delayed hash was sent."


class Game:
    """One fresh game. Your program receives this object as `oracle`."""

    def __init__(self, exercise, deal=None):
        if exercise not in EXERCISES:
            raise ValueError(f"choose one of: {', '.join(EXERCISES)}")
        self._exercise = exercise
        self._deal = deal or draw_deal()
        self._runs = 0
        self._error = None

    def run(self, *arguments):
        """Run the protocol. The error is 0 (follow the protocol) or 1 (add 1 in gate one)."""
        self._runs += 1
        if self._runs > RUN_LIMIT:
            raise RuntimeError(
                f"Over budget: this game allows {RUN_LIMIT} oracle call, "
                f"and your program made call number {self._runs} (oracle.run)."
            )
        error = arguments[0] if len(arguments) == 1 else None
        # As on the page, 1.0 is the number 1, but True is not a number.
        if isinstance(error, bool) or not isinstance(error, (int, float)) or error not in (0, 1):
            raise TypeError(
                "oracle.run(error) needs one whole number: 0 to follow the protocol, "
                "or 1 to add an error of 1 in gate one."
            )
        self._error = int(error)
        return run_gates(self._deal, self._exercise, self._error)

    def finish(self, answer):
        if answer is None:
            raise TypeError("adversary(oracle) finished without returning anything. End it with return 0 or return 1.")
        # As on the page, True counts as 1 and False counts as 0.
        if not isinstance(answer, int) or answer not in (0, 1):
            raise TypeError("adversary(oracle) must return the whole number 0 or 1: your answer for the hidden bit d.")
        guess, bit = int(answer), self._deal.bit
        won = guess == bit
        return Result(
            won,
            "Right bit" if won else "Wrong bit",
            f"The hidden bit was {bit}, {'and' if won else 'but'} your program answered {guess}. "
            + describe_run(self._exercise, self._error),
        )


def create_game(exercise):
    return Game(exercise)
