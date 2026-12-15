# Development guidelines

Lessons from building Datasetup, written as general rules: each says what to do, what it means in practice and,
where it helps, the case that taught it. They are meant to be usable on other projects of this kind (a web
interface over local tools) without knowing this one's history. What is specific to this repository is in
[`DEVELOPMENT.md`](DEVELOPMENT.md) and [`CLAUDE.md`](CLAUDE.md).

## Verifying work

1. **When one bug of a kind is found, check for the whole kind.**
   A reported bug is usually one instance of a pattern. After fixing it, write an automated check that looks for the
   same pattern everywhere in the product, and fix everything it finds.
   *Example: one number box had its last digit hidden by its arrows. A check that measured every number box and
   drop-down found five more.*

2. **Test in an environment that differs from your own.**
   Fonts, browsers and screen sizes vary between machines. A layout that fits exactly on yours will overflow on
   another. Keep a way to run layout tests with a wider font, and leave spare room in every layout.
   *Example: an automated test machine drew text about 3% wider, which pushed a toolbar onto a second row.*

3. **Say when a test used a stand-in, and build diagnostics for the real thing.**
   A fake model, server or device used in tests does not behave like the real one. State which results came from a
   stand-in. Where you cannot run the real thing, make the product report what it is doing, so that the user's
   machine can show you.
   *Example: a log line showing exactly how the prompt sent to an AI model ended revealed a fault no stand-in could
   reproduce.*

4. **Label a guess as a guess.**
   If you have not confirmed a cause, say "likely" and say what would confirm it. Do not present a fix for an
   unconfirmed cause as the fix.

5. **Get facts from the source, and report failures to get them accurately.**
   For how another program or file format behaves, read its documentation or code; do not rely on memory. If a
   lookup fails, say precisely how: "the site is blocked" and "I asked for a page that does not exist" lead to
   different next steps.

6. **Measure before designing.**
   Before adding to a crowded area, measure the space available. Before choosing a scale, count what is in use.
   *Example: knowing a toolbar had 93 px spare decided whether two new buttons could go in it.*

7. **Investigate a newly failing old test before dismissing it.**
   A test that passed for months and fails after your change is often reporting a real side effect, not a brittle
   test.

8. **Check whether the feature already exists before building it.**
   Search the product and its documentation first. The request may be for something that is present but hard to
   find, in which case the fix is to make it easier to find.

## Interface

9. **Define sizes once, by name, and test against them.**
   Font sizes, gaps between controls and control heights should each come from a short named list. Without one,
   every new feature picks a slightly different value. Add a test that fails on any value outside the list.

10. **Test a visual rule on every element it covers.**
    A style rule can be overridden in one place by a more specific rule. A test that checks one example will not
    notice.

11. **Do not let the layout shift while the user is in the middle of an action.**
    If a toolbar changes height or a panel resizes during an action of several steps, the thing under the pointer
    moves. Reserve the space beforehand, or hold the size until the action ends.

12. **Allow for browser differences that affect layout.**
    *Example: some browsers draw scroll bars on top of the content instead of beside it, covering whatever is at the
    edge. Keep that strip clear.*

13. **Every action must be possible with the mouse alone; keyboard shortcuts are an addition.**
    If something can only be done by holding a key (Ctrl+click to select several items, Shift+click for a straight
    line) or by a shortcut (Ctrl+F), add a visible control that does the same: a tick box, a toggle button, a
    toolbar button. Keep the shortcut working as well. Users cannot discover a shortcut they are never shown, and
    some cannot use one.

14. **Mock up larger interface changes first, and make the mockup interactive.**
    For anything that adds several controls or changes a layout, show a working mockup and get a decision before
    building. If the build must differ from the approved mockup, say so, explain why, and offer the alternative.

15. **Open a confirmation prompt next to where the user clicked.**
    When a click raises a question ("Remove this item?"), place the prompt so that its main button is a short
    distance from the pointer, not in the centre of the window. This matters most for repeated actions, such as
    deleting several rows. Do not place the button directly under the pointer, because the second click of an
    accidental double-click would then confirm it.

16. **Reuse the product's existing words.**
    If a feature is already called "Unload" somewhere, a new button for it is also "Unload", not a synonym.

## Data and settings

17. **Give each name one meaning.**
    A field, setting or variable name must not be used for two different things.
    *Example: a status message used one name for both an on/off setting and a list of log lines, so the setting
    always appeared to be on.*

18. **Changing a default does not change what users have saved.**
    Existing users keep their stored value. Tell them, so that they know to change it themselves.

19. **Do not add an option whose default removes existing data.**
    If a proposed on/off setting would, in its "off" default, delete what users already have, stop and find out what
    problem is really being reported.

20. **When changing how selection works, decide what happens to the selection afterwards.**
    If clicks now add to a selection where they used to replace it, a forgotten item can be carried into the next
    action. Clear the selection once an action has used it, or show clearly what is selected.

21. **Start each independent job from clean state.**
    Do not carry cached or leftover state from one job to the next unless reuse is known to be safe and worth it.

## Process

22. **State what has been delivered and what has not.**
    If work is finished but not yet pushed, shared or released, say so in plain terms, so that nobody goes looking
    for it.

23. **Do not change what is under test while tests run, and give long runs enough time.**
    Rebuilding in the middle of a run makes the results meaningless. A run cut off by a time limit proves nothing.

24. **List what was not tested, every time.**
    Put it in the same place in every report, so that its absence is noticeable.

25. **Update translations, documentation and screenshots with each change.**
    Add a test that catches text with no translation and translations for text that no longer exists.

26. **Raise the version number once per release.**
    Not once per feature; several features developed together share one number.

27. **Treat anything the user shares as private.**
    Logs, screenshots and pasted text often contain folder paths, names or machine details. Use them to diagnose,
    and keep them out of the repository and out of requests to outside services.
