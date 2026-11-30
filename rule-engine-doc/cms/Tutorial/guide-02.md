# How the rule engine works

The **Axon Ivy Rules Engine** lets a process ask for a business decision instead of hard-coding it. The decisions are DMN models, as on [What is DMN?]. They live as `.dmn` files in your Ivy project and are evaluated by the **DMN engine** of Apache KIE, which comes with the connector and runs inside the Axon Ivy Engine. A process uses them through one element, the **Business Rule Task**.

This page shows the parts and how a decision travels between them. There is nothing to install yet: that is the next page.

> **Walkthrough:** the button next to the title shows the architecture block by block: the Axon Ivy Engine with its projects, the DMN engine in the libraries of the connector, and the way a decision takes between them.

---

## How the parts fit together

Everything runs in the Axon Ivy Engine, in one JVM:

```text
 Axon Ivy Engine (Designer or server), one JVM
 ┌────────────────────────────────────────────────────────────────────────────────┐
 │ Axon Ivy Portal    optional                                                    │
 │   Admin Settings › Rule Mgmt                                                   │
 │   ┆ calls Portal/RuleManagement                                                │
 │ rule-engine-demo   your project                                                │
 │   page, process, invoice-discount            Libraries of the connector        │
 │       │ requires                             ┌───────────────────────────────┐ │
 │ rule-engine        connector       validate  │ Apache KIE 10.2.0             │ │
 │   Business Rule Task, client       ────────► │   kie-dmn-core                │ │
 │   versions, mapping, generator     evaluate  │   kie-dmn-validation          │ │
 │       │ stores its versions in     ◄──────── │ DMN engine   JitDmnEngine     │ │
 │ Files of the application            result   │   compiles the file of each   │ │
 │   rule-engine/: every version                │   call and keeps nothing      │ │
 │ rule-engine-editor DMN editor                └───────────────────────────────┘ │
 │   dialog RuleEditor ◄── browser                                                │
 └────────────────────────────────────────────────────────────────────────────────┘
```

- The **Axon Ivy Engine** runs your processes: the Designer on your computer, later an engine on a server. It decides their rules too: the DMN engine runs inside it, and there is nothing else to start.
- The **DMN engine** is the one of the Kogito JIT executor of Apache KIE. Its libraries, `kie-dmn-core` and `kie-dmn-validation`, are Maven dependencies of the connector and come in its `.iar`. It checks and evaluates the rules a process asks for. It keeps no data: every call carries the `.dmn` file of the version.
- The **versions** of the rules are files of your application, in the file area of the Axon Ivy Engine.
- Between the connector and the DMN engine there is no network and no URL. The connector calls it as a Java object: it hands over the file and the inputs of a decision, the DMN engine answers with the result. A call that takes longer than `RuleEngine.TimeoutSeconds` is given up.
- The **Axon Ivy Portal** is optional. If it runs in the same security context, rule owners change rules in its Admin Settings, at **Rule Management**. It reaches the DMN engine through the connector, never directly.

Rules change more often than processes. That is why they live apart from them: a new version of a rule goes live while the engine and its processes keep running.

---

## The Ivy projects

| Project | Role | What is in it |
| --- | --- | --- |
| `rule-engine-demo` | Stands for your own project. | The page of the invoice, the process with a Business Rule Task that decides its discount, the process data, and the rules: one `.dmn` file per model, in the folder `dmn`, here `dmn/invoice-discount.dmn`. |
| `rule-engine` | The connector. Your project requires it. | The element **Business Rule Task**, the versions of the models and their life cycle, the mapping between process data and decisions, the client of the DMN engine and, as its Maven dependencies, the DMN engine itself, the generator that creates a `.dmn` file from a data class, and the variables `RuleEngine.*`. |
| `rule-engine-editor` | The DMN editor. It requires the connector. | The dialog `RuleEditor` with the DMN editor of Apache KIE, for the Portal and any process: check a rule, save it as a new version. A project of its own because the KIE editor is big. |

In your own project you add one dependency, `rule-engine`. Where rules are changed in the browser, deploy `rule-engine-editor` beside it.

The DMN engine is no project of its own: it comes with `rule-engine`.

The **Axon Ivy Portal** is not one of these projects and does not require any of them. It looks for the callable sub process `Portal/RuleManagement` of `rule-engine` in the security context, the way it finds Smart Workflow, and only then shows the tab Rule Management. [Edit rules in the Portal] shows it.

---

## The DMN engine in the connector

`rule-engine` depends on the DMN engine of the Kogito JIT executor of Apache KIE, release 10.2.0: the same release as the DMN editor of `rule-engine-editor`. There is no Axon Ivy in it, and none of your rules. Every call brings the `.dmn` file it is about.

| In the libraries | What it does |
| --- | --- |
| DMN engine, `kie-dmn-core` | Apache KIE, the engine of Drools and Kogito. `JitDmnEngine` of the connector uses it as the JIT executor does for `/jitdmn/dmnresult`: it compiles the `.dmn` file of a call in memory, evaluates every decision with the inputs of the call, its decision tables, formulas and functions, and forgets the file again. |
| Validation, `kie-dmn-validation` | Checks a `.dmn` file before the connector stores it: its schema, its model and its decision tables, as `/jitdmn/validate` of the executor does. |

| Around it | What it is for |
| --- | --- |
| The `.iar` of `rule-engine` | The Maven build puts the jars into `target/lib/mvn-deps` and into the `.iar` of the project, so a deployment brings the DMN engine along. For the Designer, build `rule-engine` once: `mvn package -pl rule-engine`. |
| `RuleEngine.TimeoutSeconds` | Every call runs on a thread of its own. One that takes longer is given up, and the Business Rule Task throws `rule:engine:timeout`. |

The jar of the executor itself, `jitexecutor-dmn`, is not used: its empty `META-INF/beans.xml` breaks the CDI scan of the Ivy web server. `JitDmnEngine` does what the executor does.

---

## A decision, block by block

When a process reaches a Business Rule Task, this happens:

1. **Your project** has the inputs in its process data. In the demo the page passes the invoice, and a Script sums its lines: `customerTier = "Silver"`, `orderAmount = 9200`.
2. If `dmn/invoice-discount.dmn` changed since the connector stored it last, the **DMN engine** checks it, and the connector stores it as a new version in the **files of the application**.
3. **The connector** reads which inputs the active version needs from its file, and finds them in the process data by their names.
4. It hands the file of the active version and the inputs to the **DMN engine**: `evaluate(dmn, input)`, a Java call inside the Axon Ivy Engine.
5. The DMN engine compiles the file and evaluates it. The rules are tried from the top; the first one that matches decides, here rule 6: 2 percent.
6. The DMN engine answers with the result of every decision. The connector keeps the result of the decision `discount` and the number of the version that decided.
7. It writes each output to the field with its name, and the process goes on.

---

## What comes next

- [Set up and run your first decision]: run the demo and see this happen.
