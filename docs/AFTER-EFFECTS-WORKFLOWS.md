# After Effects workflow comparison

Primary Adobe documentation inspected on 2 December 2026. The user replaced the unavailable authorized local After Effects test with online workflow references. This is a documented workflow comparison, not a hands-on After Effects benchmark. No Adobe account, paid service, trial, or sample stock license was used. Do not report a measured After Effects build time, reuse time, export time, or speedup.

The common test job is: create one animated graphic, expose the words/logo, save a reusable template, then make five content variants without rebuilding motion. Use the same output dimensions, frame rate, duration, and content supplied by the pinned local reference/export specification.

## Editable title

Adobe's [text animation tutorial](https://www.adobe.com/learn/after-effects/web/creating-animating-text) shows point/paragraph text, font formatting, positioning, position keyframes, opacity fades, and Spacebar preview. Paragraph text wraps within a bounding box; changing that box differs from scaling point text. These are relevant to the long-title and resize tests.

Documented authoring sequence:

1. Create a composition and editable text layer. Use a paragraph box for bounded multiline copy.
2. Set final position/appearance. Add position and opacity keyframes, move the playhead, and set their start values.
3. Preview and adjust timing. Adobe's [keyframe tutorial](https://www.adobe.com/learn/after-effects/web/keyframe-animation) describes stopwatch creation and changing a value at a later time to add another keyframe.
4. Select keyframes and apply Keyframe Assistant > Easy Ease. The [speed reference](https://helpx.adobe.com/after-effects/desktop/animate-in-after-effects/speed-between-keyframes/speed.html) explains that Easy Ease changes the rate into/out of keyframes.
5. Open the composition in Essential Graphics and expose Source Text plus the permitted styling controls. Export a local Motion Graphics template.

The [Essential Graphics reference](https://helpx.adobe.com/after-effects/desktop/motion-graphics/work-with-motion-graphics-templates/creating-motion-graphics-templates.html) documents adding Source Text and supported properties, renaming/grouping controls, optional font controls, and local-drive `.mogrt` export. Only exposed controls are available to a Premiere template consumer.

Magic Effects should make the corresponding repeat action explicit: choose a text slot, enter replacement words, inspect wrapping/fitting, preview, export. A replacement must preserve the animation.

## Lower third

Adobe's [lower-third tutorial](https://www.adobe.com/learn/after-effects/web/animate-lower-third) uses a shape background, animated size, masked text position animation, and a second text layer for the person's role. It is a workflow reference only; its sample media is not included in the deliverable.

Adobe's [lower-third template tutorial](https://www.adobe.com/learn/after-effects/web/lower-third-template) then exposes Source Text and selected shape properties in Essential Graphics. It describes precomposing to expose the whole graphic's position and testing editable controls in Premiere. Its tutorial chooses a Creative Cloud library, but the current Essential Graphics reference also documents local-drive export, which is the relevant comparison for this no-account project.

Documented reusable-template sequence:

1. Animate the background and two independent text layers.
2. Expose the name and role, add useful color/position controls, label them clearly, and save the reusable template.
3. For each variant, change name/role, confirm their layout, and export without changing the animation.

Adobe's [responsive design-time reference](https://helpx.adobe.com/after-effects/desktop/motion-graphics/add-responsive-design/responsive-design.html) explains protecting intro/outro keyframes while changing duration. This is a timing capability, not proof of automatic long-text fitting or every aspect-ratio layout. Test layout resizing separately in Magic Effects.

## Logo reveal and image replacement

Adobe's [media replacement reference](https://helpx.adobe.com/after-effects/desktop/motion-graphics/work-with-motion-graphics-templates/replace-media-motion-graphics-templates.html) documents brand templates with replaceable logos. Drag an image/video layer into Essential Graphics to expose it; export the Motion Graphics template. In a nested composition, another Project-panel image can be dropped onto its Essential Property to preview a different instance.

For the comparison, combine that official media-replacement procedure with the documented transform-keyframe workflow: import a rights-cleared logo, animate position/scale/opacity, expose the logo, and save. Produce five alternate words/logo combinations by replacing the exposed media and text. This is a proposed benchmark recipe assembled from official capabilities, not a claim that Adobe published an identical logo-reveal tutorial or that it was executed here.

The app should preserve logo aspect ratio and fit the replacement inside its slot. Verify a wide and a tall logo so a successful file load is not mistaken for a usable result.

## Alpha export and checking in an editor

The [Adobe rendering/export reference](https://helpx.adobe.com/after-effects/desktop/render-and-export/basics-of-rendering-and-exporting/basics-rendering-exporting.html) documents Composition > Add to Render Queue, render settings for frame rate/duration/resolution, output module settings, RGB+Alpha channels, and straight or premultiplied alpha. Codec support determines whether alpha is available.

Documented export/check sequence:

1. Add the composition to Render Queue and choose the pinned dimensions, frame rate, and full duration.
2. Choose an alpha-capable output format and RGB+Alpha. Record the alpha interpretation.
3. Render, import the resulting movie or image sequence into an editor, and place it above a colored background or footage.
4. Check timing, legibility, edges, frame bounds, and actual transparency.

Magic Effects must verify its own exports in the available editor. The native editor check is separate evidence from this Adobe documentation review.

## Timing report rules

| Metric | After Effects | Magic Effects |
| --- | --- | --- |
| Build an original title/lower third/logo reveal | Not measured. Documentary workflow only. | Measure a defined user-visible workflow. |
| Make five variants | Not measured. Documentary workflow only. | Record all five trials and content, with median/range if useful. |
| Export | No local execution. | Separate edit time, export time, and total elapsed time. |
| Comparative speedup | Cannot be calculated from this evidence. | Report measured reuse benefit within Magic Effects only. |

Do not use tutorial video duration as human task time. Automation timings must be labeled automation timings and must not be presented as a usability study. Keep build implementation time separate from end-user template-authoring time.
