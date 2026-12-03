# Migrating HTML / JavaScript Snippet

Migrate one instance at a time. For each instance, read `contenttype`, `contents`, `contentsPath`, `onclickmf`, `refreshOnContextChange` and `refreshOnContextUpdate`, and note whether it is the Context variant and which data view it sits in. Then pick the recipe for its `contenttype`.

Before you change anything, tell the user what you will create and replace for each instance. When an instance can't be migrated (see Triage), leave it in place and explain why.

## Prerequisites

- Check which widgets the app has before you start. `html` instances need HTML Element. `js` and `jsjQuery` instances need the Events widget. If one is missing, tell the user to download it from the Marketplace and add it to the app, then continue:
    - Events (Mendix 9.24 or later): https://marketplace.mendix.com/link/component/224259
    - HTML Element (Mendix 9.12 or later): https://marketplace.mendix.com/link/component/204843
- A JavaScript action runs only when a nanoflow calls it. The Events widget runs that nanoflow when the page loads, as the snippet did. Without the Events widget, the migrated code never runs.

## Triage for `js` and `jsjQuery`

Moving the code is easy. The hard part is that a snippet lived on the page as a widget, and a JavaScript action is a function that runs once and returns. Classify the code before migrating:

| The snippet...                                                                                   | Do                                                                                                                                   |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| Runs once and is done: analytics call, sets document.title, logging, calls an API                | Migrate with the JavaScript recipe.                                                                                                  |
| Reads or changes the context object, or uses `mx.data`, `mx.ui` or jQuery                        | Migrate with the JavaScript recipe and the code rules. Tell the user to test it.                                                     |
| Writes into `this.domNode`, renders UI, or changes other widgets' DOM                            | Do not migrate to an action: the page re-renders and drops those changes. If it only shows static HTML, use HTML Element. Otherwise it needs a pluggable widget. Explain this to the user. |
| Adds event listeners, timers, intervals or observers                                             | Do not migrate automatically. An action has no cleanup when the page closes, so these leak on every visit. Explain this and ask the user how to proceed. |
| Loads a third-party UI library, or depends on `contentsPath`                                     | Do not migrate automatically. See the `contentsPath` rule below.                                                                    |

## Recipe: `html` to HTML Element

1. Replace the snippet, in the same position, with an HTML Element:
    - `tagName` = `div`
    - `tagContentMode` = `innerHTML`
    - `tagContentHTML` = the HTML from `contents`
2. Copy the snippet's Class and Style to the HTML Element.
3. If `onclickmf` is set: add one item to `events` with `eventName` = `onClick` and `eventAction` = call that microflow.
4. If it is the Context variant: place the HTML Element in the same data view. To show attribute values, use text template parameters in `tagContentHTML` instead of the old static text, only if the user asks.

HTML rules:

- `tagContentHTML` is a text template: a number in braces, such as {1}, is a parameter placeholder. If the snippet's HTML contains that pattern as literal text, tell the user it will be read as a parameter.
- HTML Element sanitizes the HTML. `<script>` tags and inline event attributes such as `onclick=` are removed. If the snippet's HTML has them, move the behaviour to `events` or to the JavaScript recipe, and tell the user.
- `contentsPath` (an HTML file in the theme folder) has no equivalent. Read the file and put its HTML into `tagContentHTML`. If you can't read it, tell the user.

## Recipe: `js` or `jsjQuery` to JavaScript action

The result has three parts, and all three are required: the JavaScript action (the code), a nanoflow (calls the action), and an Events widget on the page (runs the nanoflow on page load). Tell the user about all three before you start.

Use names from the page and widget, for example JS_Home_Snippet1 and ACT_Home_Snippet1_OnLoad, in the page's module.

1. Create a JavaScript action:
    - Platform: Web.
    - Return type: Boolean, with `return true;` at the end of the code.
    - If the code uses `this.contextObj` (or `this.widget.contextObj`): add an Object parameter of the data view's entity, for example ContextObject.
    - User code: the snippet code, rewritten with the code rules below.
2. Create a nanoflow that calls the JavaScript action. If the action has an Object parameter, give the nanoflow a parameter of that entity and pass it through.
3. Allow every module role that can open the page to run the nanoflow.
4. Replace the snippet, in the same position, with an Events widget (com.mendix.widget.web.events.Events). This step is required: it is what runs the code on page load.
    - `onComponentLoad` = call the nanoflow. For the Context variant, place it in the same data view and pass the data view object.
    - `componentLoadDelay` = `0`, `componentLoadRepeat` = `false`.
    - Do not use a page-open microflow, a button or a data source nanoflow as the trigger instead.
    - If the app doesn't have the Events widget, keep the snippet in place for now. Tell the user to download Events (https://marketplace.mendix.com/link/component/224259), and that the nanoflow will not run on page load until the Events widget replaces the snippet.
5. If `refreshOnContextUpdate` = `true`: the snippet re-ran on any change of the object. Events can only watch one attribute: ask the user which one, then set `onEventChangeAttribute` to it and `onEventChange` to the same nanoflow.
6. If `onclickmf` is set: Events has no click event. Tell the user, and suggest an action button or an HTML Element with an `onClick` event.

### Code rules

- The keyword this no longer refers to the widget. Replace `this.contextObj` with the Object parameter. `this.domNode`, `this.id`, `this.subscribe` and `this.connect` have no replacement; see Triage.
- The action runs in strict mode as an async module. Undeclared variables are errors: declare them with let or const. Use await for promises.
- `mx.data` and `mx.ui` calls: replace them with "mx-api" imports or with nanoflow activities where possible. Keep them only if the user accepts that.
- `jsjQuery`: jQuery is not available. Rewrite with plain DOM APIs (`document.querySelector()`, `fetch()`). If that is not practical, tell the user to run `npm install jquery` in the module's actions folder, and import it.
- Do not use Dojo or Dijit (`require([...])`). Rewrite with plain JavaScript.
- An error now stops the nanoflow instead of showing a red box on the page. Wrap risky code in try/catch if the page must keep working.
- Code that reads other widgets' DOM may run before they are rendered, because Events fires when it loads, not when the page is complete. Don't add a delay to fix it. Tell the user to test it.
- `contentsPath` (a JavaScript file in the theme folder): read the file and use its code as the action's user code. If it is a library, it belongs in the actions folder as an npm package or module.

## After migrating

- Check that every migrated `js` or `jsjQuery` instance has an Events widget in its place whose `onComponentLoad` calls the new nanoflow. If one is missing, the code never runs: add it.
- Check the project for errors.
- Tell the user what to test at runtime: the page shows or does what it did before, with no console errors. Ask them to test two cases that are not confirmed yet: the action runs again when they navigate away and back, and (for the Context variant with `refreshOnContextChange` = `true`) when the data view gets a different object.
- When no HTMLSnippet or HTMLSnippet with Context instance is left on any page, snippet or layout, tell the user to remove HTMLSnippet.mpk from the widgets folder. Until then the widget code, including eval, stays in the app.
