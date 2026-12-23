/**
 * The words and settings of the Challenge panel. The panel itself is a shared component.
 * The game and its rules are in challenge/two-gates.ts.
 */

import 'crypto-lab-hidden-bit/experiments/style.css'
import { addNativeKitNotice } from './native-kit-notice'
import { mountStudentWorkspace, type StudentExercise, type StudentWorkspace } from 'crypto-lab-hidden-bit/experiments'

import delayedCheckSolution from '../python/solutions/delayed_check.py?raw'
import immediateCheckSolution from '../python/solutions/immediate_check.py?raw'
import delayedCheckStarter from '../python/starters/delayed_check.py?raw'
import immediateCheckStarter from '../python/starters/immediate_check.py?raw'
import { createTwoGatesChallenge, type Bit } from './challenge/two-gates'

/** The shared panel can also run JavaScript. This lab offers Python only, so this is never shown. */
const UNUSED_JAVASCRIPT = 'async function attack() { return 0; }'

/** One line for each part of the answer. style.css keeps the line breaks. */
const API_HINT = [
  'def adversary(oracle) -> int',
  'oracle.run(error) runs the protocol once. The error is the number 0 (follow the protocol) or 1 (add an error of 1 to your message in gate one).',
  'It returns a dictionary with everything that you see:',
  '"m_d", "lambda2" (λ₂) and "lambda3" (λ₃) are numbers from 0 to 16.',
  '"first" and "second" are the correct values of gate one and gate two.',
  '"delayed_hash" is the hash from the honest party: 64 hexadecimal characters, or an empty text when no hash was sent.',
  '"verdict" is the text "abort" or "accept".',
].join('\n')

const INPUT_HINT = 'Return the whole number 0 or 1: your answer for the hidden bit d.'

const EXPLANATION =
  'Success is the share of games in which your answer equals the hidden bit d. The lab draws d with a fair coin, so a program that only guesses wins about half of the games. The signed advantage is 2 × success − 1. It is 1 for a program that is always right, about 0 for a program that only guesses, and −1 for a program that is always wrong. The result describes your program against this lab’s small model with 17 numbers. It says nothing about SPDZ itself or about a real program.'

const BUDGET = 'You may call oracle.run(error) once per game, and you give one answer per game.'

const READING = [
  { href: 'https://doi.org/10.1007/978-3-032-25324-8_16', label: 'Brüggemann and Schneider (2026): attacks that use delayed checks' },
  { href: 'https://eprint.iacr.org/2026/234', label: 'The full version of the same paper, free to read' },
]

export const delayedCheck: StudentExercise<Bit> = {
  id: 'spdz-delayed-check',
  label: 'Delayed check: find the bit before the abort',
  description:
    'The check runs after both gates. This is the row “Delayed, separate hashes” of the exhibit “Can an abort come too late?”.',
  inputHint: INPUT_HINT,
  apiHint: API_HINT,
  metric: { kind: 'distinguishing', explanation: EXPLANATION },
  card: {
    construction:
      'All numbers are whole numbers from 0 to 16, and all calculations are modulo 17. An honest party has the hidden bit d. Three random numbers, called masks, hide it: m_d = d + λ₁ + λ₂ + λ₃. You are the corrupt party, so you may break the rules of the protocol. You know m_d, λ₂ and λ₃, but not λ₁. The protocol has two steps, called gates. You know the correct value of each gate: “first” for gate one and “second” for gate two. When you add an error of 1 to your message in gate one, the honest party calculates gate two with a wrong value. Its own value of gate one is still “first”, but its value of gate two is now “second” − λ₁.',
    game:
      'Your program runs the protocol once, with or without the error. After gate two, the honest party sends the delayed hash: the SHA-256 hash of its own two gate values. Then the final check runs. When there was an error, it aborts: the protocol stops and gives no result. You see all of this. Return d.',
    budget: BUDGET,
    predict:
      'Before you run anything, predict how often a program can be right without the error, and how often with it. Remember that the final check always finds the error.',
    notes: [
      'The honest party hashes the text delayed-check-teaching-v1:first:second, with its own two gate values as decimal numbers from 0 to 16. The function party_hash() in the starter calculates this hash.',
      'This is a small model of a delayed check. It is not SPDZ’s own MAC check.',
    ],
    links: READING,
  },
  starter: UNUSED_JAVASCRIPT,
  python: { starter: delayedCheckStarter, apiHint: API_HINT },
  worked: {
    source: UNUSED_JAVASCRIPT,
    pythonSource: delayedCheckSolution,
    title: 'Try all 17 values of the missing mask',
    prediction: 'Every fresh game is won: 100% success, signed advantage 1.',
    explanation:
      'After the error, the honest party has “second” − λ₁ in gate two. It does not send this value, but it sends a hash of “first” and this value.\n\nA hash does not hide a value that has only a few possibilities. λ₁ is one of 17 numbers, so the program calculates the hash for each of them, and only the right number fits. Then it calculates d = m_d − λ₁ − λ₂ − λ₃ modulo 17.\n\nThe final check does its work: it finds the error in every game, and the protocol aborts. But the abort comes too late, because the hash was already sent. Without the error, the hash contains only “first” and “second”. You know both of them already, so the hash tells you nothing about λ₁.\n\nThe next exercise repairs the protocol. There, your message in gate one is checked before gate two starts.',
  },
  createGame: () => createTwoGatesChallenge('delayed'),
}

