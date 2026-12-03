#!/usr/bin/env node
// Validates the Maia skill files in .maia/ against the widget XML, so property keys and values
// in them cannot drift from the schema. Adapted from automation/scripts/check-maia.mjs in
// mendix/web-widgets; this copy reads the Dojo widget XMLs in src/ and checks every .md in .maia/.
//
// Migration recipes also name properties of HTML Element and Events. Their XML is read from a
// web-widgets clone at $WEB_WIDGETS_PATH, default ../web-widgets. Without it, unknown names in
// files other than SKILL.md are reported as warnings.
//
// Usage: node scripts/check-maia.js

const fs = require("fs");
const path = require("path");

const repoRoot = path.join(__dirname, "..");
const maiaDir = path.join(repoRoot, ".maia");
const webWidgetsPath = process.env.WEB_WIDGETS_PATH || path.join(repoRoot, "..", "web-widgets");
const EXTERNAL_WIDGETS = ["html-element-web/src/HTMLElement.xml", "events-web/src/Events.xml"];

const MAX_DESCRIPTION = 1024;
const MAX_LINES = 200;
const LITERALS = new Set(["true", "false"]);

function matchAll(text, pattern) {
    const result = [];
    let m;
    const re = new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : pattern.flags + "g");
    while ((m = re.exec(text)) !== null) {
        result.push(m);
    }
    return result;
}

function readSchema(xmlFile, schema) {
    const xml = fs.readFileSync(xmlFile, "utf8");
    const id = xml.match(/<widget[^>]*\sid="([^"]+)"/);
    if (id) {
        schema.ids.push(id[1]);
    }
    // Object properties nest <property> elements, so a property's own body ends at the next <property> tag.
    const tags = matchAll(xml, /<property\s[^>]*?key="([^"]+)"[^>]*?type="([^"]+)"[^>]*>/g);
    tags.forEach((tag, i) => {
        const key = tag[1];
        const type = tag[2];
        const end = i + 1 < tags.length ? tags[i + 1].index : xml.length;
        const body = xml.slice(tag.index + tag[0].length, end);
        const values = new Set();
        if (type === "enumeration") {
            matchAll(body, /<enumerationValue\s+key="([^"]+)"/g).forEach(m => values.add(m[1]));
        } else if (type === "boolean") {
            values.add("true");
            values.add("false");
        }
        const known = schema.properties.get(key);
        if (known) {
            values.forEach(v => known.values.add(v));
        } else {
            schema.properties.set(key, { type, values });
        }
    });
    matchAll(xml, /<(?:systemProperty|actionVariable)\s+key="([^"]+)"/g).forEach(m => schema.other.add(m[1]));
}

function emptySchema() {
    return { ids: [], properties: new Map(), other: new Set() };
}

function widgetXmlFiles(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            return widgetXmlFiles(full);
        }
        return entry.name.endsWith(".xml") && entry.name !== "package.xml" ? [full] : [];
    });
}

function blank(text) {
    return text.replace(/[^\n]/g, " ");
}

function lineOf(text, index) {
    return text.slice(0, index).split("\n").length;
}

function checkFrontmatter(text, schema, error) {
    const match = text.match(/^---\n([\s\S]*?)\n---\n/);
    if (!match) {
        error(1, "missing YAML frontmatter (--- name / description ---)");
        return;
    }
    const fields = {};
    match[1].split("\n").forEach(line => {
        const field = line.match(/^([a-zA-Z-]+):\s*(.*)$/);
        if (field) {
            fields[field[1]] = field[2].trim();
        }
    });
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(fields.name || "")) {
        error(2, "frontmatter `name` must be lowercase words joined by hyphens");
    }
    const description = fields.description || "";
    if (!description) {
        error(3, "frontmatter `description` is missing");
    } else if (description.length > MAX_DESCRIPTION) {
        error(3, `frontmatter \`description\` is ${description.length} characters, max ${MAX_DESCRIPTION}`);
    } else {
        schema.ids
            .filter(id => !description.includes(id))
            .forEach(id => error(3, `frontmatter \`description\` must contain the widget id ${id}`));
    }
}

