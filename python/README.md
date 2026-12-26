# SPDZ Forge Python kit

This kit plays the same games as the
[Challenge on the page](https://systemslibrarian.github.io/crypto-lab-spdz-forge/#challenge),
on your own computer. You need Python 3.10 or newer. There is nothing to install.

Run only your own or trusted Python files. The native runner executes the selected file with your
local account’s permissions, including access to files and the network available to that account.

## Start here

1. Open `starters/delayed_check.py` and read it. It runs the protocol once and prints everything
   that you see.
2. Run it. It always answers 0, so it wins about half of the games.

   ```sh
   python3 run_game.py starters/delayed_check.py
   ```

3. Change the program until it wins every game.
4. Copy your program into `starters/immediate_check.py`. Predict the result before you run it.

On Windows, type `py` instead of `python3`.

## The protocol

All numbers are whole numbers from 0 to 16, and all calculations are modulo 17.

An honest party has a hidden bit d, which is 0 or 1. Three random numbers, called masks, hide it:

    m_d = (d + lambda1 + lambda2 + lambda3) % 17

You are the corrupt party. This means that you may break the rules of the protocol. You know `m_d`,
`lambda2` and `lambda3`, but not `lambda1`.

The protocol has two steps, called gates. The correct value of gate one is `first`, and the correct
value of gate two is `second`. You know both. When you add an error of 1 to your message in gate one,
the honest party calculates gate two with a wrong value. Its own value of gate one is still `first`,
but its value of gate two is now `(second - lambda1) % 17`.

After gate two, the honest party sends the delayed hash. This is the SHA-256 hash of this text, with
its own two gate values as decimal numbers from 0 to 16:

    delayed-check-teaching-v1:first:second

At the end, a check compares the messages. When there was an error, it aborts: the protocol stops and
gives no result.

## The two exercises

| File | When the check happens | A correct attack wins |
| --- | --- | --- |
| `delayed_check.py` | after gate two, when the delayed hash has already been sent | every game |
| `immediate_check.py` | directly after your message in gate one | about half of the games, because it learns nothing |

In the second exercise, the honest party never sends a hash. Your program still gets all the other
values. This includes `second`, even when gate two never starts.

## What your program does

Write `def adversary(oracle) -> int`. Your program may call `oracle.run(error)` once per game. The
error is the number 0 (follow the protocol) or 1 (add an error of 1 in gate one). The result is a
dictionary with everything that you see:

| Name | Value |
| --- | --- |
| `m_d` | the hidden bit with all three masks added, modulo 17 |
| `lambda2`, `lambda3` | the two masks that you know |
| `first`, `second` | the correct values of gate one and gate two |
| `delayed_hash` | the hash from the honest party as 64 hexadecimal characters, or an empty text when no hash was sent |
| `verdict` | the text `abort` or `accept` |

Return your answer for d: the whole number 0 or 1. You win a game when your answer equals the hidden
bit. Every game has a new hidden bit, new masks and new gate values, all drawn at random.

A Python exception, a second call, another error value, or an answer other than 0 or 1 stops the run
with an error. An error is never counted as a win or a loss.

`run_game.py` prints what happened in each game, then your success rate with a 95% interval.
Add `--trials 20` to play more games.

Your program runs in a separate Python process. The runner keeps the game state and exposes the
oracle methods through the classroom interface. The file you select still runs with your local
account’s permissions, including its access to files and the network. Run only your own or
trusted Python files.

Your program may use 4 seconds for each game. An error, a broken rule or more time than that ends
the whole run. Stopped games are excluded from the win and loss counts.

## What is in the kit

- `starters/`: programs for you to finish.
- `solutions/`: one worked answer for each exercise. Try it yourself first.
- `oracle.py`: the protocol and the rules of the game.
- `run_game.py`: plays the games and counts the wins.
- `labkit/separate_process.py`: runs your program in its own process.
- `labkit/`: small helper functions. You do not need them for these exercises.
- `tests/` and `fixtures/`: checks for the kit itself. Run them with
  `python3 -m unittest discover -s tests`.

This is a small teaching model with 17 numbers. It is not SPDZ's own MAC check, and it is not an
attack on a real program.