export const immediateCheck: StudentExercise<Bit> = {
  id: 'spdz-immediate-check',
  label: 'Immediate check: run the same attack again',
  description:
    'Now your message in gate one is checked before gate two starts. This is the row “Immediate” of the exhibit “Can an abort come too late?”.',
  inputHint: `${INPUT_HINT} Use the program from the first exercise without changes. Your code stays in the editor when you choose another exercise.`,
  apiHint: API_HINT,
  metric: { kind: 'distinguishing', explanation: EXPLANATION },
  card: {
    construction:
      'The masks and the two gates work as in the first exercise. Only the time of the check is different. The check runs directly after your message in gate one. When you added an error, the protocol aborts there, and gate two never starts. In this exercise, the honest party never sends a hash.',
    game:
      'Your program gets the same kinds of values as before. It also gets “second”, even when gate two never starts. But delayed_hash is always an empty text. Return d.',
    budget: BUDGET,
    predict:
      'Before you run anything, predict the success rate and the signed advantage of your program from the first exercise.',
    links: READING,
  },
  starter: UNUSED_JAVASCRIPT,
  python: { starter: immediateCheckStarter, apiHint: API_HINT },
  worked: {
    source: UNUSED_JAVASCRIPT,
    pythonSource: immediateCheckSolution,
    title: 'The same program has no hash to test',
    prediction: 'Half of the games are won: 50% success, signed advantage 0. One run of 20 games usually shows between 5 and 15 wins.',
    explanation:
      'The check finds the error before gate two, so the honest party never uses its wrong value and never sends a hash. The program compares 17 hashes with an empty text, finds no match and always answers 0. This is right only when d is 0.\n\nHere, a better program does not help. You can calculate m_d − λ₂ − λ₃, which is d + λ₁. But λ₁ is a new random number in every game. So this result is equally likely to be each number from 0 to 16, both for d = 0 and for d = 1. Nothing else that you see depends on d. This holds even for a program with unlimited computing time.\n\nThe exhibit also shows a second repair, the joint check. There, the check still comes at the end, but the parties learn only one verdict for everything and never a separate hash.',
  },
  createGame: () => createTwoGatesChallenge('immediate'),
}

export function mountSpdzForgeChallenge(panel: HTMLElement): StudentWorkspace {
  panel.classList.add('student-workspace')
  const workspace = mountStudentWorkspace(panel, {
    exercises: [delayedCheck, immediateCheck],
    kind: 'Distinguish',
    level: 'Advanced',
    heading: 'Challenge',
    kicker: 'STUDENT-WRITTEN PYTHON',
    goal: 'Be the corrupt party: find an honest party’s hidden bit before the protocol aborts.',
    intro:
      'In the exhibit “Can an abort come too late?”, the page runs this attack for you. Now you write it in Python and measure how often it finds the hidden bit. In the first exercise, the check comes after both gates. In the second exercise, you run the same program against a check that comes immediately.',
    rules:
      'Every game has a new hidden bit, new masks and new gate values. You win a game when your answer equals the hidden bit, even if the protocol aborted. A Python exception, a second call to the oracle, a wrong argument, an answer other than 0 or 1, or a timeout stops the run. A stopped game counts neither as a win nor as a loss.',
    worlds: [
      { label: 'HIDDEN BIT 0', title: 'd = 0', description: 'The right answer is 0.' },
      { label: 'HIDDEN BIT 1', title: 'd = 1', description: 'The right answer is 1.' },
    ],
    worldsLabel: 'The two possible cases in every game',
    runtimeHint:
      'Every game starts your program again from the beginning, with new random numbers. Your Python runs inside this page, separate from the lab’s own code, so it cannot read the hidden bit. A program that needs more than 4 seconds for one game is stopped, and the next run starts clean.',
    traceHint:
      'This shows what your program sent and received in the last game, and the hidden bit. The mask λ₁ is never shown to your program.',
    languages: ['python'],
    classroom: {
      title: 'A classroom experiment',
      steps: [
        'Run the starter without changing it. It always answers 0. Compare its wins with the number of games in which the hidden bit was 0, and explain what you see.',
        'Write down your prediction for the first exercise. Then write the attack and measure it.',
        'In your finished program, change oracle.run(1) to oracle.run(0). Predict the success rate and measure it. Explain why the delayed hash does not help you now.',
        'Change oracle.run(0) back to oracle.run(1). Predict what this program does in the second exercise. Run it there with 100 games and explain the result.',
        'The hidden bit is only 0 or 1. How many values of λ₁ are still possible when you know m_d, λ₂ and λ₃? Change your program so that it calculates only this number of hashes. Would the changed program still work with much larger numbers, for example modulo 2^64?',
      ],
      handIn: 'Hand in your program, the results of both exercises (use the button “Export experiment JSON” after each run) and your answers to the questions in all five steps.',
    },
    defaultTrials: 20,
    maxTrials: 200,
    pythonKit: { href: 'spdz-forge-python-kit.zip', label: 'Download the Python kit' },
    exportFilename: 'spdz-forge-challenge.json',
  })
  addNativeKitNotice(panel)
  return workspace
}
