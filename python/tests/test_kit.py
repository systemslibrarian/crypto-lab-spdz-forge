"""Checks for the take-home kit. Run from this folder's parent: python3 -m unittest discover -s tests"""

import hashlib
import json
import subprocess
import sys
import tempfile
import unittest
from collections import Counter
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.dont_write_bytecode = True

import oracle  # noqa: E402
import run_game  # noqa: E402

FIXTURE = json.loads((ROOT / "fixtures" / "two-gates.json").read_text(encoding="utf-8"))
FILES = {"delayed-check": "delayed_check.py", "immediate-check": "immediate_check.py"}
FACTS = ["m_d", "lambda2", "lambda3", "first", "second", "delayed_hash", "verdict"]


def fixture_deal(row):
    return oracle.Deal(row["bit"], *(row[name] for name in ("lambda1", "lambda2", "lambda3", "first", "second")))


def all_deals():
    """All 34 combinations of the hidden bit and the missing mask lambda1."""
    return [oracle.Deal(bit, lambda1, 6, 14, 9, 2) for bit in (0, 1) for lambda1 in range(oracle.RING)]


def wins(source, exercise):
    """How many of the 34 deals this program wins."""
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / "program.py"
        path.write_text(source, encoding="utf-8")
        start = run_game.load_program(path)
    count = 0
    for deal in all_deals():
        game = oracle.Game(exercise, deal)
        count += game.finish(start()(game)).won
    return count


class ProtocolTests(unittest.TestCase):
    def test_the_openssl_fixture_is_reproduced(self):
        self.assertEqual(hashlib.sha256(b"abc").hexdigest(), FIXTURE["sha256_abc"])
        self.assertGreaterEqual(len(FIXTURE["deals"]), 10)
        for row in FIXTURE["deals"]:
            deal = fixture_deal(row)
            self.assertEqual(hashlib.sha256(row["hashed_text"].encode()).hexdigest(), row["delayed_hash"])
            self.assertEqual(oracle.party_hash(row["first"], row["second"] - row["offset"]), row["delayed_hash"])
            seen = {name: row[name] for name in FACTS}
            self.assertEqual(oracle.Game("delayed-check", deal).run(row["error"]), seen)
            self.assertEqual(oracle.Game("immediate-check", deal).run(row["error"]), {**seen, "delayed_hash": ""})

    def test_only_an_error_with_a_delayed_check_separates_the_two_bits(self):
        for exercise in oracle.EXERCISES:
            for error in (0, 1):
                views = {0: Counter(), 1: Counter()}
                for deal in all_deals():
                    views[deal.bit][json.dumps(oracle.Game(exercise, deal).run(error))] += 1
                if exercise == "delayed-check" and error == 1:
                    self.assertFalse(views[0].keys() & views[1].keys())
                else:
                    self.assertEqual(views[0], views[1], (exercise, error))


