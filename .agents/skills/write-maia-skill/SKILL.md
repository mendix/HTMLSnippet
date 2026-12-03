---
name: write-maia-skill
description: Write or update this widget's Maia skill files (.maia/SKILL.md and .maia/migration.md), which Studio Pro's Maia agent reads from the widget .mpk. Use when asked to add, update or review Maia guidance for HTML / JavaScript Snippet, or to bring new findings from AGENTS.md into it.
---

# Write Maia skill (HTMLSnippet)

Adapted from `.agents/skills/write-maia-skill/` in mendix/web-widgets. This repository has one Dojo widget package with two widgets, HTMLSnippet and HTMLSnippet with Context. They share one Maia skill.

Studio Pro's Maia agent reads the `.maia/` folder of every widget package in the app, Dojo or pluggable. It can read and change the model much like mxcli: pages, nanoflows, JavaScript actions. The files tell Maia what an existing instance does, and how to migrate it to HTML Element and JavaScript actions.

## The files

| File                 | Holds                                                                                                                       |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `.maia/SKILL.md`     | Frontmatter, "don't add new instances", how to read an existing instance (content types, `this`, timing), rules, CWE-95.  |
| `.maia/migration.md` | Prerequisites, triage of JavaScript snippets, the HTML and JavaScript recipes, code rewrite rules, what to do afterwards.  |

`AGENTS.md` is the source. It is written for coding agents working in this repository. The Maia files are written for an agent working in an app. When `AGENTS.md` learns something new, carry it over with the table below.

| `AGENTS.md`                         | Goes to                                                                                                           |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| §1, replacement table               | SKILL.md "When to use"                                                                                            |
| §3 configuration, behaviour, timing | SKILL.md "Reading an existing instance"                                                                           |
| §5 HTML Element                     | migration.md HTML recipe and HTML rules                                                                           |
| §6 JavaScript actions, Events, mapping | migration.md JavaScript recipe and code rules                                                                  |
| §7 difficulty                       | migration.md Triage                                                                                               |
| §8 procedure and template           | migration.md steps, as model changes. Leave out mxcli commands, lock files, backups and dry runs: Maia works in the open app. |
| §9 CWE-95                           | SKILL.md Rules, a few lines                                                                                       |
| §10 open items, "unverified"        | A step that tells Maia to ask the user to test. Never state them as facts.                                         |
| §2 layout, §4 pluggable background, build, sources | Leave out                                                                                          |

## Hard rules

- Write only `.maia/` files. Change `AGENTS.md`, source or the build only when the user asks.
- Every property key and value comes from the XML: `src/HTMLSnippet/*.xml` for this widget, and `html-element-web` and `events-web` in web-widgets for the targets. Write keys in backticks, exactly as in the XML.
- Every rule comes from `AGENTS.md`, the widget code, or the target widgets' code or docs. If it is unconfirmed, leave it out or turn it into "tell the user to test".
- Backticks are for property keys, values and file names that the check script can validate. Write JavaScript words (this, eval, jQuery, let, await) without backticks. Write member access or calls with a dot or parentheses (`this.contextObj`, `fetch()`); the check script skips those.
- Keep each file under 150 lines.

## Verify

```bash
npm run check-maia
NODE_OPTIONS=--openssl-legacy-provider npm run build   # the flag is needed on Node 17+, not on the Node 12 in .nvmrc
unzip -l dist/*/HTMLSnippet.mpk | grep .maia
```

`check-maia` checks the frontmatter (including both widget ids), links between the files, and every backticked name and `key` = `value` pair. It reads the HTML Element and Events XML from `$WEB_WIDGETS_PATH`, default `../web-widgets`. Without that clone, their names are only warnings, so clone it before trusting a pass.

Testing with Maia needs Studio Pro. Ask the user to try a migration on an app with one `html` snippet and one fire-and-forget `js` snippet.
