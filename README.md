# Axon Ivy Rules Engine

Replacement of the built-in Drools engine of Axon Ivy: DMN rules are evaluated by the DMN engine of the Kogito JIT
executor of Apache KIE, inside the Ivy Engine, and are used in processes through the program element
**Business Rule Task**.

User documentation: [rule-engine-product/README.md](rule-engine-product/README.md).

```
 Axon Ivy Engine
 ┌──────────────────────────────────────────────────────────────────────────┐
 │ Ivy project                      rule-engine connector                   │
 │   dmn/*.dmn                        versions: files of the app            │
 │   process with      validate,      client, mapping, generator            │
 │   Business Rule Task ──────────►   DMN engine of the Kogito JIT executor │
 │                      evaluate      (Drools DMN, interpreted; every call  │
 │                                    carries the DMN file, nothing is kept)│
 │                                    DMN editor (KIE, bundled)             │
 └──────────────────────────────────────────────────────────────────────────┘
```

## Modules

| Module | Content |
| --- | --- |
| [rule-engine](rule-engine) | Ivy connector: program element `BusinessRuleTask`, the versions of the models in the file area of the application (`VersionStore`), client of the DMN engine, mapping, DMN generator, Java API `RuleEngine`. |
| [rule-engine-editor](rule-engine-editor) | The DMN editor dialog `RuleEditor` with the Apache KIE DMN editor (11 MB), for the Portal and any process. A project of its own beside the connector, which it requires: deploy it where rules are changed in the browser. |
| [rule-engine-demo](rule-engine-demo) | The demo: an invoice with five lines whose discount is decided by one decision table, `dmn/invoice-discount.dmn`, from the customer tier and the order amount; a page to change the invoice and see the rule that decided. |
| [rule-engine-test](rule-engine-test) | Tests of the connector: with a mocked DMN engine and with the real one. |
| [rule-engine-product](rule-engine-product) | Market product: README, product.json. |
| [portal](portal), [portal-components](portal-components) | Axon Ivy Portal 14.0.1.2 with the tab **Rule Management** in its Admin Settings. Not part of the Maven build of the rule engine, see [Rule Management in the Portal](#rule-management-in-the-portal). |

## Run it

The DMN engine runs in the Ivy Engine: `rule-engine` depends on the DMN engine of the Kogito JIT executor, Apache KIE
10.2.0 (`kie-dmn-core`, `kie-dmn-validation`), the same release as the DMN editor of the connector. The Maven build
puts its jars into `target/lib/mvn-deps` and the `.iar` of the project. There is no container to run.

Build `rule-engine` once, `mvn package -pl rule-engine`, so the Designer finds the jars. Then import `rule-engine`,
`rule-engine-demo` and `rule-engine-editor` into the Designer and start `InvoicePricingDemo/start.ivp`: an invoice
with five lines and its discount, decided by the rules. Change the customer tier or a quantity and click
**Apply rules**. Change the rules in the Portal or in the editor dialog of `rule-engine-editor`, or change the `.dmn`
file of the project, and apply them again.

The engine evaluates every decision of the model. A decision whose inputs are missing fails without harming the
others; the connector only looks at the decision it asked for.

## Build and test

Java 25 and Maven. The Ivy modules are built with the project-build-plugin, which runs the tests in an Ivy engine.
The DMN editor of Apache KIE, `dist/index.js` of `@kie-tools/dmn-editor-standalone` as released, is committed in
`rule-engine-editor/webContent/resources/js/dmn-editor-standalone-<version>/dmn-editor.js`, so no build downloads it and the
Designer serves it too. To upgrade, put the file of the new release (`npm pack
@kie-tools/dmn-editor-standalone@<version>`) into a folder with the new version and change the folder in
`RuleEditor.xhtml`.

| Command | What runs |
| --- | --- |
| `mvn verify` | The tests of the connector (versions and their life cycle in the file area, Business Rule Task, evaluation of a version, Portal bridge, bundled editor) with a mocked DMN engine, and `RuleEngineJitTest`: the demo invoice and the test processes with the real DMN engine, including a rule changed and an input added as in the Portal. |

A Maven build rewrites the `target` folders of the projects that a running Designer uses: stop the engine of the
Designer first, or it redeploys the application.

## Packages of the connector

Like Smart Workflow: a package per feature with its API, the details in `internal`, the data types in `entity`.
Everything is under `com.axonivy.utils.rule.engine`.

| Package | Content |
| --- | --- |
| (root) | `BusinessRuleTask`, the program element; `RuleEngine`, the Java API; `RuleEngineConfig` |
| `engine` | The DMN engine: `RuleEngineClient`, `DmnEngine`, its result, findings and exceptions |
| `evaluation` | `Evaluator`: evaluates a stored version |
| `version` | `VersionStore` and `ModelDeployer`: the versions in the file area and their life cycle |
| `dmn` | What a `.dmn` file declares, the files of the projects, field changes and types that are not supported |
| `mapping` | Process data and DMN values: types, conversion, fields found by name |
| `portal` | `RuleManagement`, the bridge to the Portal |
| `program/internal` | The Business Rule Task: its mask, its configuration (`Conf`), input and result mapping |
| `utils` | `JsonUtils`, `IvyVar` |

## How the DMN engine is called

- `engine.RuleEngineClient`, built by `RuleEngine.client()`: `validate(dmn)` and `evaluate(dmn, input)` on an
  `engine.DmnEngine`. A call that takes longer than `RuleEngine.TimeoutSeconds` fails with a timeout; a model the
  engine cannot read is `INVALID_MODEL`.
- `engine.internal.JitDmnEngine` does what the Kogito JIT executor does for `/jitdmn/dmnresult` and
  `/jitdmn/validate`: it compiles the DMN file of each call in memory and evaluates all its decisions, or checks it.
  The jar of the executor, `jitexecutor-dmn`, is not used: its `META-INF/beans.xml` holds no XML element, and the
  CDI scan of the Ivy web server fails on it. `engine.DmnResult` is what the connector reads: every decision with its
  result, status and findings.
- `evaluation.Evaluator` evaluates a stored version: it hands the DMN file of the version to the engine, keeps the
  decision that was asked for and answers `EvaluateResponse`, or `DECISION_NOT_FOUND` and `EVALUATION_FAILED`.
- Tests replace the DMN engine by `MockDmnEngine` of the test project (`RuleEngine.engine(...)`), which answers in
  the JSON of the executor.

## Where the versions are

The versions of the models are files of the Ivy application, in its file area, where IvyScript `File` writes too:
`[Data.Directory]/<security system>/apps/<application>/files/application/rule-engine/` of the engine, e.g. under
`/ivy/data` in the Docker image of the engine. `VersionStore` keeps them, one folder per model:

```
rule-engine/discount/versions.json   status, source, author, dates and previous version of each version
rule-engine/discount/1.dmn           the DMN file of version 1, never changed once written
rule-engine/discount/2.dmn
```

- The store enforces the life cycle: draft, approved, active, retired; at most one active version; an effective date;
  a rollback to the version that was active before. A version activated from the Portal is never replaced by a
  project deployment.
- `versions.json` is replaced in one step, so a reader sees the old or the new file. Changes are serialized within
  the engine. A version whose effective date has come is activated by the first read after it.
- The DMN engine checks a DMN file before it is stored. A file with an input or a result that is
  no text, number or truth value is not stored either (`UNSUPPORTED_TYPE`): see `mapping.DmnType` and
  `dmn.UnsupportedTypes`.
- Every evaluation sends the DMN file of the version to the DMN engine; there is nothing to load or keep in step.
- In the Designer, the file area of the Developer application is under the `work` folder of its engine, which the
  Designer clears when it redeploys the application: versions saved in the Portal are lost there. The files of the
  projects are stored again on their next start.

## Spike result: evaluation without code generation (MARP-4893)

Evaluating models that change at runtime works without code generation and without a service of our own.

- The JIT runner of Apache KIE (`jitexecutor` of `incubator-kie-kogito-apps`) compiles the DMN file of each request
  in memory with the DMN engine of Drools, the same engine Kogito uses, and evaluates it. No KieContainer, no
  restart, no data kept between calls. `JitDmnEngine` does the same inside the Ivy Engine.
- Kogito's Quarkus extension is not used: it compiles models at build time, which is the opposite of what we need.
- Versions: Apache KIE 10.2.0. It reads DMN 1.1 to 1.6. The generator writes DMN 1.5, which the KIE editor upgrades
  to 1.6 on save.
- Inputs are checked against the allowed values of their type: `"Platinum"` for a type that allows `"Gold"` and
  `"Silver"` fails the evaluation. A value of the wrong base type, e.g. a text for a number, is not refused: the
  expressions that use it give null.

## Performance baseline (MARP-4893)

The JIT runner compiles the model of every request, so the time grows with the size of the model. Measured during
the spike, against the JIT runner in a container on the same host (12 core Windows 11 machine), through its REST API,
with one client. In the Ivy Engine the call has no HTTP round trip; the compilation is the same.

| Model | Size | First call | mean | p50 | p95 |
| --- | --- | --- | --- | --- | --- |
| `invoice-discount.dmn` of the demo, 7 rules | 7.5 KB | 143 ms | 14.5 ms | 13.8 ms | 21.6 ms |
| Decision table with 1,000 rules, 2 inputs, hit policy FIRST | 232 KB | 417 ms | 228 ms | 233 ms | 288 ms |

Validating the demo model takes 22 ms (p50).

## Rule Management in the Portal

The Portal has no dependency on the rule engine. It finds it the way it finds Smart Workflow: by the signature of
a callable sub process in the security context (`SubProcessCallStartEvent.find` with `SearchScope.SECURITY_CONTEXT`).
If it is there, the Admin Settings show the tab **Rule Management**; otherwise nothing changes.

| Side | Where | What |
| --- | --- | --- |
| Rule engine | `rule-engine/process/Portal/RuleManagement.p.json`, `com.axonivy.utils.rule.engine.portal.RuleManagement` | The bridge. One start per call, every start answers `result` and `error`, made of JDK types only (String, Integer, Boolean, List, Map), so the Portal needs no class of the rule engine. |
| Rule engine editor | project `rule-engine-editor`: dialog `com.axonivy.utils.rule.engine.editor.RuleEditor`, `RuleEditorController`, process `RuleEditor/editRule.ivp` | The DMN editor for one rule: check it, save it as a draft or live. Any process calls the dialog, `start(String model, Integer version)`; the Portal opens the process start in an iframe and hears from the dialog (`postMessage`) when it closes. Its case and task carry the custom field `HIDE`, so the Portal lists neither. |
| Portal | `com.axonivy.portal.rule.RuleEngineBridge` | Detection (`isAvailable()`) and the calls, through `IvyAdapterService`. |
| Portal | `com.axonivy.portal.bean.RuleManagementBean`, component `com.axonivy.portal.component.RuleManagement`, `rule-management.js` | The tab: the rules, their versions, and the editor dialog of the rule engine in an iframe. Texts under `/ch.ivy.addon.portalkit.ui.jsf/components/RuleManagement` in all five languages. |

The contract, tested by `TestRuleManagement` in `rule-engine-test`:

| Signature | Result |
| --- | --- |
| `ruleManagementModels()` | The stored models and the `.dmn` files of the projects that are not stored yet: name, stored, activeVersion, latestVersion, versionCount, decisions, project, file; pendingVersion and pendingFrom if the application brought a version that is not live (a draft from a project, newer than the active version). The Portal detects the rule engine by this start. |
| `ruleManagementInfo()` | editorLink (the process start of the editor dialog, to which `model` and `version` are added; null if `rule-engine-editor` is not deployed) |
| `ruleManagementVersions(String)` | The versions of a model, newest first: version, status, source, author, description, createdAt, effectiveDate (live from), activatedBy, previousVersion |
| `ruleManagementActivate(String,Integer,String)` | model, version, author |
| `ruleManagementRollback(String,String)` | model, author |
| `ruleManagementRetire(String,Integer)` | model, version: withdraws a version that is not active, e.g. a version of the application the rule owner does not want |

`error` is null on success, else a map with `code` (TIMEOUT, an error code such as INVALID_MODEL, UNSUPPORTED_TYPE
or INVALID_STATE, or FAILED), `message` and `details`.

Build the Portal with `mvn install -f portal-components` and `mvn verify -f portal`.

## Decisions taken in this implementation

- **One Ivy connector, the DMN engine of Apache KIE.** `rule-engine` holds everything of ours: the versions, the
  client, the mapping, the generator and the editor. The DMN engine is the one of the Kogito JIT executor, a Maven
  dependency of `rule-engine` that runs in the Ivy Engine; there is no container.
- **Every evaluation carries the DMN file.** The DMN engine keeps nothing, so a restart or several engines change
  nothing. The price is the compilation of the model with each evaluation, see
  [Performance baseline](#performance-baseline-marp-4893).
- **Versions are files of the Ivy application**, in its file area, not in the system database as MARP-4895
  describes. An Ivy cluster needs the data directory on shared storage, as for any application files; two nodes that
  change the same model at the same moment are not coordinated.
- **Dropdown**: the inscription API of 14.0.1 has no single-select and no button. The decision dropdown is the
  multi-select widget, the first selected entry is used.
- **New DMN Rule**: a `.dmn` file is created in the menu of a project, Axon Ivy > New > DMN Rule of the VS Code
  extension in `vscode-designer/`. The Business Rule Task only selects decisions of existing files.
- **The mask needs the inscription view of this repo**: the inscription API builds the mask without the configuration
  of the element, so its groups Input and Output hold the mapping fields of every decision of the project. The
  inscription view in `process-editor/`, which the extension in `vscode-designer/` is built with, shows those of the
  first selected decision only, as a mapping table. The released Designer shows all of them.
- **Explicit mapping**: each input of the decision reads the process data chosen for it, a field or a calculation;
  each result fills the field chosen for it. An input without process data stops the element, a result without a
  field is not written. An element that maps nothing of its decision, e.g. one saved before the mask had a mapping,
  finds the fields by name as before, and the Runtime Log says so.
- **Model names**: the name of a model is the file name of the `.dmn` file.
- **Packed projects**: an engine keeps a deployed project as its `.iar`; `Project.directory()` is then that file.
  `ProjectDmnFiles` reads the `.dmn` files from it as a zip (under `META-INF/ivy`), so the Business Rule Task and
  the Portal find them on an engine as in the Designer. Writing a file (`RuleEngine.export`) needs the project
  folder of the Designer.
- **Rules change in the Portal, fields in the project**: a rule owner changes the rules of a model, its conditions
  and their results. A version that also changes its fields, the decisions with the inputs they need and the results
  they give, is stored as a draft and cannot go live from the Portal: the processes map the fields of the `.dmn` file
  of the project. A developer changes that file the same way, maps the fields in the Business Rule Tasks and deploys;
  then the version can be activated. Its row in the Portal says which fields it changes.
- **The editor is a project of its own**: `rule-engine-editor` carries the KIE editor (11 MB), so a project that
  only evaluates rules does not. The dialog checks and saves on the engine through the connector. Any process can use it, and the Portal shows it in an iframe
  instead of embedding the KIE editor itself. For now anybody may open its process start; a permission comes
  later.
