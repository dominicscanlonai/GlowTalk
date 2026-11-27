# Visual verification at the Phoenix checkpoint

Review date 27 November 2026. Source checkpoint `aa684dff1e4106d59f7e1904e6777239b5a3840d`.

## Design reference and comparison checks

- Inspected all fifteen owner boards. Every original is 1536 × 1024 and its SHA-256 matches the [asset inventory](../design/ASSET-INVENTORY.md). Cropping board 03 at `(143,130,305,274)` reproduced the checked-in lock-in-chat-bubble artwork pixel for pixel. The messaging and trust boards also contain shield variants. The typography board specifies SF Pro and the consolidated board specifies Inter.
- The source splash is 178 × 369 and the recovered screen uses `resizeMode="stretch"`. Its aspect ratio is about 0.482. The artwork will stretch whenever the rendered content rectangle has a different aspect ratio. Quantifying that stretch requires the app’s native content bounds, including its insets.
- Shared source type sizes differ from board 07 by −4 for hero, −4 for screen title, −2 for section title, 0 for body, −1 for small body, −1 for caption and −2 for micro. The shared source omits explicit leading. Screen-level styles can override those numbers, including the login heading at 22.
- `python3 -m unittest discover -s scripts/design -v` passed. The regression checks a one-pixel change at the matching fractional limit and below it. Comparing the board 03 mark crop against itself with `--max-changed 0` returned zero changed pixels and zero channel error. Unequal image dimensions returned exit code 2. These checks verify the comparison tool.

## Source accessibility observations

| Source value | Observed value | Follow-up for native verification |
|---|---|---|
| Login and register CTA visible height | 36 dp each | Measure touch area against 48 dp target |
| Login and register field height | 42 dp and 40 dp | Check focus area, keyboard insets and scaling |
| Conversation composer controls | 40 dp height declarations | Measure effective hit area and check keyboard insets |
| Chat row minimum height | 46 dp | Measure interactive wrapper and text wrapping |
| Settings row minimum height | 34 dp in a presentation `View` | Measure interactive wrapper where present |
| Primary and muted text on base background | 18.41:1 and 6.70:1 | Verify native rendering and opacity |
| Login field hint and CTA label | 4.96:1 and 11.29:1 | Verify native rendering and disabled state |
| Base red token on dark red token | 3.30:1 | Identify actual foreground use before checking text and icon thresholds |

Contrast calculations use declared, opaque sRGB pairs. On-device contrast can vary with overlays and other rendered effects.

## Native release evidence

All fourteen screens and thirteen reusable components remain pending according to the [compliance matrix](../design/DESIGN-COMPLIANCE-MATRIX.md). This checkout had Java 21, no discoverable Android SDK or ADB, and no `/dev/kvm`. Native capture requires a verified debug APK and an authorized Pixel 8 Pro device or emulator with the runbook configuration. Effective touch areas, large text, reduced motion, insets, keyboard behavior and TalkBack remain unverified. Use the [native visual runbook](../design/NATIVE-VISUAL-RUNBOOK.md) to collect and compare synthetic captures.

The [canonical token proposal](../design/CANONICAL-TOKEN-PROPOSAL.md) remains pending owner approval. The verification changed the comparison arithmetic only.
