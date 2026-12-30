// The questions and PRDs of the example runs other than the main one. Invented,
// like the rest of examples.ts.
import type { Model, Prd, Run } from "./run";

type Spec = {
  /** The title, context and recommendation of each, all of them accepted. */
  rounds: [string, string, string][][];
  sections: Prd["sections"];
  atOnce: number;
};

/** By the number of the spec's issue. */
const specs: Record<number, Spec> = {
  20: {
    rounds: [
      [
        [
          "What gets exported?",
          "It decides how much is built.",
          "The list as it is filtered on screen.",
        ],
        [
          "Which columns go in?",
          "Some hold notes meant for the team only.",
          "The developer picks them before exporting.",
        ],
        [
          "Which separator is used?",
          "Spreadsheets in some countries expect a semicolon.",
          "A comma.",
        ],
      ],
      [
        [
          "How are dates written?",
          "A local format is read differently elsewhere.",
          "As year, month and day.",
        ],
        [
          "How large can an export be?",
          "A very large one would freeze the page.",
          "Up to 10,000 rows.",
        ],
        [
          "What is out of scope?",
          "Naming it keeps the tickets small.",
          "Other formats, and scheduled exports.",
        ],
      ],
    ],
    sections: [
      {
        title: "Problem",
        text: "Admins copy the list by hand into a spreadsheet.",
      },
      {
        title: "Solution",
        text: "They pick the columns and download the filtered list as a CSV file.",
      },
      {
        title: "Decisions",
        text: "A comma separates the columns. Dates are written as year, month and day. An export has up to 10,000 rows.",
      },
      {
        title: "Out of scope",
        text: "Other formats, and scheduled exports.",
      },
    ],
    atOnce: 3,
  },
  30: {
    rounds: [
      [
        [
          "Which plans are shown?",
          "An old plan still has customers.",
          "Only the ones that can be bought.",
        ],
        [
          "Are prices shown yearly or monthly?",
          "A year is cheaper, and a larger sum.",
          "Both, with a switch between them.",
        ],
        [
          "Which currency?",
          "Converting needs rates that stay current.",
          "US dollars only.",
        ],
        [
          "Is there a free trial?",
          "The button says something else with one.",
          "No.",
        ],
      ],
      [
        [
          "What answers doubts before paying?",
          "People leave with a question open.",
          "A short list of questions and answers.",
        ],
        [
          "Where is the page linked from?",
          "Nobody finds a page without a link.",
          "The header of the home page.",
        ],
        [
          "What is out of scope?",
          "Naming it keeps the tickets small.",
          "Checkout.",
        ],
      ],
    ],
    sections: [
      {
        title: "Problem",
        text: "Visitors ask by email what each plan costs.",
      },
      {
        title: "Solution",
        text: "A pricing page compares the plans, yearly and monthly, and answers common questions.",
      },
      {
        title: "Decisions",
        text: "Prices are in US dollars. The home page links to the page from its header.",
      },
      { title: "Out of scope", text: "Checkout." },
    ],
    atOnce: 3,
  },
  40: {
    rounds: [
      [
        [
          "What does the form ask for?",
          "Each field more loses some people.",
          "Name, email and message.",
        ],
        [
          "Where do messages go?",
          "Somebody has to read them.",
          "To the site's inbox.",
        ],
        [
          "How is spam kept out?",
          "An open form attracts it.",
          "A hidden field that only robots fill in.",
        ],
        [
          "What is out of scope?",
          "Naming it keeps the tickets small.",
          "Attachments.",
        ],
      ],
    ],
    sections: [
      { title: "Problem", text: "The site gives no way to get in touch." },
      {
        title: "Solution",
        text: "A form sends a name, an email and a message to the site's inbox.",
      },
      {
        title: "Decisions",
        text: "A hidden field keeps out spam. The form says what is missing before sending.",
      },
      { title: "Out of scope", text: "Attachments." },
    ],
    atOnce: 3,
  },
};

/** Whether this file is where a spec comes from. */
export const isOtherSpec = (spec: number) => spec in specs;

/** What the finished steps of such a run have to show. */
export function describedSpec(
  spec: number,
  planner: Model,
  implementer: Model,
): Pick<Run, "questions" | "prd" | "buildSettings"> {
  const { rounds, sections, atOnce } = specs[spec];
  let number = 0;
  return {
    questions: {
      model: planner,
      open: null,
      answered: rounds.map((round) =>
        round.map(([title, context, recommendation]) => {
          number += 1;
          const answer = { accepted: true } as const;
          return { number, title, context, recommendation, answer };
        }),
      ),
    },
    prd: { spec, model: planner, sections, changesAsked: [] },
    buildSettings: { implementer, atOnce },
  };
}
