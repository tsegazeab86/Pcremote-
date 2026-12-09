# Visual Workflow Builder & User Guide

Open **More -> Macros & Workflows** (or tap **Macros** in the Home dashboard Quick Actions) to browse, customize, run, and manage workflows.

## 1. Macro Library & Quick Modes (`/more/macros`)

- **Starter Quick Modes (Customizable):** Pre-seeded workflows (`Work Mode`, `Presentation Mode`, `Media Mode`, `Study Mode`) appear under **Quick Modes** with a **Preset Mode** badge. Open **Details -> Edit Workflow** (or **Duplicate**) to inspect or tailor their steps for your own PC.
- **One-Tap Execution & Safety Dialog:** Tapping **Run Macro** triggers a confirmation dialog showing the **Macro Name**, **Target PC**, sensitive-step alerts, and the complete ordered list of planned steps before execution begins.
- **Live Controls:** During execution, the top progress banner displays current step progress (`completed/total`), **Pause / Resume**, and a prominent red **Stop Macro** cancellation button.

## 2. Visual Workflow Builder (`/more/macros/builder`)

Create a new workflow (**New Macro**) or edit an existing one (**Details -> Edit Workflow**):

1. **Metadata:** Set Name (`1–64` chars), Description, Icon, Target PC (`Any Connected PC` or a saved PC ID), **Workflow Enabled**, and **Always Confirm Before Running**.
2. **Add Action Step:** Choose from the 8 approved categories, configure category-specific parameters, enter a readable label, set post-step delay (`0–10,000 ms`), and toggle whether the step is enabled.
3. **Order & Test Steps:** Use the **Up / Down** buttons to reorder steps, **Edit** to adjust parameters, **Test Step** to verify an individual action against your connected PC, or **Delete** to remove a step (up to `25` steps per workflow).
4. **Preview & Save:** Tap **Preview Workflow** to inspect the complete sequence before tapping **Save Workflow** (or **Cancel** to discard edits).

## 3. Details, History & Settings

- **Workflow Details (`/more/macros/[id]`):** View planned steps, edit in builder, duplicate, copy sanitized JSON export, or delete with confirmation.
- **Execution History (`/more/macros/history`):** Inspect the latest `50` macro runs (`completed`, `cancelled`, `revoked`, `failed`), duration, step counts, and target PC—with confirmed **Clear History**.
- **Settings & Portability (`/more/macros/settings`):** Configure confirmation policies, default delay, per-step timeout (`4s–20s`), restore starter presets without losing custom macros, export bundles, or validate JSON imports in preview-only mode.
