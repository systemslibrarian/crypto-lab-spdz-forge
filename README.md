# SPDZ Forge

**Malicious-secure arithmetic MPC · Beaver triples · MACs**

Three parties multiply secret-shared numbers. A MAC check helps decide whether to accept the result or abort. A bounded research extension also shows why that correctness check can become a privacy oracle if an implementation mixes values authenticated under different reconstructed MAC keys.

## What It Is

An interactive, browser-only demo of **SPDZ** (Damgård–Pastro–Smart–Zakarias, 2012): additive secret sharing over the prime field **F_p with p = 2⁶¹ − 1** (the Mersenne field real frameworks like MP-SPDZ use), **Beaver multiplication triples** with a strict offline/online split, and **information-theoretic MACs** — every share carries a share of α·x under a global MAC key α that no party holds.

**Semi-honest** security assumes parties follow the protocol. The SPDZ protocol protects the specified computation against active deviations under its assumptions, even when all but one party are corrupt. The check can reject a candidate result and cause an abort. It does not identify a responsible party, establish that all parties followed the protocol, or validate their private inputs.

The page also has a **Challenge**: students write a Python program that plays the corrupt party in the Z₁₇ two-gate trace, learns a hidden bit before the protocol aborts, and is measured over many fresh games. A second exercise runs the same program against an immediate check.

