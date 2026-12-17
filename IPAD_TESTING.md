# iPad acceptance test (real device)

Run on a real iPad with iPadOS Safari. Desktop and headless-browser checks are **not** a substitute: they don't exercise WebKit's service worker, Home Screen storage or the share sheet. Record the iPad model, iPadOS version and date at the top of your notes. Mark each step ✅ or ❌ with what you saw.

Allow about 25 minutes. Steps marked ⚠ change or clear data, so do **A0** first.

## A. Before you start

- **A0** In the currently installed app: **You → Progress → Your data → Export full backup → Copy**, and paste it into Notes. Also **You → Feedback → Copy JSON** into Notes. This is your safety net.
- **A1** Note roughly how many questions you have answered (Progress → Questions answered) and how many comments you have.

## B. Upgrade from v0.1 (the first time only)

- **B1** Open the Home Screen app while online. You may still see the old version: Feedback has no category chips.
- **B2** Leave the app open for 10 seconds, then fully close it (swipe it away in the app switcher) and open it again. Expected: the new version, with category chips in Feedback and a **Feedback** tab under You. If the banner "A new version of QuantScroll is ready" appears instead, tap **Update now**.
- **B3** Expected: the same number of questions answered as A1, and all earlier comments listed under Feedback → New (category "Other" or "Loved it").

## C. Fresh install

- **C1** In Safari, open https://tansy02.github.io/QuantScroll/ → Share → **Add to Home Screen**. Expected: the QuantScroll icon (green square with a dark wave) and the name "QuantScroll".
- **C2** Open it from the icon. Expected: full screen with no Safari bars. The status bar doesn't overlap the top of the page in portrait or landscape.
- **C3** Scroll 5 cards, wait 15 seconds, then close the app fully.
- **C4** Note: progress made in a Safari tab does **not** carry into the Home Screen app. iPadOS keeps their storage separate. That is expected.

## D. Offline

- **D1** With the app closed, turn on **Airplane Mode** (and make sure Wi-Fi is off).
- **D2** Open the app. Expected: it opens normally, scrolls, simulations redraw when sliders move, and earlier progress is shown.
- **D3** Answer a quick check and leave a comment. Close the app fully and reopen it, still offline. Expected: both are still there.
- **D4** Turn Airplane Mode off.

## E. Updates

(Needs a new deploy. Do it after the next change ships.)

- **E1** With the app open and online, wait for the banner "A new version of QuantScroll is ready". Bring the app to the foreground if it was in the background. Expected within a minute or two of the deploy finishing: the banner appears.
- **E2** Tap **Update now**. Expected: the app reloads once, progress and comments are unchanged.
- **E3** If no banner appears after 15 minutes, fully close and reopen the app. Note which one worked.

## F. Feedback

- **F1** On a feed card, tap the speech bubble, pick **Confusing**, write a sentence, save. Expected: the bubble turns green.
- **F2** Open a concept → **Maths** level → the speech bubble in the header. Leave an **Something is wrong** comment.
- **F3** Open **Simulate**, move a slider, then tap the simulation's speech bubble and save.
- **F4** Answer a question, then **Comment on this question**.
- **F5** You → Feedback: all four appear under **New**. **Edit** one, change its category, save. Expected: "(edited)".
- **F6** **Copy JSON**, paste into Notes. Expected: valid text starting with `{"schema": "quantscroll.feedback/2"`, and the comments move to **Exported**. None are deleted.
- **F7** **Share file…** (if shown) → Save to Files. Expected: a `.json` file in Files.
- **F8** **Save file**. Note whether iPadOS downloads it, opens a preview, or does nothing (unverified behaviour).
- **F9** **Mark reviewed** on one comment. Expected: it moves to **Reviewed** and is no longer in the next export count.
- ⚠ **F10** **Delete…** one comment, confirm. Expected: it's gone after reopening the app.

## G. Data safety

- **G1** You → Progress → Your data → **Automatic backups**. Expected: at least one entry dated today.
- ⚠ **G2** **Reset all progress** → Erase. Expected: progress is zeroed and a "before reset" backup appears.
- **G3** **Restore…** the "before reset" backup → Restore and reload. Expected: progress is back to the A1 numbers.
- **G4** **Import**: paste the A0 backup → Import. Expected: "Imported. Your previous progress was saved as a backup."
- **G5** Paste `hello` into Import. Expected: a clear error, and nothing changes.
- **G6** Answer a question, then **immediately** swipe the app away (within a second). Reopen. Expected: the answer was kept (tests the save flush on backgrounding).

## H. Learning checks

- **H1** Open the same multiple-choice quick check twice (Practice → a concept with a missed question). Expected: the options appear in a different order.
- **H2** In a numeric question, type `19,05` for the annualised-volatility question (sq1). Expected: marked correct.
- **H3** Progress → **By kind of thinking** shows four bars.

## H2. Glossary

- **H2.1** Open any card and tap a dotted-underlined term (for example "correlation" on the Correlation vs. cointegration card). Expected: a pop-up with the definition, formula and example. The card stays where it was underneath.
- **H2.2** In the pop-up, tap a card under "Used in". Expected: the pop-up closes and that card opens.
- **H2.3** On the Discover feed, tap an underlined term in a card's summary. Expected: the pop-up opens and the feed does not scroll or open the card. Swipe on the dimmed area or tap ✕ to close it.
- **H2.4** Glossary tab (bottom bar): search "coint". Expected: Cointegration. Tap the bookmark on it, close the app fully, reopen. Expected: it is under the **Saved** chip and under You → Saved → Saved terms.
- **H2.5** In a question (Practice), check that the prompt and options have **no** underlined terms.
- **H2.6** Repeat H2.1 in Airplane Mode.

## I. Report back

Paste into the chat: the device and iPadOS version, the ❌ steps with what you saw, and screenshots of anything odd. If anything went wrong with data, include the text from A0 so it can be restored.
