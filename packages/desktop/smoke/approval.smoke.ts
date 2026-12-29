import { expect, type Page } from "@playwright/test";
import { openRun, tabTo, test } from "./app";

/** From the example project to the PRD of a new run, waiting for approval. */
async function reachPrd(page: Page) {
  const run = await openRun(page);
  await page.getByRole("button", { name: "New run" }).click();
  await page
    .getByRole("textbox", { name: "Your idea" })
    .fill("Let admins invite people by email.");
  await page.getByRole("button", { name: "Start with questions" }).click();
  const send = page.getByRole("button", { name: "Accept the rest and send" });
  await send.click();
  await send.click();
  await expect(run.details).toContainText("Approve the PRD?");
  return run;
}

async function reachMap(page: Page) {
  const run = await reachPrd(page);
  await run.details.getByRole("button", { name: "Approve" }).click();
  await expect(run.details).toContainText("Start with this map?");
  return run;
}

const choose = async (page: Page, role: string, option: string) => {
  await page.getByRole("combobox", { name: role }).click();
  await page.getByRole("option", { name: option }).click();
};

test("asking for changes brings back a revised PRD", async ({ page }) => {
  const { canvas, details } = await reachPrd(page);
  await expect(details.getByRole("heading", { level: 3 })).toContainText([
    "Problem",
    "Solution",
    "User stories",
    "Decisions",
    "Testing",
    "Out of scope",
  ]);
  await expect(details).toContainText("Next, Claude splits it into tickets.");
  await expect(details).toContainText("Issue#50");
  await expect(details).toContainText("Written byClaude · Opus");

  await details.getByRole("button", { name: "Ask for changes" }).click();
  const note = details.getByRole("textbox", { name: "What should change?" });
  await expect(note).toBeFocused();
  const send = details.getByRole("button", { name: "Send note" });
  await expect(send).toBeDisabled();
  await note.fill("Links last a day.");

  // Closing the details keeps what was written.
  await details.getByRole("button", { name: "Close" }).click();
  await canvas.getByRole("button", { name: "Details of PRD" }).click();
  await expect(note).toHaveValue("Links last a day.");

  await send.click();
  await expect(details).toContainText("Changes you asked for");
  await expect(details).toContainText("Links last a day.");
  await expect(details).toContainText("Approve the PRD?");
  await expect(note).toBeHidden();
  await expect(page.getByRole("banner")).toContainText("1 waiting for you");
});