All arithmetic on the page is genuine field arithmetic in BigInt, with shares drawn from the platform CSPRNG. **This is a teaching demo, not production crypto**: the three "parties" run in one browser tab, and triples/shares come from a trusted dealer (see *What's real vs modeled* below).

## Exhibits

1. **Local addition** — once x and y are shared, each party adds its two shares locally. Opening x + y combines the three result shares. **Share & add** performs both operations in one click and displays the opened sum. A recipient who already knows x can subtract it from the opened sum to get y.
2. **The Beaver triple** (headline #1) — a stepped animation of one real multiplication: fetch a preprocessed (a, b, c = a·b), open d = x − a and e = y − b **as authenticated (MAC-checked) openings**, combine locally via c + d·b + e·a + d·e. Party P₀ adds d·e to its value share once. Each party adds αᵢ·d·e to its MAC share. **Break it yourself, twice:** (a) reuse the spent triple for a second multiplication and watch the public wire leak x − x′ (with a fresh triple, the same difference is one-time-pad noise); (b) lie during the d opening and see why opening authentication is load-bearing — parties who skip it compute z′ = xy + δy carrying a *perfectly valid MAC*, while SPDZ aborts at the opening itself.
3. **The MAC check** (headline #2) — you play the malicious party P₁: edit your shares, then open the *same tampered shares* in both protocols side by side. Semi-honest: the wrong answer is **accepted** and rendered as **ALARM**. SPDZ: the MAC check fails, the parties **abort**, and the abort is rendered as the system *working*. **Both** shares are editable — the value share *and* the MAC share γ(x)₁ — because the abort message names the winning move ("shift your MAC share by α·Δ") and the panel prints α in the clear. Set the MAC shift to α·Δ and Σσᵢ lands on exactly zero: a forged value carrying a valid MAC, accepted in silence. That is the guarantee stated precisely rather than broken — the check is worth exactly as much as α is secret, and you can only compute α·Δ here because this tab plays the dealer. An advanced break-it attacks the check itself: send your check share σ *last* and cancel the sum — it works against an unordered check (the 1/p bound is simply false there) and dies against the commit-then-open transcript (real SHA-256 commitments over random nonces). Cryptographic result and security verdict are separate indicators throughout.
4. **Off-Key: when abort leaks a secret** — a bounded three-party trusted-dealer adaptation of Keller, Navot and Tyagi's attack. The same request runs against (a) a key-bound α context, where the check residue is Δ(g−d) and d is already public, and (b) an inconsistent context with the input under α and multiplication mask/check under β=α+Δ, where the residue becomes Δ(g−y). The original unmasked check recovers y; a fresh-nonzero-μ masked check reveals only whether y=g, which identifies y in the explicitly promised one-bit fixture. A private affine output, an ordinary wrong-share control, and a same-context repair keep privacy leakage distinct from correctness detection.
5. **When an abort comes too late (adjacent MPC family)** — a separate bounded Z₁₇ trace illustrates [Brüggemann and Schneider, *When Trying to Catch Cheaters Breaks the MPC*, EUROCRYPT 2026](https://encrypto.de/papers/BS26.pdf), §3.3. Choose a hidden bit, inject +1 in a first-gate message, then compare immediate verification, delayed separate hashes, and a joint delayed verdict. The attacker knows a masked value and two mask shares. A dependent SHA-256 hash over synthetic message fields permits a 17-candidate search for the missing share, and hence the bit, even though a later check aborts. This is an isolated information-flow adaptation, **not** the Trident/Fantastic Four/Quad protocol or SPDZ's MAC check. The joint row depicts the verdict boundary described in §3.5; it does not implement the paper's secure joint-check functionality or prove security of any deployment.
6. **The MAC key that leaked through a rushing check** — "no party holds α" is a statement about the protocol; this exhibit runs what two of three analysed frameworks did to it. Source: Kyster, Huss Nielsen, Oechsner and Scholl, *Rushing at SPDZ: On the Practical Security of Malicious MPC Implementations*, §3.1–§3.2. **Check 1 (the leak):** corrupt P₁ opens x + 1, so the check will fail; it commits to junk, waits for the honest parties to open their check shares, and computes α = −Σσᵢ from them and its own share — then withholds its opening, so the check hangs instead of aborting. **Check 2 (the forgery):** in a computation still in flight, f(x, y) = (x·r)·y with P₁'s input x = 0, P₁ adds 1 to its share of [x·r] and α to the MAC share; every later MAC check passes and the opened "result" is y, honest P₀'s input. **The fix:** run the checks strictly one after another and release nothing until a check completes — in either order check 2 then aborts — or use the paper's masked MAC check. [Section 5.2.2, Figure 4 and Appendix B](https://opencryptology.org/2025/789.pdf#page=10) analyze the protection against MAC-key leakage with a common MAC key across threads and the paper's preprocessing assumptions. The classroom check models check ordering in one tab. With inconsistent preprocessing keys, the separate Off-Key result still allows selective failure under a masked check ([§§4.3–4.4](https://opencryptology.org/2026/2533.pdf#page=8)). A second card runs the batched "what if" from Huang, *Challenge Binding in FRESCO SPDZ2k: A Message-Level Case Study* (2026): if the batch coefficients are known before the shares are sent, the shift e = (r₂, −r₁) leaves the weighted check at zero and two wrong outputs are released; with coefficients drawn after the values are fixed (this lab's stated rule, and the SPDZ paper's) the same shift aborts. The paper's two printed residues, 11202993594072244072 and 735198847291711055, are recomputed from its recorded output pairs and labelled as the paper's figures.
7. **Offline vs online** — a shared live bank for the ordinary Beaver walkthrough and the variance circuit. Starting a Beaver run withdraws one triple before the walkthrough reveals any steps. Variance withdraws four together before computation. The counter tracks withdrawals, while the variance output separately counts completed multiplication transcripts. Research exercises can use their own triples.
8. **Three hospitals compute a variance** — a circuit that squares shared inputs, opens neither intermediate sum separately and returns the authenticated integer numerator M = n·Σv² − (Σv)². Dividing M by n² in the clear gives the population variance. The browser independently averages squared distances from the mean using the plaintext inputs. The sibling [silent-tally](https://systemslibrarian.github.io/crypto-lab-silent-tally/) computes sums. The final opening reconstructs a candidate numerator before checking it. A failed masked opening during multiplication stops the run before the numerator is opened. An abort prevents accepting a statistic and leaves any information already seen intact. Even an accepted statistic can disclose information about inputs. A variance of zero tells each hospital that the other counts equal its own. For a nonzero example, both (0, 0, 1) and (3, 3, 4) have variance 2/9. The statistic alone does not distinguish these two sets of counts.
9. **Challenge** — write your own attack in Python and measure it (see below).

## Challenge: learn a hidden bit before the abort

This part uses the Z₁₇ model of exhibit 5. All numbers are whole numbers from 0 to 16, and all calculations are modulo 17. An honest party has a hidden bit d. Three random masks hide it: m_d = d + λ₁ + λ₂ + λ₃. The student's program is the corrupt party. It knows m_d, λ₂, λ₃ and the correct values of two gates, `first` and `second`. When it adds an error of 1 in gate one, the honest party still has `first` in gate one, but it has `second` − λ₁ in gate two. It then hashes its own two values with SHA-256.

- **What the student writes:** `def adversary(oracle) -> int`. The program may call `oracle.run(error)` once per game, where the error is 0 (follow the protocol) or 1 (add an error of 1 in gate one).
- **What the program receives:** a dictionary with `m_d`, `lambda2`, `lambda3`, `first`, `second`, `delayed_hash` (hexadecimal text, or an empty text when no hash was sent) and `verdict` (`abort` or `accept`).
- **How a game is won:** the program returns the whole number 0 or 1, and it equals d. Every game has a new hidden bit, new masks and new gate values. An abort does not change the result of the game.
- **What stops a run:** an exception, a second call, another error value, an answer other than 0 or 1, or more than 4 seconds for one game. A stopped game counts neither as a win nor as a loss.

| Exercise | Program | Predicted result |
| --- | --- | --- |
| Delayed check | the starter, which always answers 0 | half of the games, signed advantage 0 |
| Delayed check | the worked attack: add the error, then try all 17 values of λ₁ | every game, signed advantage 1 |
| Delayed check | the same program without the error | half of the games, signed advantage 0 |
| Immediate check | the worked attack without changes | half of the games, signed advantage 0 |

With the immediate check, no hash is sent. The program can calculate only m_d − λ₂ − λ₃ = d + λ₁. This value is uniform for both hidden bits, so no program can do better than a guess.

The Challenge is a small teaching model. It says nothing about SPDZ's own MAC check or about a real framework.

**Python kit:** the page offers `spdz-forge-python-kit.zip` with the same games for a student's own computer. It needs Python 3.10 or newer and no other package. Run only your own or trusted Python files. The native kit executes them with your local account’s permissions. The source is in [`python/`](python/), with starters, worked solutions, a command that plays the games, and its own tests.

## When to Use It

- To see why "the parties follow the protocol" is a real assumption with a real price, and what removing it costs.
- To understand Beaver triples: why multiplication needs preprocessing and why each masked opening alone reveals no information about its input when its mask is independent, uniform, secret, and used once. The published result can still reveal information about the inputs.
- To learn what "abort" does and does not give you.
- **Do NOT use it** to run actual multi-party computations: there is one browser tab, one memory space, and a trusted dealer. Nothing here protects real secrets.

## Live Demo

**<https://systemslibrarian.github.io/crypto-lab-spdz-forge/>**

Share and add secrets, step through a Beaver multiplication, reuse a triple to cause a genuine leak, tamper with your own share and watch semi-honest MPC swallow the lie while SPDZ aborts, compare bound and inconsistent MAC-key contexts, drain and refill the triple bank, and run a three-hospital variance.

## What's Real vs Modeled

**Real:** field arithmetic (BigInt over p = 2⁶¹ − 1, uniform rejection sampling from `crypto.getRandomValues`), additive sharing, MAC shares and Beaver's identity. Addition directly reconstructs its sum. Ordinary Beaver and variance openings check the MAC residue Σσᵢ locally, including d and e. A separate MAC exhibit models the ordering of a distributed check-share exchange with SHA-256 commitments over random nonces. The lab runs all parties in one tab. A retry after a bank shortage uses the currently available triples and deals a new batch only if the bank is still short.

**Modeled (stated in-page):** triples and shares come from a **trusted dealer** — the SHE/MASCOT offline phase is not built; opened values are checked individually rather than batched by random linear combination (the paper draws batch coefficients after the opened values are fixed); all parties share one tab, so the commitment round models *message ordering*, not a real network, and network adversaries (scheduling, replay) are out of scope. The Off-Key extension adapts the paper's two-party attack to this lab's three-party shares and one unbatched blind opening (λ=1). It computes z=μ·residual directly and samples μ from Fₚ*; the paper samples uniformly from Fₚ, so μ=0 gives a 1/p false-zero event that this bounded exact-predicate fixture removes. It does not implement the distributed multiplication triple that hides μ, the full private-affine MPC circuit, persistence, cross-process state, or any evaluated framework.

**Scope of the check:** The lab can abort on a MAC inconsistency. An abort reports an inconsistency without identifying its cause, the correct result or a responsible party. In the simplified single-value field calculation, fix a nonzero change to the value and fix the claimed MAC change independently of a hidden uniform key α. Exactly one key out of p makes the residue zero, so the probability is 1/p ≈ 4.3×10⁻¹⁹ under those assumptions. This calculation is separate from the bound for a published batched protocol.

### MAC-key consistency and the bounded Off-Key extension — October 25, 2026

[Keller, Navot and Tyagi, *Off-Key: Inconsistent MAC Keys Compromise Privacy in SPDZ-Family MPC*, ePrint 2026/2533](https://eprint.iacr.org/2026/2533) is a **preprint with demonstrated, attack-model-conditional results**. All shares and preprocessing used together must be authenticated under the same reconstructed global MAC key. Individual parties' additive key shares normally differ; that is not the bug. The bug is mixing material under α with material under β=α+Δ. The authors report privacy attacks against evaluated implementations that violated this requirement across batches, threads or process runs: depending on the MAC check, a corrupt party can recover a shared secret or test guesses through selective failure. This does not break SPDZ's theoretical guarantees or establish that every current version of those frameworks is vulnerable.

The main lab already uses one in-memory key (`src/ui/state.ts`) for inputs and all triple-bank refills. The research extension deliberately isolates a second context and executes the paper's core blind-opening equations over the lab's real shares. Its same-context control computes Δ(g−d); its inconsistent context computes Δ(g−y). The attacker request is built without y or honest state, while a separately labeled omniscient view independently checks the deductions. With the original unmasked check the visible residue recovers y. With the bounded masked check, a fresh non-zero μ preserves only zero/non-zero; one query tests y=g, and the explicit bit promise makes that enough to infer y. For a general field secret, one failed guess only rules out that guess.

This remains a **three-party trusted-dealer algebraic adaptation**, not a framework reproduction. It does not implement the paper's two-party preprocessing protocols, distributed masked multiplication, batching coefficients, persistent key bindings, threads, restarts, or network behavior. The same-context comparison models the restored assumption by producing the blind mask under α; it is protocol state, not a client-side validation rule. A real fix preserves and reuses the preprocessing protocol's key-binding state and discards affected state after abort, as described in §5.

**Source record:** reviewed the manuscript copy of Keller, Navot and Tyagi, *Off-Key: Inconsistent MAC Keys Compromise Privacy in SPDZ-Family MPC* (2026), ePrint 2026/2533, created 2026-10-17, SHA-256 `578bda70467f3d658c0011a08c419c37d0f5a987d0e580705c9770c24d5ab0f3`, specifically §§3, 3.2, 4.1–4.5, 5 and 5.1. The paper itself, rather than its abstract, supplies the residual identities, attacker observations, private affine example, and key-binding mitigation used here.

### Threat-model matrix

| Property | This lab | Full SPDZ-family deployment |
| --- | --- | --- |
| Field / share / MAC algebra | Implemented (BigInt, CSPRNG) | Implemented |
| Corruption threshold | The SPDZ theorem allows up to n−1 corruptions; this page executes one designated cheater at a time | Up to n−1, per family variant and setup |
| Input protocol | Trusted dealer shares inputs | Authenticated input procedure |
| Triple generation | Trusted dealer | SHE- or OT-based preprocessing with sacrifice checks |
| Opening authentication | Addition reconstructs directly. Beaver and variance use local MAC residue checks, including d and e. | Protocol authenticates openings, with timing defined by the variant. |
| MAC-key consistency | Main path: one in-memory key. Isolated research fixture: deliberate α/β mismatch plus a same-context control | Preserve key-binding state across all values and preprocessing used together |
| MAC-check ordering | Separate SHA-256 commitment exhibit. Ordinary local checks have no commitment round. | Network protocol with commitments in the online batched check |
| Batched checking | Individual checks on authenticated paths | Random linear combination in batched variants |
| Network, scheduling, replay | Not modeled (one browser tab) | Required |
| Fairness / guaranteed output | Not provided — abort only | Generally abort, not guaranteed output |
| Identifiable abort | Not provided (named, not built) | Separate stronger variants |

## What Can Go Wrong

- **Triple reuse** — the "d leaks nothing" argument requires a to be secret, uniform and single-use. With a fresh independent mask the public difference is uniform for fixed inputs and a fixed first mask. It matches the true input difference with probability 1/p. One match cannot establish reuse.
- **Skipping the MAC check** — the direct-reconstruction column only adds the shares and accepts their sum. Matching the classroom value does not establish integrity. The other column illustrates a local SPDZ-style check, while the published protocol also defines preprocessing and how parties communicate.
- **Trusting the dealer** — in this demo the dealer is honest by fiat; a malicious dealer could deal c ≠ a·b or leak α. Real SPDZ replaces the dealer with heavy cryptography (SHE + ZK proofs, or OT à la MASCOT).
- **Mixing authentication contexts** — a check can still detect incorrect arithmetic while its success/failure leaks a private predicate. Preserve the preprocessing protocol's key-binding state across every batch, thread and restart whose material may be combined; plaintext key shares alone do not provide that binding.
- **Letting two MAC checks run at once** — a failed check's opened shares sum to −α·(error), so a corrupt party that opens last learns α and, by never opening, keeps the check from formally failing. If a second check is still live the key is spent there. Kyster et al. found this in MP-SPDZ and SCALE-MAMBA; MP-SPDZ has since been patched by making the affected computations sequential, and SCALE-MAMBA is unmaintained and has not been. (FRESCO does not run output checks in parallel and was affected by a different, commitment-related issue, also since patched.) After any abort that may be cheating, discard everything authenticated under that key.
- **Fixing batch coefficients before the shares are sent** — a random-linear-combination check is only random to someone who commits to their openings before seeing the coefficients.


## Real-World Usage

SPDZ-family protocols are implemented in research and production-grade frameworks — [MP-SPDZ](https://github.com/data61/MP-SPDZ) (whose Mersenne61 backend uses this exact field) and [SCALE-MAMBA](https://github.com/KULeuven-COSIC/SCALE-MAMBA) implement them directly — and the offline/online architecture (bank expensive input-independent material, keep the input-dependent phase cheap) is the standard shape of maliciously secure arithmetic MPC in settings where participants are competitors and semi-honest trust is not on the table. No throughput numbers are quoted here on purpose: performance claims are meaningless without hardware, network, security parameters, party count, and preprocessing backend, so consult the papers below for benchmarks in context.

## References

- Damgård, Pastro, Smart, Zakarias — [Multiparty Computation from Somewhat Homomorphic Encryption](https://eprint.iacr.org/2011/535) (CRYPTO 2012). The SPDZ protocol: information-theoretic MACs, offline/online split, active security with up to n−1 corruptions.
- Beaver — [Efficient Multiparty Protocols Using Circuit Randomization](https://link.springer.com/chapter/10.1007/3-540-46766-1_34) (CRYPTO 1991). The multiplication triple.
- Keller, Orsini, Scholl — [MASCOT](https://eprint.iacr.org/2016/505) (CCS 2016). OT-based triple generation (named in-page, not built).
- Keller, Pastro, Rotaru — [Overdrive](https://eprint.iacr.org/2017/1230) (EUROCRYPT 2018). Faster SHE-based preprocessing (named in-page, not built).
- [MP-SPDZ](https://github.com/data61/MP-SPDZ) — corroborating implementation: its `MAC_Check` performs the commit-then-open, batched check this lab teaches the single-value case of.
- Keller, Navot, Tyagi — [Off-Key: Inconsistent MAC Keys Compromise Privacy in SPDZ-Family MPC](https://eprint.iacr.org/2026/2533) (2026 preprint). The inconsistent-key residuals, selective-failure attack, private affine example, and key-binding mitigation adapted in the research extension.

Original SPDZ (2012) is distinguished throughout from later SPDZ-family work — MASCOT and Overdrive are separate constructions, named where relevant and explicitly out of scope.

## How to Run Locally

```bash
npm ci
npm run dev        # Vite dev server
npm test           # Python kit tests, then Vitest unit tests + KATs
npm run build      # typecheck + production build
npm run test:a11y  # behavior + dark-theme WCAG 2.1 AA gate at desktop/380px (port 4352)
npm run test:mutations # replay three focused Off-Key mutations; each owning test must fail
npm run test:challenge-mutations # replay the deliberate mistakes in the Challenge game; each owning test must fail
```

## Build & Verify

- **104 Vitest unit tests** across 11 files (`src/**/*.test.ts`), covering field arithmetic, share/open round trips, MAC accept/reject for every party and delta, the exact identity the MAC panel reports (Σσᵢ = macΔ − α·Δ, so only the precise forgery passes and a MAC-only edit still aborts), Beaver correctness on typical/boundary/randomized operands, single-use enforcement, the triple-reuse leak, the semi-honest vulnerable path *exhibiting* the flaw, the y = 0 case where the opening lie is absorbed and the product stays correct (SPDZ aborts anyway), the session-key consistency control, and the variance circuit incl. fail-closed edge cases — plus the adversarial message boundaries: tampered d and e openings abort; a regression test proves a final-only check would miss the opening attack (z′ = xy + δy verifies); the σ-last-sender cancellation succeeds against the unordered check and fails against commit-then-open; equivocation after commitment is caught; commitments are binding on value and nonce. Eleven Off-Key tests independently verify both residual formulas, same-context/non-leakage controls, unmasked recovery, masked bit inference, the private affine view, ordinary corruption, all bit/guess combinations, and fail-closed input bounds. Thirteen Challenge tests cover the win condition, the limits, the fresh random values and everything that a student's program sees. They play all 34 combinations of the hidden bit and λ₁: the worked attack wins all of them with the delayed check, and 17 of them without the error or with the immediate check.
- **20 Python tests** (`python/tests/test_kit.py`) check the take-home kit. The kit and the page must both reproduce `python/fixtures/two-gates.json`, whose values come from shell arithmetic and OpenSSL.
- **16 known-answer assertions** in `src/spdz/kats.test.ts`. SPDZ is a paper, not an RFC — it publishes no test vectors — so the KATs are (a) closed-form Mersenne-61 field identities derived independently on paper, and (b) fixed-randomness protocol vectors with every share, MAC, and transcript value hand-computed from the SPDZ equations and pinned as literals.
- **24 functional browser tests** (`e2e/behavior.spec.ts`) assert the real arithmetic, abort semantics, the no-attribution rule for aborts, triple-bank accounting, fail-closed behavior, Off-Key attacker/teaching view separation, matching and rejected selective-failure guesses, the same-context repair, and evidence retirement after editable controls change against the production build. Fifteen more browser tests (`e2e/challenge.spec.ts`) run student programs in the Challenge panel.
- **3 focused mutations** (`scripts/mutations.mjs`) remove the β-authenticated attack mask, move the repaired mask into β, or omit Δ·g from the attack request. Each named owning test must turn red, and the script restores the source byte-for-byte and reruns the clean control.
- **45 deliberate mistakes in the Challenge game** (`scripts/challenge-mutations.mjs`) each change one rule, one disclosed value or one message. The named test must fail for each of them. The last results are in `mutation-evidence-challenge.json`.
- **Accessibility gate:** `@axe-core/playwright` scans the dark-only production build at desktop and 380px widths, scanning the ALARM/ABORT variants *while they are rendered* and then the accepted variants that replace them; zero WCAG 2.1 A/AA violations required. Pull requests run the same gate (`ci.yml`); the GitHub Pages deploy is blocked if unit tests, the typechecked build, or the browser gate fail.

---

*Part of the [Crypto Lab](https://crypto-lab.systemslibrarian.dev/) suite.*

*"So whether you eat or drink or whatever you do, do it all for the glory of God." — 1 Corinthians 10:31*

## Further reading

<!-- BEGIN GENERATED FURTHER READING -->

The research papers and specifications behind this lab: where each construction comes from, the attacks and analyses that test it, and the standards it follows. Each note says what that source adds to this lab.

- **Original SPDZ paper.** Ivan Damgård, Valerio Pastro, Nigel P. Smart, Sarah Zakarias. Multiparty Computation from Somewhat Homomorphic Encryption. Advances in Cryptology – CRYPTO 2012, LNCS 7417, pp. 643–662, 2012. [doi:10.1007/978-3-642-32009-5_38](https://doi.org/10.1007/978-3-642-32009-5_38). The protocol this lab is named after: a preprocessing phase that is independent of the function and the inputs, then an online phase secure against an active adversary who corrupts up to n−1 of the n players; the paper builds its preprocessing from somewhat homomorphic encryption, which this lab replaces with a trusted dealer.
- **Original multiplication-triple paper.** Donald Beaver. Efficient Multiparty Protocols Using Circuit Randomization. Advances in Cryptology — CRYPTO ’91, pp. 420–432, 1992. [doi:10.1007/3-540-46766-1_34](https://doi.org/10.1007/3-540-46766-1_34). Beaver’s circuit-randomization paper, the source of the preprocessed multiplication triples that Exhibit 2 spends to multiply two shared values.
- **MAC check that keeps the key secret.** Ivan Damgård, Marcel Keller, Enrique Larraia, Valerio Pastro, Peter Scholl, Nigel P. Smart. Practical Covertly Secure MPC for Dishonest Majority – Or: Breaking the SPDZ Limits. Computer Security – ESORICS 2013, pp. 1–18, 2013. [doi:10.1007/978-3-642-40203-6_1](https://doi.org/10.1007/978-3-642-40203-6_1). Its new online phase checks MAC’d values without revealing the MAC key, so preprocessed data no longer has to be recomputed after one function evaluation; Exhibit 3 runs a check of this kind, and Exhibit 6 shows how running two of them at once can leak the key.
- **Inconsistent MAC keys as a privacy leak.** Marcel Keller, Sela Navot, Nirvan Tyagi. Off-Key: Inconsistent MAC Keys Compromise Privacy in SPDZ-Family MPC. IACR Cryptology ePrint Archive, Paper 2026/2533, 2026 (preprint). [IACR ePrint 2026/2533](https://eprint.iacr.org/2026/2533). Reports privacy attacks on evaluated implementations that combine values and preprocessing authenticated under different MAC keys, where the accept or abort of the MAC check lets a corrupt party recover a secret or test a guess; Exhibit 4 adapts its residuals to this lab’s three parties.
- **Attack on delayed consistency checks.** Andreas Brüggemann, Thomas Schneider. When Trying to Catch Cheaters Breaks the MPC: Breaking and Fixing Delayed Consistency Checks in Trident, Fantastic Four, SWIFT, and Quad. Advances in Cryptology – EUROCRYPT 2026, pp. 457–487, 2026. [doi:10.1007/978-3-032-25324-8_16](https://doi.org/10.1007/978-3-032-25324-8_16). Breaks and repairs the delayed consistency checks of four protocols from a different MPC family; Exhibit 5 and the Challenge adapt, in a small model modulo 17, how a message sent before a delayed check can reveal a masked bit even though the check then aborts.
- **MAC-key leak in SPDZ implementations.** Alexander Kyster, Frederik Huss Nielsen, Sabine Oechsner, Peter Scholl. Rushing at SPDZ: On the Practical Security of Malicious MPC Implementations. 2025 IEEE Symposium on Security and Privacy (SP), pp. 2491–2508, 2025. [doi:10.1109/sp61157.2025.00176](https://doi.org/10.1109/sp61157.2025.00176). Finds a MAC-key leak in the MAC check protocol of SPDZ that can be exploited when checks run concurrently, reports that two of the three implementations it analyses (MP-SPDZ, SCALE-MAMBA and FRESCO) are vulnerable, and proposes mitigations; Exhibit 6 runs the leak, the forgery it allows and the fixes.
- **Preprocessing from oblivious transfer (MASCOT).** Marcel Keller, Emmanuela Orsini, Peter Scholl. MASCOT: Faster Malicious Arithmetic Secure Computation with Oblivious Transfer. Proceedings of the 2016 ACM SIGSAC Conference on Computer and Communications Security (CCS ’16), pp. 830–842, 2016. [doi:10.1145/2976749.2978357](https://doi.org/10.1145/2976749.2978357). Produces the multiplications of the preprocessing with oblivious transfer and consistency checks, with malicious security and a dishonest majority, instead of public-key operations for each one; it is one of the ways the lab names to replace the trusted dealer that fills its triple bank (Exhibit 7).
- **SHA-2 component.** National Institute of Standards and Technology (US). Secure Hash Standard (SHS). FIPS 180-4, NIST, 2015. [doi:10.6028/NIST.FIPS.180-4](https://doi.org/10.6028/NIST.FIPS.180-4). The defining SHA-256 and SHA-512 function specification for the hash component.

<!-- END GENERATED FURTHER READING -->

The page and this list share `src/reading.json`. Run `npm run reading:write` in the application directory after editing it; the build runs `npm run reading:check`. [The verification record](docs/doi-verification.json) records bibliographic metadata and editions. Existing cryptographic code and dated research claims are unchanged.

## Related demos

<!-- BEGIN GENERATED RELATED DEMOS -->

- [Silent Tally](https://systemslibrarian.github.io/crypto-lab-silent-tally/)
- [Shamir Gate](https://systemslibrarian.github.io/crypto-lab-shamir-gate/)
- [Garbled Gate](https://systemslibrarian.github.io/crypto-lab-garbled-gate/)
- [OT Gate](https://systemslibrarian.github.io/crypto-lab-ot-gate/)

<!-- END GENERATED RELATED DEMOS -->