function checkFile(file, own, all, externalLoaded) {
    const errors = [];
    const warnings = [];
    const isSkill = path.basename(file) === "SKILL.md";
    const text = fs.readFileSync(file, "utf8");
    const error = (line, msg) => errors.push(`line ${line}: ${msg}`);

    if (isSkill) {
        checkFrontmatter(text, own, error);
    }
    const lineCount = text.split("\n").length;
    if (lineCount > MAX_LINES) {
        warnings.push(`${lineCount} lines; keep it under ${MAX_LINES}`);
    }

    const body = text
        .replace(/^---\n[\s\S]*?\n---\n/, blank)
        .replace(/```[\s\S]*?```/g, blank);

    matchAll(body, /\]\(([^)#:\s]+)\)/g).forEach(m => {
        if (!fs.existsSync(path.join(path.dirname(file), m[1]))) {
            error(lineOf(body, m.index), `linked file ${m[1]} does not exist in .maia/`);
        }
    });

    const reported = new Set();
    matchAll(body, /`(?:[a-z]+:)?([A-Za-z][A-Za-z0-9_]*)`\s*=\s*`([^`]+)`/g).forEach(m => {
        const property = all.properties.get(m[1]);
        if (property && property.values.size > 0 && !property.values.has(m[2])) {
            reported.add(`${lineOf(body, m.index)}:${m[2]}`);
            error(
                lineOf(body, m.index),
                `\`${m[2]}\` is not a value of \`${m[1]}\` (${Array.from(property.values).join(", ")})`
            );
        }
    });

    const schema = isSkill ? own : all;
    const allValues = new Set();
    schema.properties.forEach(p => p.values.forEach(v => allValues.add(v)));
    matchAll(body, /`([^`\n]+)`/g).forEach(m => {
        const raw = m[1];
        const token = raw.replace(/^[a-z]+:/, "");
        const line = lineOf(body, m.index);
        if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(token) || LITERALS.has(token) || reported.has(`${line}:${raw}`)) {
            return;
        }
        if (schema.properties.has(token) || schema.other.has(token) || allValues.has(token)) {
            return;
        }
        const message = `\`${raw}\` is not a property key or value of ${isSkill ? "this widget" : "this widget, HTML Element or Events"}`;
        // A single lowercase word may be an example value; a camelCase word is almost always a property key.
        // Without the web-widgets XML, names of the target widgets can't be checked.
        if (/^[a-z]+$/.test(token) || (!isSkill && !externalLoaded)) {
            warnings.push(`line ${line}: ${message}`);
        } else {
            error(line, message);
        }
    });

    return { errors, warnings };
}

function main() {
    if (!fs.existsSync(path.join(maiaDir, "SKILL.md"))) {
        console.error("✖ .maia/SKILL.md not found");
        process.exit(1);
    }

    const own = emptySchema();
    widgetXmlFiles(path.join(repoRoot, "src")).forEach(f => readSchema(f, own));

    const all = emptySchema();
    widgetXmlFiles(path.join(repoRoot, "src")).forEach(f => readSchema(f, all));
    const externalFiles = EXTERNAL_WIDGETS.map(f => path.join(webWidgetsPath, "packages/pluggableWidgets", f));
    const externalLoaded = externalFiles.every(f => fs.existsSync(f));
    if (externalLoaded) {
        externalFiles.forEach(f => readSchema(f, all));
    } else {
        console.warn(`warning: web-widgets not found at ${webWidgetsPath}; HTML Element and Events names are not checked`);
    }

    let failed = false;
    const webpackConfig = fs.readFileSync(path.join(repoRoot, "webpack.config.js"), "utf8");
    if (!/from:\s*"\.maia"/.test(webpackConfig)) {
        console.error("✖ webpack.config.js does not copy .maia, so it is not shipped in the mpk");
        failed = true;
    }

    fs.readdirSync(maiaDir)
        .filter(f => f.endsWith(".md"))
        .sort((a, b) => (a === "SKILL.md" ? -1 : b === "SKILL.md" ? 1 : a.localeCompare(b)))
        .forEach(f => {
            const result = checkFile(path.join(maiaDir, f), own, all, externalLoaded);
            const mark = result.errors.length ? "✖" : "✔";
            console[result.errors.length ? "error" : "log"](`${mark} .maia/${f}`);
            result.errors.forEach(e => console.error(`    error: ${e}`));
            result.warnings.forEach(w => console.warn(`    warning: ${w}`));
            failed = failed || result.errors.length > 0;
        });
    process.exit(failed ? 1 : 0);
}

main();