test("an approved PRD shows the ticket map before anything starts", async ({
  page,
}) => {
  const { canvas, details } = await reachMap(page);

  await expect(details.getByRole("heading", { level: 2 })).toHaveText(
    "Ticket map",
  );
  await expect(details).toContainText(
    "#51 goes first. Then up to 2 tickets run at the same time.",
  );
  await expect(canvas.getByRole("group", { name: "Ticket map" })).toContainText(
    "#51 -> (#52, #53) -> (#54, #55)5 tickets",
  );
  await expect(canvas.getByRole("article", { name: /^#51 / })).toContainText(
    "Starts first",
  );
  await expect(canvas.getByRole("article", { name: /^#52 / })).toContainText(
    "Blockedby #51",
  );
  await expect(canvas).not.toContainText("Running");

  await expect(details).toContainText(
    "Edit which tickets block each other on GitHub, then reload.",
  );
  const map = await canvas.getByRole("article").allTextContents();
  await details.getByRole("button", { name: "Open on GitHub" }).click();
  await expect(details.getByRole("status")).toHaveText(
    "This is example data: there is nothing on GitHub to open.",
  );
  await details.getByRole("button", { name: "Reload map" }).click();
  await expect(details.getByRole("status")).toHaveText(
    "Reloaded: the order is the same.",
  );
  await expect(canvas.getByRole("article")).toHaveText(map);
});

test("a run goes from its PRD to a started implementation", async ({
  page,
}) => {
  const { canvas, details } = await reachPrd(page);
  await details.getByRole("button", { name: "Approve" }).click();

  await choose(page, "Orchestrator", "Claude · Sonnet");
  await choose(page, "Implementer", "Codex · gpt-6.2-sol");
  await choose(page, "Running at once", "1 at most");
  await expect(details).toContainText(
    "#51 goes first. Then one ticket runs at a time.",
  );
  for (const card of await canvas.getByRole("article").all()) {
    await expect(card).toContainText("Codex · gpt-6.2-sol");
  }

  await details.getByRole("button", { name: "Approve and start" }).click();
  await expect(
    canvas.getByRole("group", { name: "Orchestrator" }),
  ).toContainText("Claude · Sonnet");
  await expect(canvas.getByRole("article", { name: /^#51 / })).toContainText(
    "Running",
  );
  await expect(canvas.getByRole("article", { name: /^#52 / })).toContainText(
    "Blocked",
  );
  await expect(canvas).toContainText("Done · 5 created");
  await expect(canvas).toContainText("Running · 0 of 5 done");
  await expect(details).not.toContainText("Start with this map?");
  await expect(details).toContainText("ImplementerCodex · gpt-6.2-sol");
  await expect(page.getByRole("banner")).not.toContainText("waiting for you");
});

test("the PRD and the map are approved by keyboard", async ({ page }) => {
  const { details } = await reachPrd(page);
  const title = details.getByRole("heading", { level: 2 });
  const focused = page.locator(":focus");

  const ask = details.getByRole("button", { name: "Ask for changes" });
  await ask.focus();
  await page.keyboard.press("Enter");
  await expect(focused).toHaveAccessibleName("What should change?");
  await expect(focused).toHaveCSS("outline-style", "solid");
  // Esc leaves the note, and not the details.
  await page.keyboard.press("Escape");
  await expect(ask).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.type("Links last a day.");
  await tabTo(page, "Send note");
  await page.keyboard.press("Enter");
  await expect(title).toBeFocused();
  await expect(details).toContainText("Changes you asked for");

  await details.getByRole("button", { name: "Ask for changes" }).focus();
  await page.keyboard.press("Shift+Tab");
  await expect(focused).toHaveAccessibleName("Approve");
  await expect(focused).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");
  await expect(title).toHaveText("Ticket map");
  await expect(title).toBeFocused();

  await tabTo(page, "Result");
  await tabTo(page, "Result");
  await tabTo(page, "Approve and start");
  await tabTo(page, "Orchestrator");
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("option", { name: "Claude · Opus" }),
  ).toBeFocused();
  // Esc closes the list, and not the details.
  await page.keyboard.press("Escape");
  await expect(focused).toHaveAccessibleName("Orchestrator");
  await tabTo(page, "Implementer");
  await tabTo(page, "Running at once");
  await tabTo(page, "Open on GitHub");
  await tabTo(page, "Reload map");

  await details.getByRole("button", { name: "Approve and start" }).focus();
  await page.keyboard.press("Enter");
  await expect(title).toBeFocused();
});

test("the approvals stay usable at 1200 by 800", async ({ app, page }) => {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].setContentSize(1200, 800);
  });
  const { canvas, details } = await reachPrd(page);
  const noOverflow = async () => {
    const overflow = await details
      .locator("> div")
      .evaluate((element) => element.scrollWidth - element.clientWidth);
    expect(overflow).toBe(0);
  };

  for (const name of ["Approve", "Ask for changes"]) {
    await expect(
      details.getByRole("button", { name, exact: true }),
    ).toBeInViewport({ ratio: 1 });
  }
  await noOverflow();
  await details.getByRole("button", { name: "Approve" }).click();

  await expect(
    details.getByRole("button", { name: "Approve and start" }),
  ).toBeInViewport({ ratio: 1 });
  // The whole map is on the canvas beside the details.
  for (const card of await canvas.getByRole("article").all()) {
    await expect(card).toBeInViewport({ ratio: 1 });
  }
  const reload = details.getByRole("button", { name: "Reload map" });
  await reload.scrollIntoViewIfNeeded();
  await expect(reload).toBeInViewport({ ratio: 1 });
  await noOverflow();
});

test("the whole map comes into view from wherever it was left", async ({
  page,
}) => {
  const { canvas, details } = await reachPrd(page);
  await details.getByRole("button", { name: "Close" }).click();
  // The view goes far right and down, away from where the map will be.
  await canvas.focus();
  for (let press = 0; press < 10; press++) {
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowDown");
  }
  // The step is out of view too, so there is nothing to point at.
  await canvas
    .getByRole("button", { name: "Details of PRD" })
    .dispatchEvent("click");
  await details.getByRole("button", { name: "Approve" }).click();

  for (const card of await canvas.getByRole("article").all()) {
    await expect(card).toBeInViewport({ ratio: 1 });
  }
});
