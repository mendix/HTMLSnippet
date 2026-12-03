---
name: html-snippet
description: The legacy HTML / JavaScript Snippet widget (HTMLSnippet.widget.HTMLSnippet and HTMLSnippet.widget.HTMLSnippetContext), and how to migrate it to HTML Element and JavaScript actions. Use when a page contains an HTML snippet or JavaScript snippet, when the user asks to migrate, replace or remove HTMLSnippet, to convert a JavaScript snippet to a JavaScript action, to run JavaScript or jQuery on page load (with the Events widget), or about a CWE-95 / eval security finding.
---

# HTML / JavaScript Snippet

Legacy Dojo widget that shows a piece of HTML or runs a piece of JavaScript on a page. It is being replaced, not extended. Two variants share the same properties: HTMLSnippet (no context) and HTMLSnippet with Context (inside a data view or list view, gets that object).

## When to use

- Do not add a new HTML Snippet. Use the replacement in "Migration in short".
- When the user asks to migrate or replace existing snippets, follow [migration.md](migration.md).
- When the user asks to change an existing snippet and does not want to migrate, edit it in place with the rules below, and mention that the widget is deprecated.

## Migration in short

| The snippet's `contenttype` | Replace it with                                                                                                                            |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `html`                      | An HTML Element widget (com.mendix.widget.web.htmlelement.HTMLElement), in the same place on the page.                                     |
| `js` or `jsjQuery`          | Three parts, all required: a JavaScript action, a nanoflow that calls it, and an Events widget (com.mendix.widget.web.events.Events) in the same place on the page, with its On component load action calling that nanoflow. |

- A JavaScript action never runs on its own. It runs only when a nanoflow calls it, and the nanoflow runs only when something triggers it. The snippet ran when the page loaded, so the Events widget is the trigger. A JavaScript migration is not done until the Events widget is on the page.
- Always recommend the Events widget as the trigger. Do not use a microflow that opens the page, a button, or a data source nanoflow in its place: they change when, or whether, the code runs.
- Before placing the widgets, check that the app has them. If not, tell the user to download them from the Marketplace, then continue:
    - Events (Mendix 9.24 or later): https://marketplace.mendix.com/link/component/224259
    - HTML Element (Mendix 9.12 or later): https://marketplace.mendix.com/link/component/204843
- If the user can't add the Events widget, still create the JavaScript action and nanoflow, leave the snippet in place, and tell the user that the page needs the Events widget to run the nanoflow on load.

## Reading an existing instance

- `contenttype` decides what `contents` is: `html` (HTML), `js` (JavaScript) or `jsjQuery` (JavaScript with a scoped jQuery 3.5).
- `contentsPath` is a file path relative to the theme folder. When it is set, `contents` is ignored.
- `documentation` is a developer note. It never runs.
- `onclickmf` is a microflow that runs when the user clicks anywhere on the widget, for every `contenttype`. The context object is passed when there is one.

### What `html` does

- Inline, `encloseHTMLWithDiv` = `true` (default): the HTML is put inside an extra div as raw innerHTML, not sanitized. Scripts in `<script>` tags do not run, but inline `onclick=` style attributes do.
- Inline, `encloseHTMLWithDiv` = `false`: the HTML is set directly on the widget node.
- From `contentsPath`: the file is loaded into the widget node. `encloseHTMLWithDiv` is not used.

### What `js` and `jsjQuery` do

- Inline code runs with eval(), in sloppy mode, inside the widget. The keyword this is the widget: `this.domNode` (its DOM node), `this.contextObj` (the context object, Context variant only), `this.subscribe`, `this.connect`, `this.id`.
- With `jsjQuery`, $ and jQuery are local variables, not on window. `this.jquery` is jQuery and `this.widget` is the widget, so `this.domNode` becomes `this.widget.domNode`.
- From `contentsPath`, a `<script>` tag loads the file. No scoped jQuery is provided.
- An error in inline code replaces the widget with a red error box.

### When the code runs

- `refreshOnContextChange` = `false` (default): once, when the widget is created. The context object is not available yet, so code that uses `this.contextObj` needs `true`.
- `refreshOnContextChange` = `true`: each time the widget receives its context object.
- `refreshOnContextUpdate` = `true`: also on every change of the context object. Works only when `refreshOnContextChange` = `true`.
- Every run executes the whole snippet again, so listeners and timers it adds are added again.

## Rules

- Find every instance before migrating: snippets live on pages, in snippets and in layouts. Both widget ids count.
- Remove the widget package (HTMLSnippet.mpk in the widgets folder) only when no instance is left. Until then its code, including eval(), stays in the app bundle.
- Security scan finding CWE-95 (code injection through eval) on HTMLSnippet.js, HTMLSnippetContext.js or widgets.js is by design: the widget evaluates the developer's static `contents`, never user data. No setting removes it, and there is no patched version. The fix is migration and removing the widget package. HTML mode can also be reported as CWE-79, because the HTML is not sanitized.
- Keeping the widget requires `unsafe-eval` in the Content Security Policy. HTML Element and JavaScript actions don't.
