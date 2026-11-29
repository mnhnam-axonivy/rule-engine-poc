# Axon Ivy Rules Engine

Use business rules in your processes without writing code. Rules are modelled as
[DMN](https://www.omg.org/dmn/) decision tables, live as `.dmn` files in your Ivy project and are evaluated
by the DMN engine of Apache KIE, which runs in a container next to the Axon Ivy Engine.

The Axon Ivy Rules Engine is based on Kogito and Drools from the open source project Apache KIE.

- **Business Rule Task**: a process element that evaluates a decision with your process data. Its mask maps each
  input and each result of the decision to process data.
- **Rules change without deployment**: a new version of a model is live with the next evaluation.
  Versions can be activated at an effective date and rolled back. They are files of your Ivy application.
- **Start from your process data**: New DMN Rule in the menu of a project generates a ready-to-edit `.dmn` file from
  fields of your data classes, and you only fill in the rules.
- **The DMN engine as Apache KIE publishes it**: you never build an image, and the container keeps no data.
  Every evaluation carries the DMN file of the version.
- **Edit rules in the browser**: the DMN editor of Apache KIE in a dialog, project `rule-engine-editor`, for the
  Portal and any process.

## Demo

Start `InvoicePricingDemo/start.ivp`: an invoice with five lines. Its discount is decided by one decision table,
`dmn/invoice-discount.dmn`, from the customer tier and the order amount. Change the invoice, click **Apply rules**,
and see which rule decided.

| Part | What it shows |
| --- | --- |
| Dialog `InvoicePricingDialog` | The customer, the customer tier and five lines. **Apply rules** shows the order amount, the discount with its reason and the total, and the table of the version that decided, with the rule that matched marked. |
| Callable `InvoicePricing`, `price(Invoice)` | A Script sums the lines into `orderAmount`. The Business Rule Task maps `in.invoice.customerTier` and `in.invoice.orderAmount` to the inputs of the decision, and its results to `in.invoice.discountPercent` and `in.invoice.discountReason`. A Script applies the discount. An error comes back in `errorCode` and `errorMessage`. |
| `dmn/invoice-discount.dmn` | One decision table, hit policy FIRST: seven rules from Platinum to Standard, for orders below and from 10,000. |

Try this on the page:

1. Tier **Gold** instead of Silver: 5 % instead of 2 %.
2. **5** laptops instead of 4: the order is 10,400, and the rule for orders of 10,000 or more decides.
3. In the Portal (Rule Management), change the discount of "Silver customer" from 2 to 3 %, save and
   activate, then **Apply rules** again: the page shows the new version and its table, without a deployment. Roll back
   and it is as before.

Change a rule in the browser with the DMN editor dialog of `rule-engine-editor` (see
[Edit rules in the browser](#edit-rules-in-the-browser)). Edit the `.dmn` files of a project in VS Code with the
[Apache KIE DMN editor for VS Code](https://marketplace.visualstudio.com/items?itemName=kie-group.vscode-extension-kogito-bundle).

## Setup

### 1. Start the DMN engine

The DMN engine is the JIT runner of Apache KIE, a container that keeps no data: the versions of the models are files
of your Ivy application, which sends the file of a version with every evaluation.

```bash
docker run -d --name axonivy-rule-engine -p 127.0.0.1:8090:8080 \
       --restart unless-stopped apache/incubator-kie-kogito-jit-runner:10.2.0
```

| Part | What it does |
| --- | --- |
| `-p 127.0.0.1:8090:8080` | The engine on port 8090 of the host, reachable from the host only. |
| `--restart unless-stopped` | Starts it again with Docker, unless you stopped it. |

The engine has no authentication. Run it where only the Axon Ivy Engine reaches it: on the same host, or in a private
network of the containers.

`docker stop axonivy-rule-engine` stops it, `docker start axonivy-rule-engine` starts it again. For a new image,
remove the container with `docker rm -f axonivy-rule-engine` and run it again: nothing is lost.

Check it: `http://localhost:8090/q/health/ready`. Its API is described at `http://localhost:8090/q/swagger-ui`.

### 2. Configure the connector

Set the URL of the DMN engine in the variables of your application.

```yaml
@variables.yaml@
```

TLS: terminate it at a reverse proxy in front of the DMN engine. Trust settings of the engine side belong to the
REST client `ruleEngine` in `rest-clients.yaml`.

### 3. Use the Business Rule Task

1. Put your `.dmn` file in the folder `dmn` of your project, or create one, see
   [Create a DMN rule from your data classes](#4-create-a-dmn-rule-from-your-data-classes).
2. Add the element **BusinessRuleTask** from *Extensions › Program Elements* to your process.
3. Select the decision in the dropdown **DMN decision**. It lists every `.dmn` file of the project and its decisions.
4. Map its inputs and results: each one is a row with its name, its type below it and a script field.

| Group | Row | Meaning |
| --- | --- | --- |
| Decision | DMN decision | The decision to evaluate: `model › decision`, or `model › all decisions`. Each entry lists the inputs and results of its decision, with their types. |
| Input | One per input the decision needs | The process data the input reads: a field like `in.invoice.orderAmount`, or a calculation like `in.total * 2`. Every input needs one. |
| Output | One per result | The field the result fills, like `in.invoice.discountPercent`: a field, not a calculation. A result without a field is not written. With several output columns, each column is a row. |

The mask shows the rows of the first selected decision and marks process data whose type does not fit the input or
result. That needs the inscription view of the VS Code extension in `vscode-designer` of this repository: the
inscription API builds the mask without the configuration of the element, so the released Designer shows the rows of
every decision of the project.

An element that maps nothing of its decision, for example one saved before its mask had a mapping, finds the fields
by name as before: an input `customerTier` reads the field `customerTier` of the process data, also of a nested data
class, and a result fills the field with its name. The Runtime Log says so; map the element to end it.

**Types.** This version maps texts, numbers and truth values, in both directions:

| DMN | Process data |
| --- | --- |
| string | String |
| number | Number, Integer, Long, Short, Byte, Double, Float, BigDecimal, BigInteger and their primitives |
| boolean | Boolean |

A field that is not set is sent as `null`. Every other type is refused, where it shows up: a date, a time, a
duration, an enum, a data class, a list. Every input and result of a model declares one of the three types: an input
or a result without a type, or with the type `Any`, is refused too.

| Where | What is checked |
| --- | --- |
| New DMN Rule | The dialog lists every field; a field of another type is marked *(unsupported type)* and cannot be chosen. |
| The mask of the Business Rule Task | An input or a result of another type says *not supported* below its name, and so does its decision in the dropdown. |
| A run of the Business Rule Task | A model with an input or a result of another type is not stored (`rule:engine:dmn`, code `UNSUPPORTED_TYPE`). Process data of another type, a field of another type, and process data that is a text where the model declares a number raise `rule:engine:mapping`. |
| The Portal and the editor | **Check** reports the types that are not supported; such a model is not saved and not activated. |

A table that gives every matching rule (hit policy COLLECT without an aggregation, RULE ORDER or OUTPUT ORDER)
gives a list, so it is not supported either. The type mapping is in one class,
`com.axonivy.utils.rule.engine.mapping.DmnType`: other types are added there.

**Traceability.** The Business Rule Task always evaluates the active version of the model. The version that
decided is stored on the case as custom field `ruleVersion_<model>`; read it in a script with
`ivy.case.customFields().stringField("ruleVersion_invoice-discount").getOrNull()`.

**Errors.** Catch them with an Error Boundary Event or an Error Start Event. The error code `rule:engine`
catches all of them.

| BPMN error | Raised when |
| --- | --- |
| `rule:engine:unreachable` | The DMN engine cannot be reached. |
| `rule:engine:timeout` | The DMN engine did not answer within `RuleEngine.TimeoutSeconds`. |
| `rule:engine:dmn` | Unknown model, no active version, unknown decision, invalid DMN file, a DMN file with a type that is not supported, failed evaluation. The error attribute `ruleEngineCode` holds the code, e.g. `NO_ACTIVE_VERSION`. |
| `rule:engine:mapping` | No decision selected, an input has no process data, a result does not fit its field, or process data or a field has a type that is not supported. |

### 4. Create a DMN rule from your data classes

The dialog **New DMN Rule** of the project `rule-engine-editor` creates the file. It runs on the engine of the
Designer, so `rule-engine-editor` has to be in the workspace, or a project of it has to require it.

1. Right-click the project and choose **Axon Ivy › New › DMN Rule**: the VS Code extension in `vscode-designer` of
   this repository opens the dialog in the browser of the Designer, for that project. Without the extension, open the
   process start `NewDmnRule/newDmnRule.ivp` of `rule-engine-editor`, with the parameter `project` (optional).
2. Enter the **name** of the rule. It must not be taken by another `.dmn` file of the project or of the projects it
   requires.
3. Under **Inputs** and **Outputs**, choose fields of the data classes of the project and of the projects it
   requires; the lists have a search. A field of the types String, Boolean and the number types can be chosen; a
   field of another type is marked *(unsupported type)*.
4. **Create decision table** writes `dmn/<name>.dmn`. **Create empty table** writes a table with one input and one
   output to rename.
5. Open the file and write your rules above the placeholder rule, in the DMN editor.
6. Select the decision in a Business Rule Task and map its inputs and results.

The generated model has one input node per field, named like the field, and one decision table with a
column per input and output: a string, a number or a boolean.

The dialog creates files only in a project of the Designer. An engine keeps its projects packed: there the dialog
offers no project and says so.

## Edit rules in the browser

The project `rule-engine-editor` has a dialog for one rule, `com.axonivy.utils.rule.engine.editor.RuleEditor`, with
the DMN editor of Apache KIE, the one of the KIE extension for VS Code. It is a project of its own beside the
connector, which it requires, because the KIE editor is big (11 MB): the Market installs it with the demo; deploy it
with your application wherever rules are changed in the browser, also for the Portal.

It opens the active version of a model, or a version you name,
or the `.dmn` file of its project if the model is not stored yet. Select the decision in the diagram and click
**Edit** to change its table. **Check** lets the DMN engine look at it; **Save as draft** and **Save and activate**
store a new version, which the DMN engine checks first.

| Open it from | How |
| --- | --- |
| A process of a project that requires `rule-engine-editor` | A Dialog Call of `RuleEditor`, `start(String model, Integer version)`; version null opens the active one |
| A link, or a project without the dependency | The process start `RuleEditor/editRule.ivp` of `rule-engine-editor`, with the parameters `model` and `version` (optional) |
| The Axon Ivy Portal | **Edit** in Rule Management, see below: it shows the dialog in an iframe |

For now anybody may open the process start; a permission comes later. The cases it creates carry the custom field
`HIDE`, so the Portal lists neither them nor their tasks.

## Rule Management in the Axon Ivy Portal

If the Axon Ivy Portal runs in the same security context as the rule engine, its **Admin Settings** have a tab
**Rule Management** for Portal administrators (role `AXONIVY_PORTAL_ADMIN`). Without the rule engine the tab is
not there and the Portal works as before.

- The table lists the stored models with their active version, and the `.dmn` files of the projects that are not
  stored yet.
- **Edit** opens the active version in the editor dialog of `rule-engine-editor`, inside the tab; without that
  project in the application, the tab says so. **Check** lets the DMN
  engine check the model, **Save as draft** and **Save and activate** store a new version with the source
  *portal* and the user as author. A project deployment never replaces it. **Close** brings the list back.
- **Show versions** lists all versions: open any of them in the editor, activate it, or roll back.

A rule owner changes the rules of a model in the Portal: its conditions and their results. A version that also
changes its fields, the decisions with the inputs they need and the results they give, is saved as a draft and cannot
be activated: the processes map the fields of the `.dmn` file of the project. **Show versions** says on its row which
fields it changes. A developer changes the file the same way, maps the fields in the Business Rule Tasks and deploys;
then the version can be activated.

The inputs and results of a model are texts, numbers and truth values, see *Types* above. **Check** reports an input
or a result of another type, for example a date, and such a model is neither saved nor activated.

The browser talks only to the Axon Ivy Engine: the editor is a dialog on the engine, and the engine makes every
call to the DMN engine. So the DMN engine does not have to be reachable from the browsers of the users.

## Rule versions

Every change of a model is a new version. At most one version of a model is active.

The versions are files of the application, in its file area under the data directory of the engine: a folder
`rule-engine/<model>` with the `.dmn` file of every version and `versions.json`, which describes them. Back them up
with the data of the engine. In a cluster, the data directory has to be on shared storage.

| Status | Meaning |
| --- | --- |
| draft | Stored, not released. Can be evaluated explicitly for a test run. |
| approved | Released. With an effective date it becomes active at that time. |
| active | Answers the evaluations of the model. |
| retired | Was replaced or withdrawn. Stays available for a rollback. |

**Source of truth.** The Ivy project provides the initial version, the application holds the live versions.

- When a project starts and whenever a `.dmn` file has changed, the DMN engine checks the file and it is stored as a
  version with the source *project*. Content that is already stored does not create another version.
- A version from the project becomes active if no version is active yet, or if the active version also
  came from a project. So during development a saved file is live with the next evaluation.
- A version that was activated from the Portal or through the API is never replaced by a deployment.
  The version of the project is stored as draft and can be activated on purpose.
- To bring the live rules back into the project, export the version (`RuleEngine.export`).

Set `RuleEngine.AutoDeploy` to `false` if versions should only come from the Portal or the Java API.

**Java API for a Rules UI.**

```java
ModelVersion draft = RuleEngine.register("invoice-discount", dmnXml, "rule.editor", "Silver customers get 3%");
RuleEngine.approve("invoice-discount", draft.version());
RuleEngine.activate("invoice-discount", draft.version(), "rule.approver");            // live at once
RuleEngine.activate("invoice-discount", draft.version(), "rule.approver", effective);  // live at a date
RuleEngine.rollback("invoice-discount", "rule.approver");                              // back to the previous version
List<ModelVersion> versions = RuleEngine.versions("invoice-discount");
```

## Migrate decision tables from XLS

1. Convert the XLS decision table into a `.dmn` file: one column per condition and action,
   one rule per row. An AI assistant does this well; review the result in the DMN editor.
2. Run the same test cases against the old XLS rules and the new model and compare the results.
   A draft can be evaluated before it is active: `RuleEngine.evaluate(model, version, decision, input)`.
3. Only identical results count as migrated.