class GameTests(unittest.TestCase):
    def test_a_run_gives_the_seven_values_and_never_the_hidden_ones(self):
        for exercise in oracle.EXERCISES:
            self.assertEqual(list(oracle.create_game(exercise).run(1)), FACTS)
            game, errors = run_game.open_oracle(oracle.create_game(exercise))
            self.assertEqual(repr(game), "<oracle: run>")
            for hidden in ("_deal", "finish", "info"):
                with self.assertRaises(AttributeError):
                    getattr(game, hidden)
            self.assertEqual(errors, [])

    def test_an_answer_wins_exactly_when_it_is_the_hidden_bit(self):
        for exercise in oracle.EXERCISES:
            for bit in (0, 1):
                for guess in (0, 1):
                    result = oracle.Game(exercise, oracle.Deal(bit, 5, 6, 14, 9, 2)).finish(guess)
                    self.assertEqual((result.won, result.title), (guess == bit, "Right bit" if guess == bit else "Wrong bit"))
                    word = "and" if guess == bit else "but"
                    self.assertEqual(
                        result.detail,
                        f"The hidden bit was {bit}, {word} your program answered {guess}. "
                        "Your program did not call oracle.run(), so it saw nothing of this game.",
                    )

    def test_the_result_says_what_the_check_did(self):
        rows = (
            ("delayed-check", 1, "The final check found your error and aborted, but the delayed hash was sent before that."),
            ("delayed-check", 0, "You followed the protocol, so the final check accepted."),
            ("immediate-check", 1, "The check of gate one found your error and aborted before gate two. No delayed hash was sent."),
            ("immediate-check", 0, "You followed the protocol, so every check accepted. No delayed hash was sent."),
        )
        for exercise, error, sentence in rows:
            game = oracle.Game(exercise, oracle.Deal(1, 5, 6, 14, 9, 2))
            game.run(error)
            self.assertEqual(game.finish(1).detail, f"The hidden bit was 1, and your program answered 1. {sentence}")

    def test_every_game_has_new_values(self):
        deals = [oracle.create_game("delayed-check")._deal for _ in range(64)]
        self.assertEqual({deal.bit for deal in deals}, {0, 1})
        for name in ("lambda1", "lambda2", "lambda3", "first", "second"):
            values = {getattr(deal, name) for deal in deals}
            self.assertGreater(len(values), 4, name)
            self.assertLessEqual(values, set(range(17)))

    def test_the_bit_and_each_number_have_their_own_fair_draw(self):
        # If two of these values came from one draw, a program could calculate lambda1 without the hash.
        with mock.patch("oracle.secrets.randbelow", side_effect=[1, 3, 6, 14, 9, 2]) as draw:
            deal = oracle.create_game("delayed-check")._deal
        self.assertEqual(deal, oracle.Deal(1, 3, 6, 14, 9, 2))
        self.assertEqual([call.args for call in draw.call_args_list], [(2,)] + [(17,)] * 5)

    def test_only_the_two_exercises_exist(self):
        self.assertEqual(oracle.EXERCISES, ("delayed-check", "immediate-check"))
        with self.assertRaises(ValueError):
            oracle.create_game("joint-check")

    def test_wrong_errors_a_second_run_and_wrong_answers_stop_the_game(self):
        for exercise in oracle.EXERCISES:
            for wrong in ((), (None,), (True,), (False,), ("1",), (2,), (-1,), (0.5,), ([1],), (1, 1), (b"\x01",)):
                with self.assertRaises(TypeError, msg=repr(wrong)):
                    oracle.create_game(exercise).run(*wrong)
            for number in (0, 1, 1.0):  # JSON, which the page uses, does not separate 1.0 from 1
                self.assertEqual(oracle.create_game(exercise).run(number)["verdict"], "abort" if number else "accept")
            game = oracle.create_game(exercise)
            game.run(0)
            with self.assertRaisesRegex(RuntimeError, "allows 1 oracle call"):
                game.run(1)
            for wrong in (None, "1", 2, -1, 1.0, [1], (0,), b"\x01"):
                with self.assertRaises(TypeError, msg=repr(wrong)):
                    oracle.create_game(exercise).finish(wrong)
            with self.assertRaisesRegex(TypeError, "finished without returning anything"):
                oracle.create_game(exercise).finish(None)
            self.assertEqual(oracle.Game(exercise, all_deals()[-1]).finish(True).title, "Right bit")

    def test_a_program_cannot_go_on_after_it_broke_a_rule(self):
        def stubborn(game):
            game.run(0)
            try:
                game.run(1)
            except RuntimeError:
                pass
            return 0

        with self.assertRaisesRegex(RuntimeError, "Over budget"):
            run_game.play(stubborn, "delayed-check")


class ProgramTests(unittest.TestCase):
    def test_the_solution_wins_every_deal_and_the_control_wins_half(self):
        solution = (ROOT / "solutions" / FILES["delayed-check"]).read_text(encoding="utf-8")
        control = solution.replace("oracle.run(1)", "oracle.run(0)")  # the same program without the error
        self.assertNotEqual(control, solution)
        self.assertEqual(wins(solution, "delayed-check"), 34)
        self.assertEqual(wins(control, "delayed-check"), 17)

    def test_with_the_immediate_check_the_same_program_wins_half(self):
        for exercise, name in FILES.items():
            source = (ROOT / "solutions" / name).read_text(encoding="utf-8")
            self.assertEqual(wins(source, "immediate-check"), 17, exercise)

    def test_the_command_line_picks_the_exercise_and_counts(self):
        for folder, name, line in (
            ("solutions", "delayed_check.py", r"delayed-check: 10/10 wins"),
            ("solutions", "immediate_check.py", r"immediate-check: \d+/10 wins"),
            ("starters", "delayed_check.py", r"delayed-check: \d+/10 wins"),
            ("starters", "immediate_check.py", r"immediate-check: \d+/10 wins"),
        ):
            command = [sys.executable, "-B", str(ROOT / "run_game.py"), str(ROOT / folder / name)]
            done = subprocess.run(command, capture_output=True, text=True, check=True)
            self.assertRegex(done.stdout, line)


if __name__ == "__main__":
    unittest.main()
